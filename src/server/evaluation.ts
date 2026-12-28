export type QuestionType = 'MCQ' | 'MSQ' | 'NAT';

export interface EvaluableQuestion {
  id: number;
  type: QuestionType;
  marks: number;
  negativeMarks: number;
  correctAnswer: string;
  natMin: number | null;
  natMax: number | null;
  section: string;
  subjectName: string;
  topicName: string;
  difficulty: string;
}

export interface QuestionEvalResult {
  questionId: number;
  outcome: 'CORRECT' | 'INCORRECT' | 'UNATTEMPTED' | 'UNKNOWN_KEY';
  marksAwarded: number;
  positiveContribution: number;
  negativeContribution: number;
  normalizedCandidateAnswer: string | null;
}

/**
 * Computes exact GATE negative marking in rational form so 3 x (-1/3) = -1.00 cleanly.
 * Uses integer micro-units (1_000_000) internally before rounding final display values to 2 decimals.
 */
export function defaultNegativeMarks(type: QuestionType, marks: number): number {
  if (type !== 'MCQ') return 0;
  return marks === 2 ? 2 / 3 : 1 / 3;
}

function toMicro(value: number): number {
  return Math.round(value * 1_000_000);
}

function fromMicro(micro: number): number {
  return Math.round((micro / 1_000_000) * 100) / 100;
}

function exactMcqNegativeMicro(marks: number, overrideNeg: number | null | undefined): number {
  if (overrideNeg !== null && overrideNeg !== undefined && overrideNeg >= 0) {
    // Detect standard GATE 1/3 or 2/3 approximations so summing 3 wrong answers equals -1 exactly
    if (marks === 1 && Math.abs(overrideNeg - 1 / 3) < 0.005) {
      return Math.round(1_000_000 / 3);
    }
    if (marks === 2 && Math.abs(overrideNeg - 2 / 3) < 0.005) {
      return Math.round(2_000_000 / 3);
    }
    return toMicro(overrideNeg);
  }
  return marks === 2 ? Math.round(2_000_000 / 3) : Math.round(1_000_000 / 3);
}

export function normalizeChoiceSet(raw: string | null | undefined): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .toUpperCase()
        .split(/[,\s;]+/)
        .map((s) => s.trim())
        .filter((s) => ['A', 'B', 'C', 'D'].includes(s)),
    ),
  ).sort();
}

export function evaluateSingleResponse(
  question: EvaluableQuestion,
  selectedAnswer: string | null | undefined,
): QuestionEvalResult & { microAwarded: number; microPositive: number; microNegative: number } {
  const raw = (selectedAnswer ?? '').trim();

  if (!raw) {
    return {
      questionId: question.id,
      outcome: 'UNATTEMPTED',
      marksAwarded: 0,
      positiveContribution: 0,
      negativeContribution: 0,
      normalizedCandidateAnswer: null,
      microAwarded: 0,
      microPositive: 0,
      microNegative: 0,
    };
  }

  const keyRaw = (question.correctAnswer ?? '').trim().toUpperCase();
  if (!keyRaw || keyRaw === 'UNKNOWN') {
    return {
      questionId: question.id,
      outcome: 'UNKNOWN_KEY',
      marksAwarded: 0,
      positiveContribution: 0,
      negativeContribution: 0,
      normalizedCandidateAnswer: raw,
      microAwarded: 0,
      microPositive: 0,
      microNegative: 0,
    };
  }

  const fullMicro = toMicro(question.marks);

  if (question.type === 'MCQ') {
    const candidate = normalizeChoiceSet(raw)[0] ?? '';
    const expected = normalizeChoiceSet(keyRaw)[0] ?? '';
    if (!candidate) {
      return {
        questionId: question.id,
        outcome: 'UNATTEMPTED',
        marksAwarded: 0,
        positiveContribution: 0,
        negativeContribution: 0,
        normalizedCandidateAnswer: null,
        microAwarded: 0,
        microPositive: 0,
        microNegative: 0,
      };
    }

    if (candidate === expected) {
      return {
        questionId: question.id,
        outcome: 'CORRECT',
        marksAwarded: fromMicro(fullMicro),
        positiveContribution: fromMicro(fullMicro),
        negativeContribution: 0,
        normalizedCandidateAnswer: candidate,
        microAwarded: fullMicro,
        microPositive: fullMicro,
        microNegative: 0,
      };
    }

    const negMicro = exactMcqNegativeMicro(question.marks, question.negativeMarks);
    return {
      questionId: question.id,
      outcome: 'INCORRECT',
      marksAwarded: fromMicro(-negMicro),
      positiveContribution: 0,
      negativeContribution: fromMicro(negMicro),
      normalizedCandidateAnswer: candidate,
      microAwarded: -negMicro,
      microPositive: 0,
      microNegative: negMicro,
    };
  }

  if (question.type === 'MSQ') {
    const candidateSet = normalizeChoiceSet(raw);
    const expectedSet = normalizeChoiceSet(keyRaw);
    if (candidateSet.length === 0) {
      return {
        questionId: question.id,
        outcome: 'UNATTEMPTED',
        marksAwarded: 0,
        positiveContribution: 0,
        negativeContribution: 0,
        normalizedCandidateAnswer: null,
        microAwarded: 0,
        microPositive: 0,
        microNegative: 0,
      };
    }

    const isExactMatch =
      candidateSet.length === expectedSet.length &&
      candidateSet.every((val, idx) => val === expectedSet[idx]);

    return {
      questionId: question.id,
      outcome: isExactMatch ? 'CORRECT' : 'INCORRECT',
      marksAwarded: isExactMatch ? fromMicro(fullMicro) : 0,
      positiveContribution: isExactMatch ? fromMicro(fullMicro) : 0,
      negativeContribution: 0,
      normalizedCandidateAnswer: candidateSet.join(','),
      microAwarded: isExactMatch ? fullMicro : 0,
      microPositive: isExactMatch ? fullMicro : 0,
      microNegative: 0,
    };
  }

  // NAT evaluation with accepted numerical tolerance range
  const parsedVal = Number(raw);
  if (!Number.isFinite(parsedVal)) {
    return {
      questionId: question.id,
      outcome: 'INCORRECT',
      marksAwarded: 0,
      positiveContribution: 0,
      negativeContribution: 0,
      normalizedCandidateAnswer: raw,
      microAwarded: 0,
      microPositive: 0,
      microNegative: 0,
    };
  }

  const exactNum = Number(keyRaw);
  const minBound =
    question.natMin !== null && Number.isFinite(question.natMin)
      ? question.natMin
      : Number.isFinite(exactNum)
        ? exactNum
        : null;
  const maxBound =
    question.natMax !== null && Number.isFinite(question.natMax)
      ? question.natMax
      : Number.isFinite(exactNum)
        ? exactNum
        : null;

  const eps = 1e-9;
  const isCorrect =
    minBound !== null &&
    maxBound !== null &&
    parsedVal >= minBound - eps &&
    parsedVal <= maxBound + eps;

  return {
    questionId: question.id,
    outcome: isCorrect ? 'CORRECT' : 'INCORRECT',
    marksAwarded: isCorrect ? fromMicro(fullMicro) : 0,
    positiveContribution: isCorrect ? fromMicro(fullMicro) : 0,
    negativeContribution: 0,
    normalizedCandidateAnswer: raw,
    microAwarded: isCorrect ? fullMicro : 0,
    microPositive: isCorrect ? fullMicro : 0,
    microNegative: 0,
  };
}

export interface AggregateBreakdownBucket {
  label: string;
  totalQuestions: number;
  maxMarks: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  positiveMarks: number;
  negativeMarks: number;
  netMarks: number;
  accuracy: number;
  timeSpentSeconds: number;
}

interface InternalBucket {
  label: string;
  totalQuestions: number;
  maxMarksMicro: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  positiveMicro: number;
  negativeMicro: number;
  netMicro: number;
  timeSpentSeconds: number;
}

function addToBucket(
  map: Map<string, InternalBucket>,
  key: string,
  q: EvaluableQuestion,
  ev: ReturnType<typeof evaluateSingleResponse>,
  timeSpent: number,
) {
  let b = map.get(key);
  if (!b) {
    b = {
      label: key,
      totalQuestions: 0,
      maxMarksMicro: 0,
      correct: 0,
      incorrect: 0,
      unattempted: 0,
      positiveMicro: 0,
      negativeMicro: 0,
      netMicro: 0,
      timeSpentSeconds: 0,
    };
    map.set(key, b);
  }
  b.totalQuestions += 1;
  b.maxMarksMicro += toMicro(q.marks);
  b.timeSpentSeconds += Math.max(0, Math.round(timeSpent));
  if (ev.outcome === 'CORRECT') b.correct += 1;
  else if (ev.outcome === 'INCORRECT') b.incorrect += 1;
  else b.unattempted += 1;
  b.positiveMicro += ev.microPositive;
  b.negativeMicro += ev.microNegative;
  b.netMicro += ev.microAwarded;
}

function finalizeBuckets(map: Map<string, InternalBucket>): AggregateBreakdownBucket[] {
  return Array.from(map.values()).map((b) => {
    const attempted = b.correct + b.incorrect;
    return {
      label: b.label,
      totalQuestions: b.totalQuestions,
      maxMarks: fromMicro(b.maxMarksMicro),
      correct: b.correct,
      incorrect: b.incorrect,
      unattempted: b.unattempted,
      positiveMarks: fromMicro(b.positiveMicro),
      negativeMarks: fromMicro(b.negativeMicro),
      netMarks: fromMicro(b.netMicro),
      accuracy: attempted > 0 ? Math.round((b.correct / attempted) * 10000) / 100 : 0,
      timeSpentSeconds: b.timeSpentSeconds,
    };
  });
}

export function evaluateExamAttempt(
  items: Array<{
    question: EvaluableQuestion;
    selectedAnswer: string | null | undefined;
    timeSpentSeconds: number;
  }>,
) {
  let totalMicro = 0;
  let positiveMicro = 0;
  let negativeMicro = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unattemptedCount = 0;

  const bySection = new Map<string, InternalBucket>();
  const bySubject = new Map<string, InternalBucket>();
  const byTopic = new Map<string, InternalBucket>();
  const byType = new Map<string, InternalBucket>();
  const byMarks = new Map<string, InternalBucket>();

  const perQuestion: Record<number, QuestionEvalResult> = {};

  for (const item of items) {
    const ev = evaluateSingleResponse(item.question, item.selectedAnswer);
    totalMicro += toMicro(item.question.marks);
    positiveMicro += ev.microPositive;
    negativeMicro += ev.microNegative;

    if (ev.outcome === 'CORRECT') correctCount += 1;
    else if (ev.outcome === 'INCORRECT') incorrectCount += 1;
    else unattemptedCount += 1;

    addToBucket(bySection, item.question.section, item.question, ev, item.timeSpentSeconds);
    addToBucket(bySubject, item.question.subjectName, item.question, ev, item.timeSpentSeconds);
    addToBucket(
      byTopic,
      `${item.question.subjectName}::${item.question.topicName}`,
      item.question,
      ev,
      item.timeSpentSeconds,
    );
    addToBucket(byType, item.question.type, item.question, ev, item.timeSpentSeconds);
    addToBucket(
      byMarks,
      `${item.question.marks}-Mark`,
      item.question,
      ev,
      item.timeSpentSeconds,
    );

    perQuestion[item.question.id] = {
      questionId: ev.questionId,
      outcome: ev.outcome,
      marksAwarded: ev.marksAwarded,
      positiveContribution: ev.positiveContribution,
      negativeContribution: ev.negativeContribution,
      normalizedCandidateAnswer: ev.normalizedCandidateAnswer,
    };
  }

  const finalMicro = positiveMicro - negativeMicro;
  const totalQuestions = items.length;
  const attempted = correctCount + incorrectCount;
  const accuracy = attempted > 0 ? Math.round((correctCount / attempted) * 10000) / 100 : 0;
  const attemptPercentage =
    totalQuestions > 0 ? Math.round((attempted / totalQuestions) * 10000) / 100 : 0;

  return {
    totalMarks: fromMicro(totalMicro),
    positiveMarks: fromMicro(positiveMicro),
    negativeMarks: fromMicro(negativeMicro),
    finalScore: fromMicro(finalMicro),
    accuracy,
    attemptPercentage,
    correctCount,
    incorrectCount,
    unattemptedCount,
    breakdown: {
      sections: finalizeBuckets(bySection),
      subjects: finalizeBuckets(bySubject),
      topics: finalizeBuckets(byTopic).map((t) => {
        const [subject, topic] = t.label.split('::');
        return { ...t, subject, topic: topic || 'General' };
      }),
      types: finalizeBuckets(byType),
      marks: finalizeBuckets(byMarks),
      perQuestion,
    },
  };
}
