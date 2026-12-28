import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  attemptResponses,
  driveFiles,
  examAttempts,
  examResults,
  examinationQuestions,
  examinations,
  ingestionJobs,
  integrityViolations,
  questionOptions,
  questions,
  subjects,
  topics,
  users,
} from './src/db/schema.ts';
import { requireAdmin, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { defaultNegativeMarks, evaluateSingleResponse, type QuestionType } from './src/server/evaluation.ts';
import {
  downloadDrivePdf,
  ensureDriveFolder,
  listDrivePdfFiles,
  uploadPdfToDrive,
  verifyDriveConnection,
} from './src/server/drive.ts';
import {
  isPdfMagicHeader,
  queuePdfIngestionJob,
  safeResolvePdfPath,
} from './src/server/ingestion.ts';
import {
  finalizeAttemptTransaction,
  getExamSummary,
  loadQuestionsWithAssets,
} from './src/server/attempt-service.ts';
import { ensureSeeded } from './src/server/seed.ts';

dotenv.config();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

// Rate limiters
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
});
const uploadLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', apiLimiter);

// Multer in-memory upload limited to 20 MB per PDF
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are permitted.'));
    }
  },
});

// Lazy idempotent seeder (never runs SQL eagerly at module boot!)
let seedPromise: Promise<void> | null = null;
async function ensureDbReady() {
  if (!seedPromise) {
    seedPromise = ensureSeeded().catch((err) => {
      seedPromise = null;
      console.error('Database seed failed:', err);
      throw err;
    });
  }
  await seedPromise;
}

function getGoogleAccessToken(req: express.Request): string | undefined {
  const header = req.headers['x-google-access-token'];
  if (typeof header === 'string' && header.trim().length > 10) {
    return header.trim();
  }
  return undefined;
}

function parseIntParam(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function handleError(res: express.Response, err: unknown, fallback = 'Request failed') {
  console.error(fallback, err);
  const message = err instanceof Error ? err.message : fallback;
  res.status(500).json({ error: message });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Auth profile + initial sync
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDbReady();
    res.json({ user: req.dbUser });
  } catch (err) {
    handleError(res, err, 'Failed to load profile');
  }
});

// Subjects & topics catalog
app.get('/api/catalog', requireAuth, async (_req, res) => {
  try {
    await ensureDbReady();
    const subjectRows = await db.select().from(subjects).orderBy(asc(subjects.sortOrder));
    const topicRows = await db.select().from(topics).orderBy(asc(topics.name));
    const yearRows = await db
      .selectDistinct({ year: questions.sourceYear })
      .from(questions)
      .where(sql`${questions.sourceYear} IS NOT NULL`)
      .orderBy(desc(questions.sourceYear));
    const sourceRows = await db
      .select({ id: driveFiles.id, fileName: driveFiles.fileName, sourceYear: driveFiles.sourceYear })
      .from(driveFiles)
      .orderBy(desc(driveFiles.uploadedAt));

    res.json({
      subjects: subjectRows,
      topics: topicRows,
      years: yearRows.map((y) => y.year).filter((y): y is number => y !== null),
      sourceFiles: sourceRows,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load catalog');
  }
});

// Student Dashboard: metrics, exams, attempt history, weak/strong topics, recommendations
app.get('/api/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDbReady();
    const userId = req.dbUser!.id;

    const examRows = await db
      .select()
      .from(examinations)
      .where(eq(examinations.isPublished, true))
      .orderBy(desc(examinations.isSystemPreset), desc(examinations.createdAt));

    const examsWithMeta = (
      await Promise.all(examRows.map((e) => getExamSummary(e.id)))
    ).filter((e): e is NonNullable<typeof e> => e !== null && e.questionCount > 0);

    const attemptRows = await db
      .select({
        attemptId: examAttempts.id,
        examinationId: examAttempts.examinationId,
        examTitle: examinations.title,
        examType: examinations.examType,
        mode: examAttempts.mode,
        status: examAttempts.status,
        startedAt: examAttempts.startedAt,
        deadlineAt: examAttempts.deadlineAt,
        submittedAt: examAttempts.submittedAt,
        submissionReason: examAttempts.submissionReason,
        violationCount: examAttempts.violationCount,
        totalMarks: examResults.totalMarks,
        positiveMarks: examResults.positiveMarks,
        negativeMarks: examResults.negativeMarks,
        finalScore: examResults.finalScore,
        accuracy: examResults.accuracy,
        attemptPercentage: examResults.attemptPercentage,
        correctCount: examResults.correctCount,
        incorrectCount: examResults.incorrectCount,
        unattemptedCount: examResults.unattemptedCount,
        timeTakenSeconds: examResults.timeTakenSeconds,
        breakdownJson: examResults.breakdownJson,
      })
      .from(examAttempts)
      .innerJoin(examinations, eq(examAttempts.examinationId, examinations.id))
      .leftJoin(examResults, eq(examAttempts.id, examResults.attemptId))
      .where(eq(examAttempts.userId, userId))
      .orderBy(desc(examAttempts.startedAt));

    // Auto-finalize any expired IN_PROGRESS attempts for this user
    const now = new Date();
    for (const row of attemptRows) {
      if (row.status === 'IN_PROGRESS' && now.getTime() >= row.deadlineAt.getTime()) {
        await finalizeAttemptTransaction(row.attemptId, 'TIMEOUT', row.deadlineAt);
      }
    }

    const completed = attemptRows.filter((a) => a.status === 'SUBMITTED' && a.finalScore !== null);
    const totalTests = completed.length;
    const scores = completed.map((a) => Number(a.finalScore ?? 0));
    const highestScore = scores.length ? Math.max(...scores) : 0;
    const averageScore = scores.length
      ? Math.round((scores.reduce((s, v) => s + v, 0) / scores.length) * 100) / 100
      : 0;
    const totalNegative = Math.round(
      completed.reduce((s, a) => s + Number(a.negativeMarks ?? 0), 0) * 100,
    ) / 100;

    // Aggregate subject-wise & topic-wise mastery from actual exam results
    const subjectAgg = new Map<
      string,
      { subject: string; correct: number; incorrect: number; unattempted: number; timeSec: number }
    >();
    const topicAgg = new Map<
      string,
      { subject: string; topic: string; correct: number; incorrect: number; unattempted: number }
    >();

    for (const c of completed) {
      const bj = c.breakdownJson as {
        subjects?: Array<{
          label: string;
          correct: number;
          incorrect: number;
          unattempted: number;
          timeSpentSeconds: number;
        }>;
        topics?: Array<{
          subject: string;
          topic: string;
          correct: number;
          incorrect: number;
          unattempted: number;
        }>;
      } | null;

      if (bj?.subjects) {
        for (const s of bj.subjects) {
          const prev = subjectAgg.get(s.label) ?? {
            subject: s.label,
            correct: 0,
            incorrect: 0,
            unattempted: 0,
            timeSec: 0,
          };
          prev.correct += s.correct;
          prev.incorrect += s.incorrect;
          prev.unattempted += s.unattempted;
          prev.timeSec += s.timeSpentSeconds;
          subjectAgg.set(s.label, prev);
        }
      }
      if (bj?.topics) {
        for (const t of bj.topics) {
          const key = `${t.subject}::${t.topic}`;
          const prev = topicAgg.get(key) ?? {
            subject: t.subject,
            topic: t.topic,
            correct: 0,
            incorrect: 0,
            unattempted: 0,
          };
          prev.correct += t.correct;
          prev.incorrect += t.incorrect;
          prev.unattempted += t.unattempted;
          topicAgg.set(key, prev);
        }
      }
    }

    const subjectPerformance = Array.from(subjectAgg.values()).map((s) => {
      const attempted = s.correct + s.incorrect;
      return {
        ...s,
        accuracy: attempted > 0 ? Math.round((s.correct / attempted) * 1000) / 10 : 0,
      };
    });

    const topicPerformance = Array.from(topicAgg.values())
      .map((t) => {
        const attempted = t.correct + t.incorrect;
        return {
          ...t,
          attempted,
          accuracy: attempted > 0 ? Math.round((t.correct / attempted) * 1000) / 10 : 0,
        };
      })
      .filter((t) => t.attempted > 0)
      .sort((a, b) => a.accuracy - b.accuracy);

    const weakTopics = topicPerformance.filter((t) => t.accuracy < 60).slice(0, 5);
    const strongTopics = [...topicPerformance]
      .sort((a, b) => b.accuracy - a.accuracy)
      .filter((t) => t.accuracy >= 70)
      .slice(0, 5);

    const recommendations: string[] = [];
    if (completed.length === 0) {
      recommendations.push(
        'Attempt the full-length GATE CS Mock Paper 01 to establish your baseline score and subject-wise accuracy.',
      );
    } else {
      if (weakTopics.length > 0) {
        recommendations.push(
          `Focus revision on ${weakTopics
            .slice(0, 2)
            .map((t) => `${t.topic} (${t.subject})`)
            .join(' and ')} — accuracy is below 60%.`,
        );
      }
      if (totalNegative > completed.length * 3) {
        recommendations.push(
          `Negative marking deducted ${totalNegative.toFixed(2)} marks across completed attempts. Avoid blind guessing on MCQ questions.`,
        );
      }
      if (recommendations.length === 0) {
        recommendations.push(
          'Strong accuracy across attempted subjects. Challenge yourself with a timed 2-mark MSQ and NAT drill in Quick Practice.',
        );
      }
    }

    const approvedCountRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(questions)
      .where(eq(questions.verificationStatus, 'Approved'));

    res.json({
      stats: {
        totalTests,
        highestScore,
        averageScore,
        totalNegativeMarks: totalNegative,
        approvedQuestionCount: approvedCountRes[0]?.count ?? 0,
      },
      exams: examsWithMeta.filter((e) => e.examType === 'FULL_GATE' || e.examType === 'CUSTOM_MOCK'),
      attempts: attemptRows.map((a) => ({
        attemptId: a.attemptId,
        examinationId: a.examinationId,
        examTitle: a.examTitle,
        examType: a.examType,
        mode: a.mode,
        status: a.status,
        startedAt: a.startedAt,
        submittedAt: a.submittedAt,
        submissionReason: a.submissionReason,
        violationCount: a.violationCount,
        totalMarks: a.totalMarks !== null ? Number(a.totalMarks) : null,
        positiveMarks: a.positiveMarks !== null ? Number(a.positiveMarks) : null,
        negativeMarks: a.negativeMarks !== null ? Number(a.negativeMarks) : null,
        finalScore: a.finalScore !== null ? Number(a.finalScore) : null,
        accuracy: a.accuracy !== null ? Number(a.accuracy) : null,
        attemptPercentage: a.attemptPercentage !== null ? Number(a.attemptPercentage) : null,
        correctCount: a.correctCount,
        incorrectCount: a.incorrectCount,
        unattemptedCount: a.unattemptedCount,
        timeTakenSeconds: a.timeTakenSeconds,
      })),
      scoreTrend: [...completed]
        .reverse()
        .slice(-10)
        .map((c, idx) => ({
          label: `Test ${idx + 1}`,
          title: c.examTitle,
          score: Number(c.finalScore ?? 0),
          maxMarks: Number(c.totalMarks ?? 100),
          accuracy: Number(c.accuracy ?? 0),
          negativeMarks: Number(c.negativeMarks ?? 0),
        })),
      subjectPerformance,
      weakTopics,
      strongTopics,
      recommendations,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load dashboard');
  }
});

// Public approved question bank (for students & admins; admins can inspect all statuses)
app.get('/api/questions', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDbReady();
    const isAdmin = req.dbUser!.role === 'admin';
    const subjectId = parseIntParam(req.query.subjectId);
    const topicId = parseIntParam(req.query.topicId);
    const year = parseIntParam(req.query.year);
    const sourceFileId = parseIntParam(req.query.sourceFileId);
    const type = typeof req.query.type === 'string' ? req.query.type.toUpperCase() : '';
    const marks = parseIntParam(req.query.marks);
    const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : '';
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const conditions = [];
    if (!isAdmin) {
      conditions.push(eq(questions.verificationStatus, 'Approved'));
    } else if (status && ['Pending', 'Approved', 'Rejected'].includes(status)) {
      conditions.push(eq(questions.verificationStatus, status));
    }
    if (subjectId) conditions.push(eq(questions.subjectId, subjectId));
    if (topicId) conditions.push(eq(questions.topicId, topicId));
    if (year) conditions.push(eq(questions.sourceYear, year));
    if (sourceFileId) conditions.push(eq(questions.sourceFileDbId, sourceFileId));
    if (type && ['MCQ', 'MSQ', 'NAT'].includes(type)) conditions.push(eq(questions.type, type));
    if (marks && (marks === 1 || marks === 2)) conditions.push(eq(questions.marks, marks));
    if (difficulty && ['Easy', 'Medium', 'Hard'].includes(difficulty)) {
      conditions.push(eq(questions.difficulty, difficulty));
    }

    const rows = await db
      .select({
        id: questions.id,
        questionText: questions.questionText,
        section: questions.section,
        subjectId: questions.subjectId,
        subjectName: subjects.name,
        topicId: questions.topicId,
        topicName: topics.name,
        type: questions.type,
        marks: questions.marks,
        negativeMarks: questions.negativeMarks,
        correctAnswer: questions.correctAnswer,
        natMin: questions.natMin,
        natMax: questions.natMax,
        explanation: questions.explanation,
        formulaOrConcept: questions.formulaOrConcept,
        difficulty: questions.difficulty,
        collectionType: questions.collectionType,
        sourceFileDbId: questions.sourceFileDbId,
        sourceFileName: driveFiles.fileName,
        sourceDriveUrl: driveFiles.driveUrl,
        sourcePage: questions.sourcePage,
        sourceYear: questions.sourceYear,
        questionNumber: questions.questionNumber,
        confidenceScore: questions.confidenceScore,
        needsReviewFlag: questions.needsReviewFlag,
        verificationStatus: questions.verificationStatus,
      })
      .from(questions)
      .innerJoin(subjects, eq(questions.subjectId, subjects.id))
      .leftJoin(topics, eq(questions.topicId, topics.id))
      .leftJoin(driveFiles, eq(questions.sourceFileDbId, driveFiles.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(questions.id))
      .limit(200);

    const filtered = search
      ? rows.filter(
          (r) =>
            r.questionText.toLowerCase().includes(search) ||
            (r.topicName ?? '').toLowerCase().includes(search) ||
            r.subjectName.toLowerCase().includes(search),
        )
      : rows;

    const { optionsByQ, imagesByQ } = await loadQuestionsWithAssets(filtered.map((r) => r.id));

    res.json({
      questions: filtered.map((r) => ({
        ...r,
        negativeMarks: Number(r.negativeMarks),
        natMin: r.natMin !== null ? Number(r.natMin) : null,
        natMax: r.natMax !== null ? Number(r.natMax) : null,
        confidenceScore: r.confidenceScore !== null ? Number(r.confidenceScore) : null,
        // Never leak keys to students in unverified contexts; approved bank shows metadata safely
        correctAnswer: isAdmin ? r.correctAnswer : undefined,
        explanation: isAdmin ? r.explanation : undefined,
        options: optionsByQ.get(r.id) ?? [],
        images: imagesByQ.get(r.id) ?? [],
      })),
    });
  } catch (err) {
    handleError(res, err, 'Failed to query question bank');
  }
});

// Examination details (for instructions screen)
app.get('/api/exams/:examId', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDbReady();
    const examId = parseIntParam(req.params.examId);
    if (!examId) {
      res.status(400).json({ error: 'Invalid examination ID' });
      return;
    }
    const summary = await getExamSummary(examId);
    if (!summary) {
      res.status(404).json({ error: 'Examination not found' });
      return;
    }
    res.json({ exam: summary });
  } catch (err) {
    handleError(res, err, 'Failed to load examination details');
  }
});

// Start a new examination attempt (or resume active one)
app.post('/api/exams/:examId/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDbReady();
    const examId = parseIntParam(req.params.examId);
    if (!examId) {
      res.status(400).json({ error: 'Invalid examination ID' });
      return;
    }

    const [exam] = await db
      .select()
      .from(examinations)
      .where(eq(examinations.id, examId))
      .limit(1);

    if (!exam) {
      res.status(404).json({ error: 'Examination not found' });
      return;
    }

    const userId = req.dbUser!.id;
    const requestedMode = req.body?.mode === 'LEARNING' ? 'LEARNING' : exam.examType === 'QUICK_LEARNING' ? 'LEARNING' : 'EXAM';

    // Resume if an unexpired IN_PROGRESS attempt already exists (unless explicitly starting fresh)
    if (!req.body?.forceNew) {
      const existing = await db
        .select()
        .from(examAttempts)
        .where(
          and(
            eq(examAttempts.examinationId, examId),
            eq(examAttempts.userId, userId),
            eq(examAttempts.status, 'IN_PROGRESS'),
          ),
        )
        .orderBy(desc(examAttempts.startedAt))
        .limit(1);

      if (existing.length > 0) {
        const cur = existing[0];
        if (Date.now() < cur.deadlineAt.getTime()) {
          res.json({ attemptId: cur.id, resumed: true });
          return;
        }
        await finalizeAttemptTransaction(cur.id, 'TIMEOUT', cur.deadlineAt);
      }
    }

    const qRows = await db
      .select({
        questionId: examinationQuestions.questionId,
        section: examinationQuestions.section,
      })
      .from(examinationQuestions)
      .where(eq(examinationQuestions.examinationId, examId))
      .orderBy(asc(examinationQuestions.questionOrder));

    if (qRows.length === 0) {
      res.status(400).json({ error: 'This examination contains no approved questions.' });
      return;
    }

    const startedAt = new Date();
    const deadlineAt = new Date(startedAt.getTime() + exam.durationMinutes * 60 * 1000);
    const firstSection = qRows[0].section;

    const [attempt] = await db
      .insert(examAttempts)
      .values({
        examinationId: examId,
        userId,
        mode: requestedMode,
        status: 'IN_PROGRESS',
        startedAt,
        deadlineAt,
        activeSection: firstSection,
        currentQuestionOrder: 1,
      })
      .returning();

    // Initialize response slots
    await db.insert(attemptResponses).values(
      qRows.map((q, idx) => ({
        attemptId: attempt.id,
        questionId: q.questionId,
        status: idx === 0 ? 'NOT_ANSWERED' : 'NOT_VISITED',
        selectedAnswer: null,
        timeSpentSeconds: 0,
      })),
    );

    res.status(201).json({ attemptId: attempt.id, resumed: false });
  } catch (err) {
    handleError(res, err, 'Failed to start examination');
  }
});

// Quick Practice Test Generator
const QuickPracticeSchema = z.object({
  title: z.string().min(2).max(120).optional(),
  mode: z.enum(['EXAM', 'LEARNING']).default('EXAM'),
  subjectId: z.number().int().positive().nullable().optional(),
  topicId: z.number().int().positive().nullable().optional(),
  sourceFileId: z.number().int().positive().nullable().optional(),
  year: z.number().int().nullable().optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).nullable().optional(),
  questionCount: z.number().int().min(3).max(65).default(10),
  durationMinutes: z.number().int().min(5).max(180).default(25),
});

app.post('/api/practice/create', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDbReady();
    const parsed = QuickPracticeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid practice test configuration.' });
      return;
    }
    const cfg = parsed.data;

    const conditions = [eq(questions.verificationStatus, 'Approved')];
    if (cfg.subjectId) conditions.push(eq(questions.subjectId, cfg.subjectId));
    if (cfg.topicId) conditions.push(eq(questions.topicId, cfg.topicId));
    if (cfg.sourceFileId) conditions.push(eq(questions.sourceFileDbId, cfg.sourceFileId));
    if (cfg.year) conditions.push(eq(questions.sourceYear, cfg.year));
    if (cfg.difficulty) conditions.push(eq(questions.difficulty, cfg.difficulty));

    const matching = await db
      .select()
      .from(questions)
      .where(and(...conditions))
      .orderBy(sql`random()`)
      .limit(cfg.questionCount);

    if (matching.length === 0) {
      res.status(404).json({ error: 'No approved questions match the selected filters.' });
      return;
    }

    const totalMarks = matching.reduce((sum, q) => sum + q.marks, 0);
    const [exam] = await db
      .insert(examinations)
      .values({
        title:
          cfg.title?.trim() ||
          `Quick ${cfg.mode === 'LEARNING' ? 'Learning' : 'Exam'} Practice (${matching.length}Q)`,
        description: `Custom ${cfg.mode.toLowerCase()} practice session generated from ${matching.length} approved questions.`,
        examType: cfg.mode === 'LEARNING' ? 'QUICK_LEARNING' : 'QUICK_EXAM',
        year: cfg.year ?? null,
        durationMinutes: cfg.durationMinutes,
        totalMarks: String(totalMarks),
        integrityPolicy: cfg.mode === 'LEARNING' ? 'OFF' : 'STANDARD',
        showSolutionsDuringExam: cfg.mode === 'LEARNING',
        isPublished: false,
        isSystemPreset: false,
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    // Order General Aptitude first, then Core CS/IT
    const ordered = [
      ...matching.filter((q) => q.section === 'General Aptitude'),
      ...matching.filter((q) => q.section !== 'General Aptitude'),
    ];

    for (let i = 0; i < ordered.length; i++) {
      await db.insert(examinationQuestions).values({
        examinationId: exam.id,
        questionId: ordered[i].id,
        section: ordered[i].section,
        questionOrder: i + 1,
      });
    }

    const startedAt = new Date();
    const deadlineAt = new Date(startedAt.getTime() + cfg.durationMinutes * 60 * 1000);
    const [attempt] = await db
      .insert(examAttempts)
      .values({
        examinationId: exam.id,
        userId: req.dbUser!.id,
        mode: cfg.mode,
        status: 'IN_PROGRESS',
        startedAt,
        deadlineAt,
        activeSection: ordered[0].section,
        currentQuestionOrder: 1,
      })
      .returning();

    await db.insert(attemptResponses).values(
      ordered.map((q, idx) => ({
        attemptId: attempt.id,
        questionId: q.id,
        status: idx === 0 ? 'NOT_ANSWERED' : 'NOT_VISITED',
        selectedAnswer: null,
        timeSpentSeconds: 0,
      })),
    );

    res.status(201).json({ examId: exam.id, attemptId: attempt.id });
  } catch (err) {
    handleError(res, err, 'Failed to create practice session');
  }
});

// Active exam state loader (strictly strips answer keys while IN_PROGRESS!)
app.get('/api/attempts/:attemptId', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDbReady();
    const attemptId = parseIntParam(req.params.attemptId);
    if (!attemptId) {
      res.status(400).json({ error: 'Invalid attempt ID' });
      return;
    }

    let [attempt] = await db
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.id, attemptId))
      .limit(1);

    if (!attempt) {
      res.status(404).json({ error: 'Attempt not found' });
      return;
    }
    if (attempt.userId !== req.dbUser!.id && req.dbUser!.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden: Not your examination attempt' });
      return;
    }

    // Server-side authoritative deadline check
    const now = new Date();
    if (attempt.status === 'IN_PROGRESS' && now.getTime() >= attempt.deadlineAt.getTime()) {
      const finalized = await finalizeAttemptTransaction(attemptId, 'TIMEOUT', attempt.deadlineAt);
      attempt = finalized.attempt;
    }

    const [exam] = await db
      .select()
      .from(examinations)
      .where(eq(examinations.id, attempt.examinationId))
      .limit(1);

    const eqRows = await db
      .select({
        questionOrder: examinationQuestions.questionOrder,
        section: examinationQuestions.section,
        marksOverride: examinationQuestions.marksOverride,
        negOverride: examinationQuestions.negativeMarksOverride,
        id: questions.id,
        questionText: questions.questionText,
        type: questions.type,
        marks: questions.marks,
        negativeMarks: questions.negativeMarks,
        subjectName: subjects.name,
        topicName: topics.name,
        difficulty: questions.difficulty,
        sourceYear: questions.sourceYear,
        sourcePage: questions.sourcePage,
      })
      .from(examinationQuestions)
      .innerJoin(questions, eq(examinationQuestions.questionId, questions.id))
      .innerJoin(subjects, eq(questions.subjectId, subjects.id))
      .leftJoin(topics, eq(questions.topicId, topics.id))
      .where(eq(examinationQuestions.examinationId, attempt.examinationId))
      .orderBy(asc(examinationQuestions.questionOrder));

    const { optionsByQ, imagesByQ } = await loadQuestionsWithAssets(eqRows.map((r) => r.id));
    const respRows = await db
      .select()
      .from(attemptResponses)
      .where(eq(attemptResponses.attemptId, attemptId));
    const respMap = new Map(respRows.map((r) => [r.questionId, r]));

    const remainingSeconds =
      attempt.status === 'SUBMITTED'
        ? 0
        : Math.max(0, Math.floor((attempt.deadlineAt.getTime() - now.getTime()) / 1000));

    res.json({
      attempt: {
        id: attempt.id,
        examinationId: attempt.examinationId,
        mode: attempt.mode,
        status: attempt.status,
        startedAt: attempt.startedAt,
        deadlineAt: attempt.deadlineAt,
        submittedAt: attempt.submittedAt,
        submissionReason: attempt.submissionReason,
        violationCount: attempt.violationCount,
        activeSection: attempt.activeSection,
        currentQuestionOrder: attempt.currentQuestionOrder,
        remainingSeconds,
        serverNow: now.toISOString(),
      },
      exam: {
        id: exam.id,
        title: exam.title,
        durationMinutes: exam.durationMinutes,
        totalMarks: Number(exam.totalMarks),
        integrityPolicy: exam.integrityPolicy,
        showSolutionsDuringExam: exam.showSolutionsDuringExam,
      },
      questions: eqRows.map((q) => ({
        questionOrder: q.questionOrder,
        section: q.section,
        id: q.id,
        questionText: q.questionText,
        type: q.type,
        marks: q.marksOverride ?? q.marks,
        negativeMarks:
          q.negOverride !== null && q.negOverride !== undefined
            ? Number(q.negOverride)
            : Number(q.negativeMarks),
        subjectName: q.subjectName,
        topicName: q.topicName ?? 'General',
        difficulty: q.difficulty,
        options: optionsByQ.get(q.id) ?? [],
        images: imagesByQ.get(q.id) ?? [],
      })),
      responses: eqRows.map((q) => {
        const r = respMap.get(q.id);
        return {
          questionId: q.id,
          status: r?.status ?? 'NOT_VISITED',
          selectedAnswer: r?.selectedAnswer ?? null,
          timeSpentSeconds: r?.timeSpentSeconds ?? 0,
        };
      }),
    });
  } catch (err) {
    handleError(res, err, 'Failed to load examination attempt');
  }
});

// Save a single response & cursor position persistently
const SaveResponseSchema = z.object({
  questionId: z.number().int().positive(),
  status: z.enum([
    'NOT_VISITED',
    'NOT_ANSWERED',
    'ANSWERED',
    'MARKED_FOR_REVIEW',
    'ANSWERED_AND_MARKED',
  ]),
  selectedAnswer: z.string().max(120).nullable().optional(),
  timeSpentSeconds: z.number().int().min(0).max(86400).optional(),
  activeSection: z.string().max(60).optional(),
  currentQuestionOrder: z.number().int().min(1).max(200).optional(),
});

app.put('/api/attempts/:attemptId/response', requireAuth, async (req: AuthRequest, res) => {
  try {
    const attemptId = parseIntParam(req.params.attemptId);
    if (!attemptId) {
      res.status(400).json({ error: 'Invalid attempt ID' });
      return;
    }

    const parsed = SaveResponseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid response payload' });
      return;
    }

    const [attempt] = await db
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.id, attemptId))
      .limit(1);

    if (!attempt || attempt.userId !== req.dbUser!.id) {
      res.status(404).json({ error: 'Attempt not found' });
      return;
    }

    const now = new Date();
    if (attempt.status === 'SUBMITTED') {
      res.status(409).json({ error: 'Examination already submitted', submitted: true });
      return;
    }
    if (now.getTime() >= attempt.deadlineAt.getTime()) {
      await finalizeAttemptTransaction(attemptId, 'TIMEOUT', attempt.deadlineAt);
      res.status(409).json({ error: 'Examination time expired and was auto-submitted', submitted: true });
      return;
    }

    const data = parsed.data;
    await db
      .insert(attemptResponses)
      .values({
        attemptId,
        questionId: data.questionId,
        status: data.status,
        selectedAnswer: data.selectedAnswer ?? null,
        timeSpentSeconds: data.timeSpentSeconds ?? 0,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [attemptResponses.attemptId, attemptResponses.questionId],
        set: {
          status: data.status,
          selectedAnswer: data.selectedAnswer ?? null,
          timeSpentSeconds: data.timeSpentSeconds ?? sql`${attemptResponses.timeSpentSeconds}`,
          updatedAt: now,
        },
      });

    if (data.activeSection || data.currentQuestionOrder) {
      await db
        .update(examAttempts)
        .set({
          activeSection: data.activeSection ?? attempt.activeSection,
          currentQuestionOrder: data.currentQuestionOrder ?? attempt.currentQuestionOrder,
        })
        .where(eq(examAttempts.id, attemptId));
    }

    res.json({
      saved: true,
      remainingSeconds: Math.max(0, Math.floor((attempt.deadlineAt.getTime() - now.getTime()) / 1000)),
    });
  } catch (err) {
    handleError(res, err, 'Failed to save answer');
  }
});

// Learning mode only: reveal solution after answering a single question
app.get('/api/attempts/:attemptId/reveal/:questionId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const attemptId = parseIntParam(req.params.attemptId);
    const questionId = parseIntParam(req.params.questionId);
    if (!attemptId || !questionId) {
      res.status(400).json({ error: 'Invalid parameters' });
      return;
    }

    const [attempt] = await db
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.id, attemptId))
      .limit(1);

    if (!attempt || attempt.userId !== req.dbUser!.id) {
      res.status(404).json({ error: 'Attempt not found' });
      return;
    }
    if (attempt.mode !== 'LEARNING' && attempt.status !== 'SUBMITTED') {
      res.status(403).json({
        error: 'Solutions cannot be revealed during an active timed examination.',
      });
      return;
    }

    const [q] = await db
      .select({
        id: questions.id,
        type: questions.type,
        marks: questions.marks,
        negativeMarks: questions.negativeMarks,
        correctAnswer: questions.correctAnswer,
        natMin: questions.natMin,
        natMax: questions.natMax,
        explanation: questions.explanation,
        formulaOrConcept: questions.formulaOrConcept,
        section: questions.section,
        difficulty: questions.difficulty,
        subjectName: subjects.name,
        topicName: topics.name,
      })
      .from(questions)
      .innerJoin(subjects, eq(questions.subjectId, subjects.id))
      .leftJoin(topics, eq(questions.topicId, topics.id))
      .where(eq(questions.id, questionId))
      .limit(1);

    if (!q) {
      res.status(404).json({ error: 'Question not found' });
      return;
    }

    const [resp] = await db
      .select()
      .from(attemptResponses)
      .where(
        and(
          eq(attemptResponses.attemptId, attemptId),
          eq(attemptResponses.questionId, questionId),
        ),
      )
      .limit(1);

    const evaluated = evaluateSingleResponse(
      {
        id: q.id,
        type: q.type as QuestionType,
        marks: q.marks,
        negativeMarks: Number(q.negativeMarks),
        correctAnswer: q.correctAnswer,
        natMin: q.natMin !== null ? Number(q.natMin) : null,
        natMax: q.natMax !== null ? Number(q.natMax) : null,
        section: q.section,
        subjectName: q.subjectName,
        topicName: q.topicName ?? 'General',
        difficulty: q.difficulty,
      },
      resp?.selectedAnswer,
    );

    res.json({
      correctAnswer: q.correctAnswer,
      natMin: q.natMin !== null ? Number(q.natMin) : null,
      natMax: q.natMax !== null ? Number(q.natMax) : null,
      explanation: q.explanation,
      formulaOrConcept: q.formulaOrConcept,
      outcome: evaluated.outcome,
      marksAwarded: evaluated.marksAwarded,
    });
  } catch (err) {
    handleError(res, err, 'Failed to reveal solution');
  }
});

// Log integrity violation & auto-submit according to policy (idempotent deduped)
const ViolationSchema = z.object({
  violationType: z.enum([
    'FULLSCREEN_EXIT',
    'TAB_SWITCH',
    'WINDOW_BLUR',
    'RELOAD_ATTEMPT',
    'COPY_ATTEMPT',
  ]),
  eventKey: z.string().min(4).max(120),
  details: z.string().max(300).optional().default(''),
});

app.post('/api/attempts/:attemptId/violation', requireAuth, async (req: AuthRequest, res) => {
  try {
    const attemptId = parseIntParam(req.params.attemptId);
    if (!attemptId) {
      res.status(400).json({ error: 'Invalid attempt ID' });
      return;
    }

    const parsed = ViolationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid violation payload' });
      return;
    }

    const [attempt] = await db
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.id, attemptId))
      .limit(1);

    if (!attempt || attempt.userId !== req.dbUser!.id) {
      res.status(404).json({ error: 'Attempt not found' });
      return;
    }

    if (attempt.status === 'SUBMITTED') {
      res.json({ action: 'ALREADY_SUBMITTED', violationCount: attempt.violationCount });
      return;
    }

    const [exam] = await db
      .select()
      .from(examinations)
      .where(eq(examinations.id, attempt.examinationId))
      .limit(1);

    if (attempt.mode === 'LEARNING' || exam.integrityPolicy === 'OFF') {
      res.json({ action: 'IGNORED', violationCount: attempt.violationCount });
      return;
    }

    const v = parsed.data;
    const inserted = await db
      .insert(integrityViolations)
      .values({
        attemptId,
        violationType: v.violationType,
        eventKey: v.eventKey,
        details: v.details,
      })
      .onConflictDoNothing({
        target: [integrityViolations.attemptId, integrityViolations.eventKey],
      })
      .returning();

    // If duplicate eventKey, do not double-count
    if (inserted.length === 0) {
      res.json({ action: 'DEDUPLICATED', violationCount: attempt.violationCount });
      return;
    }

    const nextCount = attempt.violationCount + 1;
    await db
      .update(examAttempts)
      .set({ violationCount: nextCount })
      .where(eq(examAttempts.id, attemptId));

    const shouldSubmit =
      (exam.integrityPolicy === 'STRICT' && nextCount >= 1) ||
      (exam.integrityPolicy === 'STANDARD' && nextCount >= 2);

    if (shouldSubmit) {
      await finalizeAttemptTransaction(attemptId, v.violationType);
      res.json({
        action: 'AUTO_SUBMITTED',
        violationCount: nextCount,
        reason: v.violationType,
      });
      return;
    }

    res.json({
      action: 'WARNING',
      violationCount: nextCount,
      policy: exam.integrityPolicy,
      remainingWarnings: Math.max(0, 2 - nextCount),
    });
  } catch (err) {
    handleError(res, err, 'Failed to record integrity event');
  }
});

// Explicit manual or timeout submission (idempotent!)
app.post('/api/attempts/:attemptId/submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const attemptId = parseIntParam(req.params.attemptId);
    if (!attemptId) {
      res.status(400).json({ error: 'Invalid attempt ID' });
      return;
    }

    const [attempt] = await db
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.id, attemptId))
      .limit(1);

    if (!attempt || (attempt.userId !== req.dbUser!.id && req.dbUser!.role !== 'admin')) {
      res.status(404).json({ error: 'Attempt not found' });
      return;
    }

    const reasonRaw = typeof req.body?.reason === 'string' ? req.body.reason : 'MANUAL';
    const validReasons = [
      'MANUAL',
      'TIMEOUT',
      'FULLSCREEN_EXIT',
      'TAB_SWITCH',
      'WINDOW_BLUR',
      'ADMIN_TERMINATED',
    ];
    const reason =
      Date.now() >= attempt.deadlineAt.getTime()
        ? 'TIMEOUT'
        : validReasons.includes(reasonRaw)
          ? reasonRaw
          : 'MANUAL';

    const finalized = await finalizeAttemptTransaction(attemptId, reason);
    res.json({
      submitted: true,
      alreadySubmitted: finalized.alreadySubmitted,
      attemptId: finalized.attempt.id,
      submissionReason: finalized.attempt.submissionReason,
    });
  } catch (err) {
    handleError(res, err, 'Failed to submit examination');
  }
});

// Full post-examination scorecard + question-by-question review
app.get('/api/results/:attemptId', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDbReady();
    const attemptId = parseIntParam(req.params.attemptId);
    if (!attemptId) {
      res.status(400).json({ error: 'Invalid attempt ID' });
      return;
    }

    const [attempt] = await db
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.id, attemptId))
      .limit(1);

    if (!attempt) {
      res.status(404).json({ error: 'Attempt not found' });
      return;
    }
    if (attempt.userId !== req.dbUser!.id && req.dbUser!.role !== 'admin') {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    if (attempt.status !== 'SUBMITTED') {
      res.status(400).json({ error: 'Examination has not been submitted yet.' });
      return;
    }

    const [exam] = await db
      .select()
      .from(examinations)
      .where(eq(examinations.id, attempt.examinationId))
      .limit(1);

    const [result] = await db
      .select()
      .from(examResults)
      .where(eq(examResults.attemptId, attemptId))
      .limit(1);

    const violations = await db
      .select()
      .from(integrityViolations)
      .where(eq(integrityViolations.attemptId, attemptId))
      .orderBy(asc(integrityViolations.occurredAt));

    const eqRows = await db
      .select({
        questionOrder: examinationQuestions.questionOrder,
        section: examinationQuestions.section,
        marksOverride: examinationQuestions.marksOverride,
        negOverride: examinationQuestions.negativeMarksOverride,
        id: questions.id,
        questionText: questions.questionText,
        type: questions.type,
        marks: questions.marks,
        negativeMarks: questions.negativeMarks,
        correctAnswer: questions.correctAnswer,
        natMin: questions.natMin,
        natMax: questions.natMax,
        explanation: questions.explanation,
        formulaOrConcept: questions.formulaOrConcept,
        difficulty: questions.difficulty,
        sourceYear: questions.sourceYear,
        sourcePage: questions.sourcePage,
        sourceFileDbId: questions.sourceFileDbId,
        sourceFileName: driveFiles.fileName,
        sourceDriveUrl: driveFiles.driveUrl,
        subjectName: subjects.name,
        topicName: topics.name,
      })
      .from(examinationQuestions)
      .innerJoin(questions, eq(examinationQuestions.questionId, questions.id))
      .innerJoin(subjects, eq(questions.subjectId, subjects.id))
      .leftJoin(topics, eq(questions.topicId, topics.id))
      .leftJoin(driveFiles, eq(questions.sourceFileDbId, driveFiles.id))
      .where(eq(examinationQuestions.examinationId, attempt.examinationId))
      .orderBy(asc(examinationQuestions.questionOrder));

    const { optionsByQ, imagesByQ } = await loadQuestionsWithAssets(eqRows.map((r) => r.id));
    const respRows = await db
      .select()
      .from(attemptResponses)
      .where(eq(attemptResponses.attemptId, attemptId));
    const respMap = new Map(respRows.map((r) => [r.questionId, r]));

    const breakdown = result.breakdownJson as {
      sections: unknown[];
      subjects: unknown[];
      topics: unknown[];
      types: unknown[];
      marks: unknown[];
      perQuestion: Record<
        number,
        {
          outcome: string;
          marksAwarded: number;
          positiveContribution: number;
          negativeContribution: number;
          normalizedCandidateAnswer: string | null;
        }
      >;
    };

    res.json({
      attempt: {
        id: attempt.id,
        mode: attempt.mode,
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
        submissionReason: attempt.submissionReason,
        violationCount: attempt.violationCount,
      },
      exam: {
        id: exam.id,
        title: exam.title,
        durationMinutes: exam.durationMinutes,
        integrityPolicy: exam.integrityPolicy,
      },
      scorecard: {
        totalMarks: Number(result.totalMarks),
        positiveMarks: Number(result.positiveMarks),
        negativeMarks: Number(result.negativeMarks),
        finalScore: Number(result.finalScore),
        accuracy: Number(result.accuracy),
        attemptPercentage: Number(result.attemptPercentage),
        correctCount: result.correctCount,
        incorrectCount: result.incorrectCount,
        unattemptedCount: result.unattemptedCount,
        timeTakenSeconds: result.timeTakenSeconds,
        breakdown: {
          sections: breakdown.sections ?? [],
          subjects: breakdown.subjects ?? [],
          topics: breakdown.topics ?? [],
          types: breakdown.types ?? [],
          marks: breakdown.marks ?? [],
        },
      },
      violations,
      reviewQuestions: eqRows.map((q) => {
        const resp = respMap.get(q.id);
        const pq = breakdown.perQuestion?.[q.id] ?? {
          outcome: 'UNATTEMPTED',
          marksAwarded: 0,
          positiveContribution: 0,
          negativeContribution: 0,
          normalizedCandidateAnswer: null,
        };
        return {
          questionOrder: q.questionOrder,
          id: q.id,
          section: q.section,
          subjectName: q.subjectName,
          topicName: q.topicName ?? 'General',
          difficulty: q.difficulty,
          type: q.type,
          marks: q.marksOverride ?? q.marks,
          negativeMarks:
            q.negOverride !== null && q.negOverride !== undefined
              ? Number(q.negOverride)
              : Number(q.negativeMarks),
          questionText: q.questionText,
          options: optionsByQ.get(q.id) ?? [],
          images: imagesByQ.get(q.id) ?? [],
          correctAnswer: q.correctAnswer,
          natMin: q.natMin !== null ? Number(q.natMin) : null,
          natMax: q.natMax !== null ? Number(q.natMax) : null,
          explanation: q.explanation,
          formulaOrConcept: q.formulaOrConcept,
          sourceYear: q.sourceYear,
          sourcePage: q.sourcePage,
          sourceFileName: q.sourceFileName,
          sourceDriveUrl: q.sourceDriveUrl,
          candidateAnswer: resp?.selectedAnswer ?? null,
          responseStatus: resp?.status ?? 'NOT_VISITED',
          timeSpentSeconds: resp?.timeSpentSeconds ?? 0,
          outcome: pq.outcome,
          marksAwarded: pq.marksAwarded,
        };
      }),
    });
  } catch (err) {
    handleError(res, err, 'Failed to load results');
  }
});

// ==================== ADMIN ROUTES ====================

app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await ensureDbReady();
    const [filesCount] = await db.select({ c: sql<number>`count(*)::int` }).from(driveFiles);
    const [extractedCount] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(questions)
      .where(sql`${questions.sourceFileDbId} IS NOT NULL`);
    const [approvedCount] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(questions)
      .where(eq(questions.verificationStatus, 'Approved'));
    const [pendingCount] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(questions)
      .where(eq(questions.verificationStatus, 'Pending'));
    const [failedJobs] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(driveFiles)
      .where(eq(driveFiles.processingStatus, 'FAILED'));
    const [attemptsCount] = await db.select({ c: sql<number>`count(*)::int` }).from(examAttempts);

    res.json({
      stats: {
        totalPdfs: filesCount?.c ?? 0,
        totalExtracted: extractedCount?.c ?? 0,
        totalApproved: approvedCount?.c ?? 0,
        pendingReview: pendingCount?.c ?? 0,
        failedJobs: failedJobs?.c ?? 0,
        totalAttempts: attemptsCount?.c ?? 0,
      },
    });
  } catch (err) {
    handleError(res, err, 'Failed to load admin overview');
  }
});

// Verify live Google Drive connection status
app.get('/api/admin/drive/status', requireAuth, requireAdmin, async (req, res) => {
  try {
    const token = getGoogleAccessToken(req);
    if (!token) {
      res.json({
        connected: false,
        error: 'Reconnect Google Drive to upload or browse files directly.',
      });
      return;
    }
    const status = await verifyDriveConnection(token);
    res.json(status);
  } catch (err) {
    handleError(res, err, 'Failed to check Drive connection');
  }
});

// List real PDF files directly from user's Google Drive
app.get('/api/admin/drive/browse', requireAuth, requireAdmin, async (req, res) => {
  try {
    const token = getGoogleAccessToken(req);
    if (!token) {
      res.status(401).json({ error: 'Google Drive access token required. Please sign in again.' });
      return;
    }
    const files = await listDrivePdfFiles(token);
    res.json({ files });
  } catch (err) {
    handleError(res, err, 'Failed to list Google Drive PDFs');
  }
});

// List ingested PDF files tracked in PostgreSQL
app.get('/api/admin/files', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: driveFiles.id,
        fileId: driveFiles.fileId,
        fileName: driveFiles.fileName,
        driveUrl: driveFiles.driveUrl,
        mimeType: driveFiles.mimeType,
        fileSize: driveFiles.fileSize,
        fileHash: driveFiles.fileHash,
        folderId: driveFiles.folderId,
        uploadedAt: driveFiles.uploadedAt,
        processingStatus: driveFiles.processingStatus,
        totalQuestionsDetected: driveFiles.totalQuestionsDetected,
        totalQuestionsImported: driveFiles.totalQuestionsImported,
        pageCount: driveFiles.pageCount,
        isScanned: driveFiles.isScanned,
        sourceYear: driveFiles.sourceYear,
        processingError: driveFiles.processingError,
        hasLocalPreview: sql<boolean>`${driveFiles.localStorageName} IS NOT NULL`,
      })
      .from(driveFiles)
      .orderBy(desc(driveFiles.uploadedAt));

    const jobs = await db
      .select()
      .from(ingestionJobs)
      .orderBy(desc(ingestionJobs.createdAt))
      .limit(100);

    const latestJobByFile = new Map<number, typeof jobs[number]>();
    for (const j of jobs) {
      if (!latestJobByFile.has(j.driveFileDbId)) {
        latestJobByFile.set(j.driveFileDbId, j);
      }
    }

    res.json({
      files: rows.map((f) => ({
        ...f,
        latestJob: latestJobByFile.get(f.id) ?? null,
      })),
    });
  } catch (err) {
    handleError(res, err, 'Failed to load uploaded files');
  }
});

// Upload PDF(s) directly to Google Drive + queue automated Gemini extraction
app.post(
  '/api/admin/files/upload',
  requireAuth,
  requireAdmin,
  uploadLimiter,
  upload.single('file'),
  async (req: AuthRequest, res) => {
    try {
      await ensureDbReady();
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No PDF file provided.' });
        return;
      }

      if (!isPdfMagicHeader(file.buffer)) {
        res.status(400).json({ error: 'Invalid file format: file does not have a valid PDF header.' });
        return;
      }

      const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
      const duplicate = await db
        .select()
        .from(driveFiles)
        .where(eq(driveFiles.fileHash, fileHash))
        .limit(1);

      if (duplicate.length > 0) {
        res.status(409).json({
          error: `Duplicate PDF detected. Already uploaded as "${duplicate[0].fileName}".`,
          status: 'DUPLICATE',
          existingFile: duplicate[0],
        });
        return;
      }

      const safeFileName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._ -]/g, '_');
      const localName = `${crypto.randomUUID()}.pdf`;
      fs.writeFileSync(safeResolvePdfPath(localName), file.buffer);

      const googleToken = getGoogleAccessToken(req);
      let driveFileId = `local-${crypto.randomUUID()}`;
      let driveUrl = '';
      let folderId: string | null = null;
      let initialStatus = 'QUEUED';

      if (googleToken) {
        try {
          const folder = await ensureDriveFolder(
            googleToken,
            process.env['GOOGLE_DRIVE_FOLDER_ID'],
          );
          folderId = folder.id;
          const uploadedMeta = await uploadPdfToDrive(
            googleToken,
            safeFileName,
            file.buffer,
            folder.id,
          );
          driveFileId = uploadedMeta.id;
          driveUrl =
            uploadedMeta.webViewLink ||
            `https://drive.google.com/file/d/${uploadedMeta.id}/view`;
          initialStatus = 'STORED_IN_DRIVE';
        } catch (driveErr) {
          console.error('Google Drive upload failed:', driveErr);
          const message =
            driveErr instanceof Error ? driveErr.message : 'Google Drive upload failed';
          res.status(502).json({
            error: `Could not upload PDF to Google Drive: ${message}`,
          });
          return;
        }
      } else {
        res.status(401).json({
          error: 'Google Drive authorization required. Please sign in with Google Drive permission to upload PDFs.',
        });
        return;
      }

      const sourceYearRaw = parseIntParam(req.body?.sourceYear);

      const [record] = await db
        .insert(driveFiles)
        .values({
          fileId: driveFileId,
          fileName: safeFileName,
          driveUrl,
          mimeType: 'application/pdf',
          fileSize: file.size,
          fileHash,
          folderId,
          localStorageName: localName,
          uploadedByUserId: req.dbUser!.id,
          processingStatus: initialStatus,
          sourceYear: sourceYearRaw && sourceYearRaw >= 1990 && sourceYearRaw <= 2030 ? sourceYearRaw : null,
        })
        .returning();

      // Queue background extraction job
      queuePdfIngestionJob(record.id, googleToken);

      res.status(201).json({ file: record });
    } catch (err) {
      handleError(res, err, 'PDF upload failed');
    }
  },
);

// Import an existing PDF already stored in Google Drive
app.post('/api/admin/files/import-drive', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    await ensureDbReady();
    const token = getGoogleAccessToken(req);
    if (!token) {
      res.status(401).json({ error: 'Google Drive access token required.' });
      return;
    }
    const driveFileId = typeof req.body?.driveFileId === 'string' ? req.body.driveFileId.trim() : '';
    if (!driveFileId || !/^[a-zA-Z0-9_-]+$/.test(driveFileId)) {
      res.status(400).json({ error: 'Invalid Google Drive file ID.' });
      return;
    }

    const existingById = await db
      .select()
      .from(driveFiles)
      .where(eq(driveFiles.fileId, driveFileId))
      .limit(1);

    if (existingById.length > 0) {
      res.status(409).json({
        error: `This Drive file is already imported as "${existingById[0].fileName}".`,
        status: 'DUPLICATE',
        existingFile: existingById[0],
      });
      return;
    }

    const { buffer, metadata } = await downloadDrivePdf(token, driveFileId);
    if (!isPdfMagicHeader(buffer)) {
      res.status(400).json({ error: 'Selected Drive file is not a valid PDF.' });
      return;
    }

    const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
    const dupHash = await db
      .select()
      .from(driveFiles)
      .where(eq(driveFiles.fileHash, fileHash))
      .limit(1);
    if (dupHash.length > 0) {
      res.status(409).json({
        error: `Identical PDF content already exists as "${dupHash[0].fileName}".`,
        status: 'DUPLICATE',
        existingFile: dupHash[0],
      });
      return;
    }

    const localName = `${crypto.randomUUID()}.pdf`;
    fs.writeFileSync(safeResolvePdfPath(localName), buffer);

    const [record] = await db
      .insert(driveFiles)
      .values({
        fileId: metadata.id,
        fileName: metadata.name,
        driveUrl:
          metadata.webViewLink || `https://drive.google.com/file/d/${metadata.id}/view`,
        mimeType: 'application/pdf',
        fileSize: buffer.length,
        fileHash,
        folderId: metadata.parents?.[0] ?? null,
        localStorageName: localName,
        uploadedByUserId: req.dbUser!.id,
        processingStatus: 'STORED_IN_DRIVE',
      })
      .returning();

    queuePdfIngestionJob(record.id, token);
    res.status(201).json({ file: record });
  } catch (err) {
    handleError(res, err, 'Failed to import PDF from Google Drive');
  }
});

// Retry extraction job for a file
app.post('/api/admin/files/:id/retry', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseIntParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid file ID' });
      return;
    }
    const [fileRow] = await db.select().from(driveFiles).where(eq(driveFiles.id, id)).limit(1);
    if (!fileRow) {
      res.status(404).json({ error: 'File not found' });
      return;
    }
    await db
      .update(driveFiles)
      .set({ processingStatus: 'QUEUED', processingError: null })
      .where(eq(driveFiles.id, id));

    queuePdfIngestionJob(id, getGoogleAccessToken(req));
    res.json({ queued: true });
  } catch (err) {
    handleError(res, err, 'Failed to retry extraction');
  }
});

// Authenticated PDF preview streaming for Admin Review Workspace
app.get('/api/admin/files/:id/pdf', requireAuth, requireAdmin, async (req, res) => {
  try {
    const id = parseIntParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid file ID' });
      return;
    }
    const [fileRow] = await db.select().from(driveFiles).where(eq(driveFiles.id, id)).limit(1);
    if (!fileRow) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    if (fileRow.localStorageName) {
      const resolved = safeResolvePdfPath(fileRow.localStorageName);
      if (fs.existsSync(resolved)) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${fileRow.fileName.replace(/"/g, '')}"`);
        fs.createReadStream(resolved).pipe(res);
        return;
      }
    }

    const token = getGoogleAccessToken(req);
    if (token && !fileRow.fileId.startsWith('local-')) {
      const { buffer } = await downloadDrivePdf(token, fileRow.fileId);
      res.setHeader('Content-Type', 'application/pdf');
      res.send(buffer);
      return;
    }

    res.status(404).json({ error: 'PDF preview unavailable. Reconnect Google Drive.' });
  } catch (err) {
    handleError(res, err, 'Failed to stream PDF preview');
  }
});

// Questions awaiting review (filterable by file)
app.get('/api/admin/review-questions', requireAuth, requireAdmin, async (req, res) => {
  try {
    const fileId = parseIntParam(req.query.fileId);
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'Pending';

    const conditions = [];
    if (fileId) conditions.push(eq(questions.sourceFileDbId, fileId));
    if (statusFilter !== 'ALL' && ['Pending', 'Approved', 'Rejected'].includes(statusFilter)) {
      conditions.push(eq(questions.verificationStatus, statusFilter));
    }

    const rows = await db
      .select({
        id: questions.id,
        questionText: questions.questionText,
        section: questions.section,
        subjectId: questions.subjectId,
        subjectName: subjects.name,
        topicId: questions.topicId,
        topicName: topics.name,
        type: questions.type,
        marks: questions.marks,
        negativeMarks: questions.negativeMarks,
        correctAnswer: questions.correctAnswer,
        natMin: questions.natMin,
        natMax: questions.natMax,
        explanation: questions.explanation,
        formulaOrConcept: questions.formulaOrConcept,
        difficulty: questions.difficulty,
        sourceFileDbId: questions.sourceFileDbId,
        sourceFileName: driveFiles.fileName,
        sourceDriveUrl: driveFiles.driveUrl,
        sourcePage: questions.sourcePage,
        sourceYear: questions.sourceYear,
        questionNumber: questions.questionNumber,
        confidenceScore: questions.confidenceScore,
        needsReviewFlag: questions.needsReviewFlag,
        verificationStatus: questions.verificationStatus,
      })
      .from(questions)
      .innerJoin(subjects, eq(questions.subjectId, subjects.id))
      .leftJoin(topics, eq(questions.topicId, topics.id))
      .leftJoin(driveFiles, eq(questions.sourceFileDbId, driveFiles.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(asc(questions.sourcePage), asc(questions.id));

    const { optionsByQ, imagesByQ } = await loadQuestionsWithAssets(rows.map((r) => r.id));

    res.json({
      questions: rows.map((r) => ({
        ...r,
        negativeMarks: Number(r.negativeMarks),
        natMin: r.natMin !== null ? Number(r.natMin) : null,
        natMax: r.natMax !== null ? Number(r.natMax) : null,
        confidenceScore: r.confidenceScore !== null ? Number(r.confidenceScore) : null,
        options: optionsByQ.get(r.id) ?? [],
        images: imagesByQ.get(r.id) ?? [],
      })),
    });
  } catch (err) {
    handleError(res, err, 'Failed to load review queue');
  }
});

// Edit / Verify / Approve / Reject an extracted question
const UpdateQuestionSchema = z.object({
  questionText: z.string().min(3).optional(),
  section: z.enum(['General Aptitude', 'Core CS/IT']).optional(),
  subjectId: z.number().int().positive().optional(),
  topicName: z.string().max(80).optional(),
  type: z.enum(['MCQ', 'MSQ', 'NAT']).optional(),
  marks: z.number().int().min(1).max(2).optional(),
  negativeMarks: z.number().min(0).max(2).optional(),
  correctAnswer: z.string().max(80).optional(),
  natMin: z.number().nullable().optional(),
  natMax: z.number().nullable().optional(),
  explanation: z.string().optional(),
  formulaOrConcept: z.string().optional(),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
  sourceYear: z.number().int().nullable().optional(),
  sourcePage: z.number().int().min(1).nullable().optional(),
  verificationStatus: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
  options: z
    .array(z.object({ label: z.enum(['A', 'B', 'C', 'D']), text: z.string() }))
    .optional(),
});

app.put('/api/admin/questions/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = parseIntParam(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid question ID' });
      return;
    }

    const parsed = UpdateQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question update data' });
      return;
    }

    const [existing] = await db.select().from(questions).where(eq(questions.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Question not found' });
      return;
    }

    const data = parsed.data;
    const nextType = (data.type ?? existing.type) as QuestionType;
    const nextMarks = data.marks ?? existing.marks;
    const nextNeg =
      data.negativeMarks !== undefined
        ? data.negativeMarks
        : defaultNegativeMarks(nextType, nextMarks);

    let nextTopicId = existing.topicId;
    const nextSubjectId = data.subjectId ?? existing.subjectId;
    if (data.topicName && data.topicName.trim()) {
      const cleanTopic = data.topicName.trim();
      await db
        .insert(topics)
        .values({ subjectId: nextSubjectId, name: cleanTopic })
        .onConflictDoNothing();
      const [topicRow] = await db
        .select()
        .from(topics)
        .where(and(eq(topics.subjectId, nextSubjectId), eq(topics.name, cleanTopic)))
        .limit(1);
      nextTopicId = topicRow?.id ?? nextTopicId;
    }

    const nextStatus = data.verificationStatus ?? existing.verificationStatus;
    const nextAnswer = (data.correctAnswer ?? existing.correctAnswer).trim().toUpperCase() || 'UNKNOWN';
    if (nextStatus === 'Approved' && nextAnswer === 'UNKNOWN') {
      res.status(400).json({
        error: 'Cannot approve a question whose answer key is UNKNOWN. Please set a verified answer first.',
      });
      return;
    }

    const [updated] = await db
      .update(questions)
      .set({
        questionText: data.questionText ?? existing.questionText,
        section: data.section ?? existing.section,
        subjectId: nextSubjectId,
        topicId: nextTopicId,
        type: nextType,
        marks: nextMarks,
        negativeMarks: String(Number(nextNeg.toFixed(4))),
        correctAnswer: nextAnswer,
        natMin:
          nextType === 'NAT'
            ? data.natMin !== undefined
              ? data.natMin === null
                ? null
                : String(data.natMin)
              : existing.natMin
            : null,
        natMax:
          nextType === 'NAT'
            ? data.natMax !== undefined
              ? data.natMax === null
                ? null
                : String(data.natMax)
              : existing.natMax
            : null,
        explanation: data.explanation ?? existing.explanation,
        formulaOrConcept: data.formulaOrConcept ?? existing.formulaOrConcept,
        difficulty: data.difficulty ?? existing.difficulty,
        sourceYear: data.sourceYear !== undefined ? data.sourceYear : existing.sourceYear,
        sourcePage: data.sourcePage !== undefined ? data.sourcePage : existing.sourcePage,
        verificationStatus: nextStatus,
        needsReviewFlag: nextStatus === 'Approved' ? false : existing.needsReviewFlag,
        verifiedByUserId: nextStatus === 'Approved' ? req.dbUser!.id : existing.verifiedByUserId,
        verifiedAt: nextStatus === 'Approved' ? new Date() : existing.verifiedAt,
        updatedAt: new Date(),
      })
      .where(eq(questions.id, id))
      .returning();

    if (nextType === 'NAT') {
      await db.delete(questionOptions).where(eq(questionOptions.questionId, id));
    } else if (data.options) {
      await db.delete(questionOptions).where(eq(questionOptions.questionId, id));
      for (let i = 0; i < data.options.length; i++) {
        await db.insert(questionOptions).values({
          questionId: id,
          label: data.options[i].label,
          optionText: data.options[i].text,
          sortOrder: i,
        });
      }
    }

    // Update source file imported count
    if (existing.sourceFileDbId) {
      const [cnt] = await db
        .select({ c: sql<number>`count(*)::int` })
        .from(questions)
        .where(
          and(
            eq(questions.sourceFileDbId, existing.sourceFileDbId),
            eq(questions.verificationStatus, 'Approved'),
          ),
        );
      const [pending] = await db
        .select({ c: sql<number>`count(*)::int` })
        .from(questions)
        .where(
          and(
            eq(questions.sourceFileDbId, existing.sourceFileDbId),
            eq(questions.verificationStatus, 'Pending'),
          ),
        );
      await db
        .update(driveFiles)
        .set({
          totalQuestionsImported: cnt?.c ?? 0,
          processingStatus:
            (pending?.c ?? 0) === 0 && (cnt?.c ?? 0) > 0 ? 'IMPORTED' : 'REVIEW_REQUIRED',
        })
        .where(eq(driveFiles.id, existing.sourceFileDbId));
    }

    res.json({ question: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update question');
  }
});

// Bulk approve all valid questions for a PDF (skips UNKNOWN answers)
app.post('/api/admin/files/:id/approve-all', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const fileId = parseIntParam(req.params.id);
    if (!fileId) {
      res.status(400).json({ error: 'Invalid file ID' });
      return;
    }

    const pendingRows = await db
      .select()
      .from(questions)
      .where(
        and(eq(questions.sourceFileDbId, fileId), eq(questions.verificationStatus, 'Pending')),
      );

    let approved = 0;
    let skipped = 0;
    for (const q of pendingRows) {
      if (!q.correctAnswer || q.correctAnswer.toUpperCase() === 'UNKNOWN') {
        skipped += 1;
        continue;
      }
      await db
        .update(questions)
        .set({
          verificationStatus: 'Approved',
          needsReviewFlag: false,
          verifiedByUserId: req.dbUser!.id,
          verifiedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(questions.id, q.id));
      approved += 1;
    }

    const [cnt] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(questions)
      .where(and(eq(questions.sourceFileDbId, fileId), eq(questions.verificationStatus, 'Approved')));

    await db
      .update(driveFiles)
      .set({
        totalQuestionsImported: cnt?.c ?? 0,
        processingStatus: skipped === 0 && approved > 0 ? 'IMPORTED' : 'REVIEW_REQUIRED',
      })
      .where(eq(driveFiles.id, fileId));

    res.json({ approved, skipped });
  } catch (err) {
    handleError(res, err, 'Failed to bulk approve questions');
  }
});

// Admin: Create custom or full-length examination from approved questions
const CreateExamSchema = z.object({
  title: z.string().min(3).max(140),
  description: z.string().max(400).optional().default(''),
  examType: z.enum(['FULL_GATE', 'CUSTOM_MOCK']).default('CUSTOM_MOCK'),
  year: z.number().int().nullable().optional(),
  durationMinutes: z.number().int().min(10).max(240).default(180),
  integrityPolicy: z.enum(['STRICT', 'STANDARD', 'OFF']).default('STANDARD'),
  questionIds: z.array(z.number().int().positive()).min(1).max(100),
});

app.post('/api/admin/exams', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const parsed = CreateExamSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid examination configuration' });
      return;
    }
    const cfg = parsed.data;
    const validQs = await db
      .select()
      .from(questions)
      .where(
        and(
          inArray(questions.id, cfg.questionIds),
          eq(questions.verificationStatus, 'Approved'),
        ),
      );

    if (validQs.length === 0) {
      res.status(400).json({ error: 'Select at least one approved question.' });
      return;
    }

    const totalMarks = validQs.reduce((s, q) => s + q.marks, 0);
    const [exam] = await db
      .insert(examinations)
      .values({
        title: cfg.title.trim(),
        description: cfg.description.trim(),
        examType: cfg.examType,
        year: cfg.year ?? null,
        durationMinutes: cfg.durationMinutes,
        totalMarks: String(totalMarks),
        integrityPolicy: cfg.integrityPolicy,
        showSolutionsDuringExam: false,
        isPublished: true,
        isSystemPreset: false,
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    const ordered = [
      ...validQs.filter((q) => q.section === 'General Aptitude'),
      ...validQs.filter((q) => q.section !== 'General Aptitude'),
    ];
    for (let i = 0; i < ordered.length; i++) {
      await db.insert(examinationQuestions).values({
        examinationId: exam.id,
        questionId: ordered[i].id,
        section: ordered[i].section,
        questionOrder: i + 1,
      });
    }

    res.status(201).json({ exam });
  } catch (err) {
    handleError(res, err, 'Failed to create examination');
  }
});

// Admin: User Management
app.get('/api/admin/users', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        photoUrl: users.photoUrl,
        role: users.role,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));

    res.json({ users: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load users');
  }
});

app.put('/api/admin/users/:id/role', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const targetId = parseIntParam(req.params.id);
    const role = req.body?.role === 'admin' ? 'admin' : 'student';
    if (!targetId) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }
    const [updated] = await db
      .update(users)
      .set({ role, updatedAt: new Date() })
      .where(eq(users.id, targetId))
      .returning({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        role: users.role,
      });
    if (!updated) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update user role');
  }
});

// ==================== VITE / STATIC SERVING ====================

async function start() {
  const isProd = process.env['NODE_ENV'] === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env['PORT'] || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GATE CS CBT server listening on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Server boot error:', err);
  process.exit(1);
});
