import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  attemptResponses,
  examAttempts,
  examResults,
  examinationQuestions,
  examinations,
  questionImages,
  questionOptions,
  questions,
  subjects,
  topics,
} from '../db/schema.ts';
import { evaluateExamAttempt, type QuestionType } from './evaluation.ts';

export async function finalizeAttemptTransaction(
  attemptId: number,
  reason: string,
  now: Date = new Date(),
) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(examAttempts)
      .where(eq(examAttempts.id, attemptId))
      .limit(1);

    if (!existing) {
      throw new Error('Attempt not found.');
    }

    if (existing.status === 'SUBMITTED') {
      const [existingResult] = await tx
        .select()
        .from(examResults)
        .where(eq(examResults.attemptId, attemptId))
        .limit(1);
      return { attempt: existing, result: existingResult, alreadySubmitted: true };
    }

    // Atomic transition from IN_PROGRESS -> SUBMITTED prevents duplicate evaluation
    const [locked] = await tx
      .update(examAttempts)
      .set({
        status: 'SUBMITTED',
        submittedAt: now,
        submissionReason: reason,
      })
      .where(and(eq(examAttempts.id, attemptId), eq(examAttempts.status, 'IN_PROGRESS')))
      .returning();

    if (!locked) {
      const [refetched] = await tx
        .select()
        .from(examAttempts)
        .where(eq(examAttempts.id, attemptId))
        .limit(1);
      const [existingResult] = await tx
        .select()
        .from(examResults)
        .where(eq(examResults.attemptId, attemptId))
        .limit(1);
      return { attempt: refetched, result: existingResult, alreadySubmitted: true };
    }

    const eqRows = await tx
      .select({
        questionId: examinationQuestions.questionId,
        section: examinationQuestions.section,
        marksOverride: examinationQuestions.marksOverride,
        negOverride: examinationQuestions.negativeMarksOverride,
        type: questions.type,
        marks: questions.marks,
        negativeMarks: questions.negativeMarks,
        correctAnswer: questions.correctAnswer,
        natMin: questions.natMin,
        natMax: questions.natMax,
        difficulty: questions.difficulty,
        subjectName: subjects.name,
        topicName: topics.name,
      })
      .from(examinationQuestions)
      .innerJoin(questions, eq(examinationQuestions.questionId, questions.id))
      .innerJoin(subjects, eq(questions.subjectId, subjects.id))
      .leftJoin(topics, eq(questions.topicId, topics.id))
      .where(eq(examinationQuestions.examinationId, locked.examinationId))
      .orderBy(asc(examinationQuestions.questionOrder));

    const respRows = await tx
      .select()
      .from(attemptResponses)
      .where(eq(attemptResponses.attemptId, attemptId));

    const respMap = new Map(respRows.map((r) => [r.questionId, r]));

    const evaluable = eqRows.map((row) => {
      const resp = respMap.get(row.questionId);
      const effectiveMarks = row.marksOverride ?? row.marks;
      const effectiveNeg =
        row.negOverride !== null && row.negOverride !== undefined
          ? Number(row.negOverride)
          : Number(row.negativeMarks);

      return {
        question: {
          id: row.questionId,
          type: row.type as QuestionType,
          marks: effectiveMarks,
          negativeMarks: effectiveNeg,
          correctAnswer: row.correctAnswer,
          natMin: row.natMin !== null ? Number(row.natMin) : null,
          natMax: row.natMax !== null ? Number(row.natMax) : null,
          section: row.section,
          subjectName: row.subjectName,
          topicName: row.topicName ?? 'General',
          difficulty: row.difficulty,
        },
        selectedAnswer: resp?.selectedAnswer ?? null,
        timeSpentSeconds: resp?.timeSpentSeconds ?? 0,
      };
    });

    const evalOut = evaluateExamAttempt(evaluable);
    const maxAllowedSeconds = Math.max(
      1,
      Math.floor((locked.deadlineAt.getTime() - locked.startedAt.getTime()) / 1000),
    );
    const rawElapsed = Math.max(
      1,
      Math.floor((now.getTime() - locked.startedAt.getTime()) / 1000),
    );
    const timeTakenSeconds = Math.min(rawElapsed, maxAllowedSeconds);

    const [insertedResult] = await tx
      .insert(examResults)
      .values({
        attemptId: locked.id,
        userId: locked.userId,
        totalMarks: String(evalOut.totalMarks.toFixed(2)),
        positiveMarks: String(evalOut.positiveMarks.toFixed(2)),
        negativeMarks: String(evalOut.negativeMarks.toFixed(2)),
        finalScore: String(evalOut.finalScore.toFixed(2)),
        accuracy: String(evalOut.accuracy.toFixed(2)),
        attemptPercentage: String(evalOut.attemptPercentage.toFixed(2)),
        correctCount: evalOut.correctCount,
        incorrectCount: evalOut.incorrectCount,
        unattemptedCount: evalOut.unattemptedCount,
        timeTakenSeconds,
        breakdownJson: evalOut.breakdown,
        evaluatedAt: now,
      })
      .onConflictDoNothing({ target: examResults.attemptId })
      .returning();

    const finalResult =
      insertedResult ??
      (
        await tx
          .select()
          .from(examResults)
          .where(eq(examResults.attemptId, attemptId))
          .limit(1)
      )[0];

    return { attempt: locked, result: finalResult, alreadySubmitted: false };
  });
}

export async function loadQuestionsWithAssets(questionIds: number[]) {
  if (questionIds.length === 0) {
    return {
      optionsByQ: new Map<number, Array<{ label: string; text: string }>>(),
      imagesByQ: new Map<
        number,
        Array<{ id: number; imageUrl: string; caption: string; pageNumber: number | null }>
      >(),
    };
  }

  const optRows = await db
    .select()
    .from(questionOptions)
    .where(inArray(questionOptions.questionId, questionIds))
    .orderBy(asc(questionOptions.sortOrder));

  const imgRows = await db
    .select()
    .from(questionImages)
    .where(inArray(questionImages.questionId, questionIds));

  const optionsByQ = new Map<number, Array<{ label: string; text: string }>>();
  for (const opt of optRows) {
    const arr = optionsByQ.get(opt.questionId) ?? [];
    arr.push({ label: opt.label, text: opt.optionText });
    optionsByQ.set(opt.questionId, arr);
  }

  const imagesByQ = new Map<
    number,
    Array<{ id: number; imageUrl: string; caption: string; pageNumber: number | null }>
  >();
  for (const img of imgRows) {
    const arr = imagesByQ.get(img.questionId) ?? [];
    arr.push({
      id: img.id,
      imageUrl: img.imageUrl,
      caption: img.caption,
      pageNumber: img.pageNumber,
    });
    imagesByQ.set(img.questionId, arr);
  }

  return { optionsByQ, imagesByQ };
}

export async function getExamSummary(examinationId: number) {
  const [exam] = await db
    .select()
    .from(examinations)
    .where(eq(examinations.id, examinationId))
    .limit(1);
  if (!exam) return null;

  const eqRows = await db
    .select({
      section: examinationQuestions.section,
      marksOverride: examinationQuestions.marksOverride,
      marks: questions.marks,
      type: questions.type,
    })
    .from(examinationQuestions)
    .innerJoin(questions, eq(examinationQuestions.questionId, questions.id))
    .where(eq(examinationQuestions.examinationId, examinationId));

  const gaCount = eqRows.filter((r) => r.section === 'General Aptitude').length;
  const coreCount = eqRows.filter((r) => r.section !== 'General Aptitude').length;
  const gaMarks = eqRows
    .filter((r) => r.section === 'General Aptitude')
    .reduce((sum, r) => sum + (r.marksOverride ?? r.marks), 0);
  const coreMarks = eqRows
    .filter((r) => r.section !== 'General Aptitude')
    .reduce((sum, r) => sum + (r.marksOverride ?? r.marks), 0);

  return {
    ...exam,
    questionCount: eqRows.length,
    gaCount,
    coreCount,
    gaMarks,
    coreMarks,
    mcqCount: eqRows.filter((r) => r.type === 'MCQ').length,
    msqCount: eqRows.filter((r) => r.type === 'MSQ').length,
    natCount: eqRows.filter((r) => r.type === 'NAT').length,
  };
}
