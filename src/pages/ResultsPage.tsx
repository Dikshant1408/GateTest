import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  MinusCircle,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatDurationHMS,
  formatSubmissionReason,
  type BreakdownBucket,
  type QuestionImage,
  type QuestionOption,
} from '../lib/types.ts';
import { MathText } from '../components/MathText.tsx';

interface ReviewItem {
  questionOrder: number;
  id: number;
  section: string;
  subjectName: string;
  topicName: string;
  difficulty: string;
  type: 'MCQ' | 'MSQ' | 'NAT';
  marks: number;
  negativeMarks: number;
  questionText: string;
  options: QuestionOption[];
  images: QuestionImage[];
  correctAnswer: string;
  natMin: number | null;
  natMax: number | null;
  explanation: string;
  formulaOrConcept: string;
  sourceYear: number | null;
  sourcePage: number | null;
  sourceFileName: string | null;
  sourceDriveUrl: string | null;
  candidateAnswer: string | null;
  responseStatus: string;
  timeSpentSeconds: number;
  outcome: 'CORRECT' | 'INCORRECT' | 'UNATTEMPTED' | 'UNKNOWN_KEY';
  marksAwarded: number;
}

interface ResultsPayload {
  attempt: {
    id: number;
    mode: string;
    startedAt: string;
    submittedAt: string;
    submissionReason: string | null;
    violationCount: number;
  };
  exam: {
    id: number;
    title: string;
    durationMinutes: number;
    integrityPolicy: string;
  };
  scorecard: {
    totalMarks: number;
    positiveMarks: number;
    negativeMarks: number;
    finalScore: number;
    accuracy: number;
    attemptPercentage: number;
    correctCount: number;
    incorrectCount: number;
    unattemptedCount: number;
    timeTakenSeconds: number;
    breakdown: {
      sections: BreakdownBucket[];
      subjects: BreakdownBucket[];
      topics: BreakdownBucket[];
      types: BreakdownBucket[];
      marks: BreakdownBucket[];
    };
  };
  violations: Array<{
    id: number;
    violationType: string;
    details: string;
    occurredAt: string;
  }>;
  reviewQuestions: ReviewItem[];
}

type ReviewFilter = 'ALL' | 'CORRECT' | 'INCORRECT' | 'UNATTEMPTED' | 'MARKED';

export const ResultsPage: React.FC = () => {
  const { attemptId } = useParams();
  const [data, setData] = useState<ResultsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReviewFilter>('ALL');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authFetch(`/api/results/${attemptId}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load results');
        if (active) setData(json);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load scorecard');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attemptId]);

  const filteredQuestions = useMemo(() => {
    if (!data) return [];
    return data.reviewQuestions.filter((q) => {
      if (filter === 'ALL') return true;
      if (filter === 'CORRECT') return q.outcome === 'CORRECT';
      if (filter === 'INCORRECT') return q.outcome === 'INCORRECT';
      if (filter === 'UNATTEMPTED') return q.outcome === 'UNATTEMPTED';
      if (filter === 'MARKED') {
        return (
          q.responseStatus === 'MARKED_FOR_REVIEW' ||
          q.responseStatus === 'ANSWERED_AND_MARKED'
        );
      }
      return true;
    });
  }, [data, filter]);

  if (loading) {
    return (
      <div className="py-20 text-center text-sm text-slate-600">
        Calculating scorecard and analytics…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="py-16 flex flex-col items-center gap-4">
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 px-4 py-3 rounded-md">
          {error || 'Results unavailable.'}
        </div>
        <Link to="/" className="text-sm font-medium text-[#1A4F8B] hover:underline">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const { scorecard, attempt, exam, violations } = data;
  const isViolationExit =
    attempt.submissionReason &&
    ['FULLSCREEN_EXIT', 'TAB_SWITCH', 'WINDOW_BLUR'].includes(attempt.submissionReason);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1A4F8B] hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </Link>
          <h1 className="text-2xl font-semibold text-slate-900">{exam.title}</h1>
          <p className="text-xs text-slate-500 mt-1">
            {formatSubmissionReason(attempt.submissionReason)} · Time Taken:{' '}
            <span className="font-mono">{formatDurationHMS(scorecard.timeTakenSeconds)}</span> ·
            Submitted {new Date(attempt.submittedAt).toLocaleString()}
          </p>
        </div>

        <Link
          to="/practice"
          className="px-4 py-2 text-xs font-semibold bg-[#1A4F8B] hover:bg-[#143E70] text-white rounded-md whitespace-nowrap"
        >
          Practice Weak Topics
        </Link>
      </div>

      {/* Integrity Violation Notice */}
      {(isViolationExit || violations.length > 0) && (
        <div className="bg-amber-50 border border-amber-200 rounded-md p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <div className="font-semibold">
              Submission Event: {formatSubmissionReason(attempt.submissionReason)} ({violations.length} integrity event{violations.length === 1 ? '' : 's'} logged)
            </div>
            <ul className="text-xs text-amber-800 mt-1 space-y-0.5">
              {violations.map((v) => (
                <li key={v.id}>
                  • {v.violationType}: {v.details} ({new Date(v.occurredAt).toLocaleTimeString()})
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Primary Scorecard Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 bg-white border border-slate-200 rounded-md divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Final Score</div>
          <div className="font-mono text-2xl font-bold text-[#1A4F8B] mt-1">
            {scorecard.finalScore.toFixed(2)}
            <span className="text-sm font-normal text-slate-400">/{scorecard.totalMarks}</span>
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Positive Marks</div>
          <div className="font-mono text-xl font-semibold text-emerald-700 mt-1">
            +{scorecard.positiveMarks.toFixed(2)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Negative Marks</div>
          <div className="font-mono text-xl font-semibold text-red-700 mt-1">
            −{scorecard.negativeMarks.toFixed(2)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Accuracy</div>
          <div className="font-mono text-xl font-semibold text-slate-900 mt-1">
            {scorecard.accuracy.toFixed(1)}%
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Attempted</div>
          <div className="font-mono text-xl font-semibold text-slate-900 mt-1">
            {scorecard.attemptPercentage.toFixed(1)}%
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">C / I / U</div>
          <div className="font-mono text-base font-semibold mt-2 flex items-center gap-1.5">
            <span className="text-emerald-700">{scorecard.correctCount}</span>
            <span className="text-slate-300">/</span>
            <span className="text-red-700">{scorecard.incorrectCount}</span>
            <span className="text-slate-300">/</span>
            <span className="text-slate-500">{scorecard.unattemptedCount}</span>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Subject-wise Accuracy Bar Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">
            Subject-Wise Net Marks & Accuracy
          </h2>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={scorecard.breakdown.subjects}
                margin={{ top: 10, right: 16, left: -12, bottom: 32 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: '#475569' }}
                  angle={-25}
                  textAnchor="end"
                  interval={0}
                  tickFormatter={(v: string) =>
                    v.length > 14 ? `${v.slice(0, 12)}…` : v
                  }
                />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  formatter={(value, name) => [
                    name === 'accuracy' ? `${Number(value ?? 0)}%` : String(value ?? 0),
                    name === 'accuracy' ? 'Accuracy' : 'Net Marks',
                  ]}
                />
                <Bar dataKey="accuracy" radius={[3, 3, 0, 0]}>
                  {scorecard.breakdown.subjects.map((entry, idx) => (
                    <Cell
                      key={`cell-${idx}`}
                      fill={
                        entry.accuracy >= 70
                          ? '#16A34A'
                          : entry.accuracy >= 40
                            ? '#D97706'
                            : '#1A4F8B'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Breakdown Tables: Section, Type, Marks */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-2">Section Breakdown</h2>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
                <tr>
                  <th className="text-left py-2 px-2">Section</th>
                  <th className="text-right py-2 px-2">C/I/U</th>
                  <th className="text-right py-2 px-2">Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {scorecard.breakdown.sections.map((b) => (
                  <tr key={b.label}>
                    <td className="py-2 px-2 font-sans text-slate-800">{b.label}</td>
                    <td className="py-2 px-2 text-right">
                      {b.correct}/{b.incorrect}/{b.unattempted}
                    </td>
                    <td className="py-2 px-2 text-right font-semibold text-[#1A4F8B]">
                      {b.netMarks.toFixed(2)}/{b.maxMarks}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-2">By Question Type</h2>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
                <tr>
                  <th className="text-left py-2 px-2">Type</th>
                  <th className="text-right py-2 px-2">Accuracy</th>
                  <th className="text-right py-2 px-2">Net Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {scorecard.breakdown.types.map((b) => (
                  <tr key={b.label}>
                    <td className="py-2 px-2 font-sans font-medium text-slate-800">{b.label}</td>
                    <td className="py-2 px-2 text-right">{b.accuracy.toFixed(1)}%</td>
                    <td className="py-2 px-2 text-right font-semibold">
                      {b.netMarks.toFixed(2)}/{b.maxMarks}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-2">By Weightage</h2>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
                <tr>
                  <th className="text-left py-2 px-2">Category</th>
                  <th className="text-right py-2 px-2">C/I/U</th>
                  <th className="text-right py-2 px-2">Net Marks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {scorecard.breakdown.marks.map((b) => (
                  <tr key={b.label}>
                    <td className="py-2 px-2 font-sans text-slate-800">{b.label}</td>
                    <td className="py-2 px-2 text-right">
                      {b.correct}/{b.incorrect}/{b.unattempted}
                    </td>
                    <td className="py-2 px-2 text-right font-semibold">
                      {b.netMarks.toFixed(2)}/{b.maxMarks}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Question-by-Question Solution Review */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-slate-900">
            Question-by-Question Solution Review
          </h2>

          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-md">
            {(
              [
                ['ALL', `All (${data.reviewQuestions.length})`],
                ['CORRECT', `Correct (${scorecard.correctCount})`],
                ['INCORRECT', `Incorrect (${scorecard.incorrectCount})`],
                ['UNATTEMPTED', `Unattempted (${scorecard.unattemptedCount})`],
                ['MARKED', 'Marked for Review'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  filter === key
                    ? 'bg-white text-[#1A4F8B] shadow-sm font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-200">
          {filteredQuestions.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No questions match this filter.
            </div>
          ) : (
            filteredQuestions.map((q) => {
              const candidateSet = q.candidateAnswer
                ? q.candidateAnswer.split(',').map((s) => s.trim())
                : [];
              const correctSet = q.correctAnswer
                ? q.correctAnswer.split(',').map((s) => s.trim())
                : [];

              return (
                <article key={q.id} className="p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-slate-600">
                      <span className="font-mono font-bold text-slate-900">
                        Q.{q.questionOrder}
                      </span>
                      <span>·</span>
                      <span>{q.type}</span>
                      <span>·</span>
                      <span>{q.marks} Mark{q.marks > 1 ? 's' : ''}</span>
                      <span>·</span>
                      <span>
                        {q.subjectName} / {q.topicName}
                      </span>
                      <span>·</span>
                      <span className="font-mono">Time: {q.timeSpentSeconds}s</span>
                    </div>

                    <div className="flex items-center gap-2 font-mono font-semibold">
                      {q.outcome === 'CORRECT' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />+{q.marksAwarded.toFixed(2)}
                        </span>
                      ) : q.outcome === 'INCORRECT' ? (
                        <span className="inline-flex items-center gap-1 text-red-700">
                          <XCircle className="w-4 h-4" />
                          {q.marksAwarded.toFixed(2)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <MinusCircle className="w-4 h-4" />
                          0.00
                        </span>
                      )}
                    </div>
                  </div>

                  <MathText text={q.questionText} className="text-[15px] text-slate-900" />

                  {q.images.length > 0 && (
                    <div className="flex flex-wrap gap-3">
                      {q.images.map((img) => (
                        <img
                          key={img.id}
                          src={img.imageUrl}
                          alt={img.caption || 'Diagram'}
                          referrerPolicy="no-referrer"
                          className="max-h-56 border border-slate-200 rounded p-2 bg-white"
                        />
                      ))}
                    </div>
                  )}

                  {q.type !== 'NAT' && q.options.length > 0 && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {q.options.map((opt) => {
                        const isCorrectOpt = correctSet.includes(opt.label);
                        const isSelected = candidateSet.includes(opt.label);
                        let style = 'border-slate-200 bg-white';
                        if (isCorrectOpt) style = 'border-emerald-400 bg-emerald-50';
                        else if (isSelected && !isCorrectOpt) style = 'border-red-300 bg-red-50';

                        return (
                          <div
                            key={opt.label}
                            className={`flex items-start gap-2.5 p-3 rounded border text-sm ${style}`}
                          >
                            <span className="font-mono font-semibold text-slate-700">
                              ({opt.label})
                            </span>
                            <div className="flex-1">
                              <MathText text={opt.text} />
                            </div>
                            {isCorrectOpt && (
                              <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                                Correct
                              </span>
                            )}
                            {isSelected && !isCorrectOpt && (
                              <span className="text-[11px] font-semibold text-red-700 whitespace-nowrap">
                                Your pick
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Summary row of candidate vs expected answer */}
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs bg-slate-50 border border-slate-200 rounded px-4 py-2.5 font-mono">
                    <div>
                      <span className="text-slate-500 font-sans">Your Answer: </span>
                      <span className="font-semibold text-slate-900">
                        {q.candidateAnswer || 'Unattempted'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 font-sans">Correct Answer: </span>
                      <span className="font-semibold text-emerald-700">
                        {q.correctAnswer}
                        {q.type === 'NAT' && q.natMin !== null && q.natMax !== null
                          ? ` (accepted: ${q.natMin} to ${q.natMax})`
                          : ''}
                      </span>
                    </div>
                    {(q.sourceFileName || q.sourcePage || q.sourceYear) && (
                      <div className="ml-auto font-sans text-slate-600 flex items-center gap-2">
                        {q.sourceYear && <span>Year: {q.sourceYear}</span>}
                        {q.sourcePage && <span>Page {q.sourcePage}</span>}
                        {q.sourceDriveUrl && (
                          <a
                            href={q.sourceDriveUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#1A4F8B] hover:underline"
                          >
                            <span>{q.sourceFileName || 'Source PDF'}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Step-by-step Explanation & Formula */}
                  {(q.explanation || q.formulaOrConcept) && (
                    <div className="bg-[#F8FAFC] border border-slate-200 rounded p-4 space-y-2 text-sm">
                      <div className="text-xs font-semibold text-slate-700">
                        Step-by-Step Solution
                      </div>
                      {q.explanation && (
                        <MathText text={q.explanation} className="text-slate-800" />
                      )}
                      {q.formulaOrConcept && (
                        <div className="text-xs text-slate-600 pt-2 border-t border-slate-200">
                          <span className="font-semibold text-slate-700">Formula / Concept: </span>
                          <MathText text={q.formulaOrConcept} className="inline-block" />
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
