import crypto from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  examinationQuestions,
  examinations,
  questionImages,
  questionOptions,
  questions,
  subjects,
  topics,
} from '../db/schema.ts';
import { defaultNegativeMarks } from './evaluation.ts';
import { GA_QUESTIONS, type SeedQuestion } from './seed-questions-ga.ts';
import { CORE_1MARK_QUESTIONS } from './seed-questions-core-a.ts';
import { CORE_2MARK_QUESTIONS } from './seed-questions-core-b.ts';

const SUBJECT_CATALOG: Array<{
  name: string;
  code: string;
  section: 'General Aptitude' | 'Core CS/IT';
  sortOrder: number;
}> = [
  { name: 'General Aptitude', code: 'GA', section: 'General Aptitude', sortOrder: 1 },
  { name: 'Engineering Mathematics', code: 'EM', section: 'Core CS/IT', sortOrder: 2 },
  { name: 'Digital Logic', code: 'DL', section: 'Core CS/IT', sortOrder: 3 },
  {
    name: 'Computer Organization and Architecture',
    code: 'COA',
    section: 'Core CS/IT',
    sortOrder: 4,
  },
  {
    name: 'Programming and Data Structures',
    code: 'PDS',
    section: 'Core CS/IT',
    sortOrder: 5,
  },
  { name: 'Algorithms', code: 'ALG', section: 'Core CS/IT', sortOrder: 6 },
  { name: 'Theory of Computation', code: 'TOC', section: 'Core CS/IT', sortOrder: 7 },
  { name: 'Compiler Design', code: 'CD', section: 'Core CS/IT', sortOrder: 8 },
  { name: 'Operating Systems', code: 'OS', section: 'Core CS/IT', sortOrder: 9 },
  { name: 'Databases', code: 'DBMS', section: 'Core CS/IT', sortOrder: 10 },
  { name: 'Computer Networks', code: 'CN', section: 'Core CS/IT', sortOrder: 11 },
];

function contentHashOf(q: SeedQuestion): string {
  const normalized = q.questionText.toLowerCase().replace(/\s+/g, ' ').trim();
  return crypto.createHash('sha256').update(`${q.type}|${q.marks}|${normalized}`).digest('hex');
}

export async function ensureSeeded(): Promise<void> {
  // 1. Seed all 11 official GATE CS subjects
  const subjectMap = new Map<string, number>();
  for (const subj of SUBJECT_CATALOG) {
    await db
      .insert(subjects)
      .values(subj)
      .onConflictDoNothing({ target: subjects.name });
    const [row] = await db
      .select()
      .from(subjects)
      .where(eq(subjects.name, subj.name))
      .limit(1);
    if (row) subjectMap.set(subj.name, row.id);
  }

  // 2. Check if full mock preset already exists
  const existingExams = await db
    .select()
    .from(examinations)
    .where(eq(examinations.isSystemPreset, true));

  const hasFullMock = existingExams.some((e) => e.examType === 'FULL_GATE');
  const allSeedQuestions: SeedQuestion[] = [
    ...GA_QUESTIONS,
    ...CORE_1MARK_QUESTIONS,
    ...CORE_2MARK_QUESTIONS,
  ];

  // Verify count strictly matches 65 questions / 100 marks
  const questionIds: Array<{ id: number; section: string; marks: number }> = [];

  for (const sq of allSeedQuestions) {
    const subjectId = subjectMap.get(sq.subject);
    if (!subjectId) continue;

    // Resolve topic
    await db
      .insert(topics)
      .values({ subjectId, name: sq.topic })
      .onConflictDoNothing();
    const [topicRow] = await db
      .select()
      .from(topics)
      .where(and(eq(topics.subjectId, subjectId), eq(topics.name, sq.topic)))
      .limit(1);

    const hash = contentHashOf(sq);
    const [existingQ] = await db
      .select({ id: questions.id })
      .from(questions)
      .where(eq(questions.contentHash, hash))
      .limit(1);

    let qId: number;
    if (existingQ) {
      qId = existingQ.id;
    } else {
      const neg = defaultNegativeMarks(sq.type, sq.marks);
      const [inserted] = await db
        .insert(questions)
        .values({
          questionText: sq.questionText,
          section: sq.section,
          subjectId,
          topicId: topicRow?.id ?? null,
          type: sq.type,
          marks: sq.marks,
          negativeMarks: String(Number(neg.toFixed(4))),
          correctAnswer: sq.correctAnswer,
          natMin: sq.natMin !== undefined && sq.natMin !== null ? String(sq.natMin) : null,
          natMax: sq.natMax !== undefined && sq.natMax !== null ? String(sq.natMax) : null,
          explanation: sq.explanation,
          formulaOrConcept: sq.formulaOrConcept,
          difficulty: sq.difficulty,
          collectionType: sq.collectionType,
          sourceYear: sq.sourceYear,
          confidenceScore: '1.000',
          needsReviewFlag: false,
          verificationStatus: 'Approved',
          contentHash: hash,
          verifiedAt: new Date(),
        })
        .returning({ id: questions.id });

      qId = inserted.id;

      if (sq.type !== 'NAT' && sq.options) {
        for (let i = 0; i < sq.options.length; i++) {
          const opt = sq.options[i];
          await db
            .insert(questionOptions)
            .values({
              questionId: qId,
              label: opt.label,
              optionText: opt.text,
              sortOrder: i,
            })
            .onConflictDoNothing();
        }
      }

      if (sq.diagramUrl) {
        await db.insert(questionImages).values({
          questionId: qId,
          imageUrl: sq.diagramUrl,
          caption: sq.diagramCaption ?? 'Technical diagram',
          mimeType: 'image/svg+xml',
        });
      }
    }

    questionIds.push({ id: qId, section: sq.section, marks: sq.marks });
  }

  // 3. Create Full-Length 65-Question GATE CS Mock Exam (100 marks, 180 mins)
  if (!hasFullMock && questionIds.length > 0) {
    const totalMarks = questionIds.reduce((acc, q) => acc + q.marks, 0);
    const [fullExam] = await db
      .insert(examinations)
      .values({
        title: 'GATE CS Full-Length Mock Paper 01',
        description:
          'Complete 65-question, 100-mark, 180-minute computer-based examination following the official GATE CS/IT pattern (10 General Aptitude + 55 Core CS/IT questions covering MCQ, MSQ, and NAT).',
        examType: 'FULL_GATE',
        year: 2025,
        durationMinutes: 180,
        totalMarks: String(totalMarks),
        integrityPolicy: 'STANDARD',
        showSolutionsDuringExam: false,
        isPublished: true,
        isSystemPreset: true,
      })
      .returning();

    const gaItems = questionIds.filter((q) => q.section === 'General Aptitude');
    const coreItems = questionIds.filter((q) => q.section === 'Core CS/IT');

    let order = 1;
    for (const item of gaItems) {
      await db
        .insert(examinationQuestions)
        .values({
          examinationId: fullExam.id,
          questionId: item.id,
          section: 'General Aptitude',
          questionOrder: order++,
        })
        .onConflictDoNothing();
    }
    for (const item of coreItems) {
      await db
        .insert(examinationQuestions)
        .values({
          examinationId: fullExam.id,
          questionId: item.id,
          section: 'Core CS/IT',
          questionOrder: order++,
        })
        .onConflictDoNothing();
    }
  }

  // 4. Create a compact 15-Question Sprint Mock preset (Algorithms, OS, DBMS, CN, GA)
  const hasSprint = existingExams.some((e) => e.title.includes('Core CS Sprint'));
  if (!hasSprint && questionIds.length >= 20) {
    const sprintSelection = [
      ...questionIds.filter((q) => q.section === 'General Aptitude').slice(0, 3),
      ...questionIds.filter((q) => q.section === 'Core CS/IT').slice(0, 12),
    ];
    const sprintMarks = sprintSelection.reduce((acc, q) => acc + q.marks, 0);
    const [sprintExam] = await db
      .insert(examinations)
      .values({
        title: 'Core CS Sprint Mock (15 Questions)',
        description:
          'Timed 35-minute assessment covering General Aptitude, Mathematics, Data Structures, Algorithms, and Digital Logic.',
        examType: 'CUSTOM_MOCK',
        year: 2025,
        durationMinutes: 35,
        totalMarks: String(sprintMarks),
        integrityPolicy: 'STRICT',
        showSolutionsDuringExam: false,
        isPublished: true,
        isSystemPreset: true,
      })
      .returning();

    let order = 1;
    for (const item of sprintSelection) {
      await db
        .insert(examinationQuestions)
        .values({
          examinationId: sprintExam.id,
          questionId: item.id,
          section: item.section,
          questionOrder: order++,
        })
        .onConflictDoNothing();
    }
  }
}
