import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  driveFiles,
  ingestionJobs,
  questionImages,
  questionOptions,
  questions,
  subjects,
  topics,
} from '../db/schema.ts';
import { defaultNegativeMarks } from './evaluation.ts';
import { downloadDrivePdf } from './drive.ts';

export const PDF_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'pdfs');
fs.mkdirSync(PDF_UPLOAD_DIR, { recursive: true });

export function safeResolvePdfPath(storageName: string): string {
  const safeBase = path.basename(storageName);
  const resolved = path.resolve(PDF_UPLOAD_DIR, safeBase);
  if (!resolved.startsWith(PDF_UPLOAD_DIR + path.sep)) {
    throw new Error('Invalid file storage path.');
  }
  return resolved;
}

export function isPdfMagicHeader(buffer: Buffer): boolean {
  return (
    buffer.length >= 5 &&
    buffer[0] === 0x25 && // %
    buffer[1] === 0x50 && // P
    buffer[2] === 0x44 && // D
    buffer[3] === 0x46 && // F
    buffer[4] === 0x2d // -
  );
}

const GATE_SUBJECTS = [
  'General Aptitude',
  'Engineering Mathematics',
  'Digital Logic',
  'Computer Organization and Architecture',
  'Programming and Data Structures',
  'Algorithms',
  'Theory of Computation',
  'Compiler Design',
  'Operating Systems',
  'Databases',
  'Computer Networks',
] as const;

const ExtractedOptionSchema = z.object({
  label: z.enum(['A', 'B', 'C', 'D']),
  text: z.string(),
});

const ExtractedQuestionSchema = z.object({
  questionNumber: z.string().optional().default(''),
  questionText: z.string().min(3),
  section: z.enum(['General Aptitude', 'Core CS/IT']),
  subject: z.string().min(1),
  topic: z.string().min(1).default('General'),
  type: z.enum(['MCQ', 'MSQ', 'NAT']),
  marks: z.number().int().min(1).max(2),
  options: z.array(ExtractedOptionSchema).default([]),
  correctAnswer: z.string().default('UNKNOWN'),
  natTolerance: z
    .object({
      min: z.number().nullable().default(null),
      max: z.number().nullable().default(null),
    })
    .default({ min: null, max: null }),
  explanation: z.string().default(''),
  formulaOrConcept: z.string().default(''),
  diagramNote: z.string().nullable().default(null),
  sourcePage: z.number().int().min(1).default(1),
  sourceYear: z.number().int().nullable().default(null),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).default('Medium'),
  confidenceScore: z.number().min(0).max(1).default(0.75),
});

const ExtractionEnvelopeSchema = z.object({
  pageCount: z.number().int().min(1).default(1),
  isScanned: z.boolean().default(false),
  detectedYear: z.number().int().nullable().default(null),
  questions: z.array(ExtractedQuestionSchema).default([]),
});

function computeQuestionContentHash(text: string, type: string, marks: number): string {
  const normalized = text.toLowerCase().replace(/\s+/g, ' ').trim();
  return crypto.createHash('sha256').update(`${type}|${marks}|${normalized}`).digest('hex');
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Check the Secrets panel to enable PDF extraction.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeSubjectName(raw: string, section: 'General Aptitude' | 'Core CS/IT'): string {
  if (section === 'General Aptitude') return 'General Aptitude';
  const lower = raw.toLowerCase();
  for (const subject of GATE_SUBJECTS) {
    if (subject.toLowerCase() === lower) return subject;
  }
  if (lower.includes('aptitude') || lower.includes('verbal')) return 'General Aptitude';
  if (lower.includes('math') || lower.includes('discrete') || lower.includes('probab'))
    return 'Engineering Mathematics';
  if (lower.includes('digital') || lower.includes('logic')) return 'Digital Logic';
  if (lower.includes('coa') || lower.includes('arch') || lower.includes('organ'))
    return 'Computer Organization and Architecture';
  if (lower.includes('program') || lower.includes('data struct') || lower.includes('pds'))
    return 'Programming and Data Structures';
  if (lower.includes('algo')) return 'Algorithms';
  if (lower.includes('toc') || lower.includes('automata') || lower.includes('comput'))
    return 'Theory of Computation';
  if (lower.includes('compil')) return 'Compiler Design';
  if (lower.includes('os') || lower.includes('operat')) return 'Operating Systems';
  if (lower.includes('dbms') || lower.includes('data') || lower.includes('sql')) return 'Databases';
  if (lower.includes('net')) return 'Computer Networks';
  return 'Algorithms';
}

async function resolveSubjectAndTopic(
  subjectName: string,
  topicName: string,
  section: 'General Aptitude' | 'Core CS/IT',
): Promise<{ subjectId: number; topicId: number | null }> {
  const canonicalSubject = normalizeSubjectName(subjectName, section);
  let [subj] = await db
    .select()
    .from(subjects)
    .where(eq(subjects.name, canonicalSubject))
    .limit(1);

  if (!subj) {
    [subj] = await db.select().from(subjects).limit(1);
  }
  if (!subj) {
    throw new Error('Subjects catalog is not initialized.');
  }

  const cleanTopic = topicName.trim().slice(0, 80) || 'General';
  let [topic] = await db
    .select()
    .from(topics)
    .where(and(eq(topics.subjectId, subj.id), eq(topics.name, cleanTopic)))
    .limit(1);

  if (!topic) {
    [topic] = await db
      .insert(topics)
      .values({ subjectId: subj.id, name: cleanTopic })
      .onConflictDoNothing()
      .returning();
    if (!topic) {
      [topic] = await db
        .select()
        .from(topics)
        .where(and(eq(topics.subjectId, subj.id), eq(topics.name, cleanTopic)))
        .limit(1);
    }
  }

  return { subjectId: subj.id, topicId: topic?.id ?? null };
}

function buildDiagramPlaceholderSvg(note: string, pageNumber: number): string {
  const escaped = note
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .slice(0, 140);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="170" viewBox="0 0 560 170">
    <rect width="560" height="170" rx="6" fill="#F8FAFC" stroke="#CBD5E1" stroke-dasharray="6 4" stroke-width="1.5"/>
    <text x="24" y="42" font-family="sans-serif" font-size="13" font-weight="600" fill="#1E3A5F">Diagram Reference — Source PDF Page ${pageNumber}</text>
    <text x="24" y="76" font-family="sans-serif" font-size="12" fill="#475569">${escaped}</text>
    <text x="24" y="138" font-family="sans-serif" font-size="11" fill="#64748B">Review and attach or confirm cropped diagram inside Question Review Workspace.</text>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`;
}

export async function runPdfIngestionJob(
  driveFileDbId: number,
  googleAccessToken?: string,
): Promise<void> {
  const [fileRow] = await db
    .select()
    .from(driveFiles)
    .where(eq(driveFiles.id, driveFileDbId))
    .limit(1);

  if (!fileRow) return;

  const [job] = await db
    .insert(ingestionJobs)
    .values({
      driveFileDbId,
      status: 'RUNNING',
      attempts: 1,
      startedAt: new Date(),
    })
    .returning();

  await db
    .update(driveFiles)
    .set({ processingStatus: 'ANALYZING', processingError: null })
    .where(eq(driveFiles.id, driveFileDbId));

  try {
    let pdfBuffer: Buffer | null = null;

    if (fileRow.localStorageName) {
      const localPath = safeResolvePdfPath(fileRow.localStorageName);
      if (fs.existsSync(localPath)) {
        pdfBuffer = fs.readFileSync(localPath);
      }
    }

    if (!pdfBuffer && googleAccessToken && !fileRow.fileId.startsWith('local-')) {
      const downloaded = await downloadDrivePdf(googleAccessToken, fileRow.fileId);
      pdfBuffer = downloaded.buffer;
      const storedName = `${crypto.randomUUID()}.pdf`;
      fs.writeFileSync(safeResolvePdfPath(storedName), pdfBuffer);
      await db
        .update(driveFiles)
        .set({ localStorageName: storedName })
        .where(eq(driveFiles.id, driveFileDbId));
    }

    if (!pdfBuffer || pdfBuffer.length === 0) {
      throw new Error(
        'PDF binary is unavailable on server. Reconnect Google Drive and retry extraction.',
      );
    }

    if (!isPdfMagicHeader(pdfBuffer)) {
      throw new Error('The uploaded file is not a valid PDF document.');
    }

    const ai = getGeminiClient();
    const base64Pdf = pdfBuffer.toString('base64');

    const systemInstruction = `You are a precision GATE Computer Science and Information Technology (CS/IT) exam paper extractor.
Analyze the attached PDF carefully (including scanned pages via OCR, mathematical expressions, subscripts, superscripts, matrices, tables, code blocks, and diagram references).

STRICT EXTRACTION RULES:
1. Extract EVERY detectable question accurately with Markdown + LaTeX math ($...$ inline, $$...$$ display). Never discard equations, matrices, symbols, or tables.
2. Classify section strictly as "General Aptitude" or "Core CS/IT".
3. Classify subject strictly from this list: ${GATE_SUBJECTS.join(', ')}.
4. Classify type strictly as "MCQ" (single correct option), "MSQ" (one or more correct options), or "NAT" (numerical answer, NO options array!).
5. Identify marks (1 or 2) from paper cues; default to 1 if unspecified and reduce confidenceScore.
6. NEVER GUESS answer keys or source years! If an answer key is not explicitly present in the PDF, set correctAnswer to "UNKNOWN". If the exam year is not explicitly shown, set sourceYear to null.
7. If a question references a diagram, circuit, tree, graph, automaton, or figure, set diagramNote to a concise description of that diagram so an administrator can verify/attach the cropped figure.
8. Include step-by-step explanation only if present in the PDF solution text; otherwise leave explanation as "" (empty string).
9. Record accurate 1-based sourcePage and confidenceScore between 0.0 and 1.0.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'document',
          mime_type: 'application/pdf',
          data: base64Pdf,
        },
        {
          type: 'text',
          text: `Extract all GATE CS/IT questions from this PDF file ("${fileRow.fileName}") into the strict structured JSON format. Detect whether the document is scanned, estimate total page count, detect year only if explicitly printed, and extract every MCQ, MSQ, and NAT question faithfully.`,
        },
      ],
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            pageCount: { type: 'integer' },
            isScanned: { type: 'boolean' },
            detectedYear: { type: ['integer', 'null'] },
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  questionNumber: { type: 'string' },
                  questionText: { type: 'string' },
                  section: { type: 'string', enum: ['General Aptitude', 'Core CS/IT'] },
                  subject: { type: 'string' },
                  topic: { type: 'string' },
                  type: { type: 'string', enum: ['MCQ', 'MSQ', 'NAT'] },
                  marks: { type: 'integer' },
                  options: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        label: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
                        text: { type: 'string' },
                      },
                      required: ['label', 'text'],
                    },
                  },
                  correctAnswer: { type: 'string' },
                  natTolerance: {
                    type: 'object',
                    properties: {
                      min: { type: ['number', 'null'] },
                      max: { type: ['number', 'null'] },
                    },
                    required: ['min', 'max'],
                  },
                  explanation: { type: 'string' },
                  formulaOrConcept: { type: 'string' },
                  diagramNote: { type: ['string', 'null'] },
                  sourcePage: { type: 'integer' },
                  sourceYear: { type: ['integer', 'null'] },
                  difficulty: { type: 'string', enum: ['Easy', 'Medium', 'Hard'] },
                  confidenceScore: { type: 'number' },
                },
                required: [
                  'questionText',
                  'section',
                  'subject',
                  'topic',
                  'type',
                  'marks',
                  'options',
                  'correctAnswer',
                  'natTolerance',
                  'sourcePage',
                  'difficulty',
                  'confidenceScore',
                ],
              },
            },
          },
          required: ['pageCount', 'isScanned', 'questions'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('AI extraction returned an empty response for this PDF.');
    }

    const parsedJson: unknown = JSON.parse(rawText);
    const validated = ExtractionEnvelopeSchema.parse(parsedJson);

    let insertedCount = 0;
    let flaggedCount = 0;

    for (const q of validated.questions) {
      const normalizedType = q.type;
      const marks = q.marks === 2 ? 2 : 1;
      const negMarks = defaultNegativeMarks(normalizedType, marks);
      const cleanAnswer = q.correctAnswer.trim().toUpperCase() || 'UNKNOWN';
      const isUnknown = cleanAnswer === 'UNKNOWN' || !cleanAnswer;
      const isMissingExplanation = !q.explanation.trim();
      const hasDiagram = Boolean(q.diagramNote && q.diagramNote.trim());
      const needsReview =
        isUnknown || isMissingExplanation || hasDiagram || q.confidenceScore < 0.7;

      if (needsReview) flaggedCount += 1;

      const contentHash = computeQuestionContentHash(q.questionText, normalizedType, marks);
      const existing = await db
        .select({ id: questions.id })
        .from(questions)
        .where(eq(questions.contentHash, contentHash))
        .limit(1);

      if (existing.length > 0) {
        continue;
      }

      const { subjectId, topicId } = await resolveSubjectAndTopic(q.subject, q.topic, q.section);

      const natMin =
        normalizedType === 'NAT' && q.natTolerance.min !== null
          ? String(q.natTolerance.min)
          : normalizedType === 'NAT' && !isUnknown && Number.isFinite(Number(cleanAnswer))
            ? String(Number(cleanAnswer))
            : null;
      const natMax =
        normalizedType === 'NAT' && q.natTolerance.max !== null
          ? String(q.natTolerance.max)
          : normalizedType === 'NAT' && !isUnknown && Number.isFinite(Number(cleanAnswer))
            ? String(Number(cleanAnswer))
            : null;

      const [inserted] = await db
        .insert(questions)
        .values({
          questionText: q.questionText,
          section: q.section,
          subjectId,
          topicId,
          type: normalizedType,
          marks,
          negativeMarks: String(Number(negMarks.toFixed(4))),
          correctAnswer: isUnknown ? 'UNKNOWN' : cleanAnswer,
          natMin,
          natMax,
          explanation: q.explanation.trim(),
          formulaOrConcept: q.formulaOrConcept.trim(),
          difficulty: q.difficulty,
          collectionType: q.sourceYear ? 'PYQ' : 'Practice',
          sourceFileDbId: fileRow.id,
          sourceDriveId: fileRow.fileId,
          sourcePage: q.sourcePage,
          sourceYear: q.sourceYear ?? validated.detectedYear ?? fileRow.sourceYear ?? null,
          questionNumber: q.questionNumber || null,
          confidenceScore: String(Number(q.confidenceScore.toFixed(3))),
          needsReviewFlag: needsReview,
          verificationStatus: 'Pending',
          contentHash,
          createdByUserId: fileRow.uploadedByUserId,
        })
        .returning({ id: questions.id });

      if (inserted) {
        insertedCount += 1;
        // NAT questions must NOT have MCQ options
        if (normalizedType !== 'NAT' && q.options.length > 0) {
          const seenLabels = new Set<string>();
          for (let i = 0; i < q.options.length; i++) {
            const opt = q.options[i];
            if (seenLabels.has(opt.label)) continue;
            seenLabels.add(opt.label);
            await db.insert(questionOptions).values({
              questionId: inserted.id,
              label: opt.label,
              optionText: opt.text,
              sortOrder: i,
            });
          }
        }

        if (hasDiagram && q.diagramNote) {
          await db.insert(questionImages).values({
            questionId: inserted.id,
            imageUrl: buildDiagramPlaceholderSvg(q.diagramNote, q.sourcePage),
            caption: q.diagramNote,
            pageNumber: q.sourcePage,
            mimeType: 'image/svg+xml',
          });
        }
      }
    }

    const nextStatus =
      validated.questions.length === 0
        ? 'NEEDS_MANUAL_REVIEW'
        : insertedCount > 0
          ? 'REVIEW_REQUIRED'
          : 'REVIEW_REQUIRED';

    await db
      .update(driveFiles)
      .set({
        processingStatus: nextStatus,
        totalQuestionsDetected: validated.questions.length,
        pageCount: validated.pageCount,
        isScanned: validated.isScanned,
        sourceYear: validated.detectedYear ?? fileRow.sourceYear ?? null,
        processingError:
          validated.questions.length === 0
            ? 'No structured questions were automatically detected. Review PDF manually.'
            : null,
      })
      .where(eq(driveFiles.id, driveFileDbId));

    await db
      .update(ingestionJobs)
      .set({
        status: 'COMPLETED',
        completedAt: new Date(),
        extractedSummary: {
          detected: validated.questions.length,
          insertedPending: insertedCount,
          flaggedForReview: flaggedCount,
          pageCount: validated.pageCount,
          isScanned: validated.isScanned,
        },
      })
      .where(eq(ingestionJobs.id, job.id));
  } catch (error) {
    console.error(`Ingestion job failed for driveFile ${driveFileDbId}:`, error);
    const errMessage =
      error instanceof Error ? error.message : 'PDF extraction pipeline failed unexpectedly.';

    await db
      .update(driveFiles)
      .set({
        processingStatus: 'FAILED',
        processingError: errMessage,
      })
      .where(eq(driveFiles.id, driveFileDbId));

    await db
      .update(ingestionJobs)
      .set({
        status: 'FAILED',
        completedAt: new Date(),
        errorMessage: errMessage,
      })
      .where(eq(ingestionJobs.id, job.id));
  }
}

export function queuePdfIngestionJob(driveFileDbId: number, googleAccessToken?: string): void {
  setImmediate(() => {
    void runPdfIngestionJob(driveFileDbId, googleAccessToken);
  });
}
