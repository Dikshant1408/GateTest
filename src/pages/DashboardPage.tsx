import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ArrowRight, Play, TrendingUp } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatDurationHMS,
  formatSubmissionReason,
  type ExamSummary,
} from '../lib/types.ts';

interface DashboardAttempt {
  attemptId: number;
  examinationId: number;
  examTitle: string;
  examType: string;
  mode: string;
  status: string;
  startedAt: string;
  submittedAt: string | null;
  submissionReason: string | null;
  violationCount: number;
  totalMarks: number | null;
  positiveMarks: number | null;
  negativeMarks: number | null;
  finalScore: number | null;
  accuracy: number | null;
  attemptPercentage: number | null;
  correctCount: number | null;
  incorrectCount: number | null;
  unattemptedCount: number | null;
  timeTakenSeconds: number | null;
}

interface DashboardData {
  stats: {
    totalTests: number;
    highestScore: number;
    averageScore: number;
    totalNegativeMarks: number;
    approvedQuestionCount: number;
  };
  exams: ExamSummary[];
  attempts: DashboardAttempt[];
  scoreTrend: Array<{
    label: string;
    title: string;
    score: number;
    maxMarks: number;
    accuracy: number;
    negativeMarks: number;
  }>;
  subjectPerformance: Array<{
    subject: string;
    correct: number;
    incorrect: number;
    unattempted: number;
    accuracy: number;
    timeSec: number;
  }>;
  weakTopics: Array<{ subject: string; topic: string; attempted: number; accuracy: number }>;
  strongTopics: Array<{ subject: string; topic: string; attempted: number; accuracy: number }>;
  recommendations: string[];
}

export const DashboardPage: React.FC = () => {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<number[]>([]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authFetch('/api/dashboard');
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load dashboard');
        if (active) setData(json);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const toggleCompare = (id: number) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 rounded" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-md" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-md" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
        {error || 'Dashboard failed to load.'}
      </div>
    );
  }

  const comparedAttempts = compareIds
    .map((id) => data.attempts.find((a) => a.attemptId === id))
    .filter((a): a is DashboardAttempt => Boolean(a));

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Candidate Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Launch full-length GATE CS mock examinations, review attempts, and track subject accuracy.
          </p>
        </div>
        <Link
          to="/practice"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1A4F8B] hover:bg-[#143E70] text-white rounded-md whitespace-nowrap"
        >
          <span>Create Quick Practice Test</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-md divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs text-slate-500">Tests Completed</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 mt-1">
            {data.stats.totalTests}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Highest Score</div>
          <div className="font-mono text-2xl font-semibold text-[#1A4F8B] mt-1">
            {data.stats.highestScore.toFixed(2)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Average Score</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 mt-1">
            {data.stats.averageScore.toFixed(2)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Cumulative Negative</div>
          <div className="font-mono text-2xl font-semibold text-red-700 mt-1">
            −{data.stats.totalNegativeMarks.toFixed(2)}
          </div>
        </div>
        <div className="p-4 col-span-2 lg:col-span-1">
          <div className="text-xs text-slate-500">Approved Questions</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 mt-1">
            {data.stats.approvedQuestionCount}
          </div>
        </div>
      </div>

      {/* Available Mock Examinations */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">Available Examinations</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.exams.map((exam) => (
            <div
              key={exam.id}
              className="bg-white border border-slate-200 rounded-md p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <span>{exam.examType === 'FULL_GATE' ? 'Full-Length GATE Pattern' : 'Custom Mock'}</span>
                  <span>·</span>
                  <span>{exam.integrityPolicy} Integrity</span>
                  {exam.year && (
                    <>
                      <span>·</span>
                      <span className="font-mono">{exam.year}</span>
                    </>
                  )}
                </div>
                <h3 className="text-base font-semibold text-slate-900 mt-1.5">{exam.title}</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{exam.description}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <div className="flex items-center gap-4 text-xs font-mono text-slate-700">
                  <span>{exam.questionCount} Q</span>
                  <span>{Number(exam.totalMarks)} Marks</span>
                  <span>{exam.durationMinutes} Min</span>
                </div>
                <Link
                  to={`/exams/${exam.id}/instructions`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1A4F8B] hover:bg-[#143E70] text-white rounded-md whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Start Examination</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Performance Analytics & Revision Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#1A4F8B]" />
              <span>Score Progression</span>
            </h2>
          </div>
          {data.scoreTrend.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded">
              Complete your first mock test to view score trends.
            </div>
          ) : (
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.scoreTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="#1A4F8B"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Revision Recommendations</h2>
          <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
            {data.recommendations.map((rec, i) => (
              <li key={i} className="p-3 bg-slate-50 border border-slate-200 rounded">
                {rec}
              </li>
            ))}
          </ul>

          {(data.weakTopics.length > 0 || data.strongTopics.length > 0) && (
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200 text-xs">
              <div>
                <div className="font-semibold text-red-700 mb-1.5">Weak Topics</div>
                {data.weakTopics.length === 0 ? (
                  <p className="text-slate-400">None flagged yet</p>
                ) : (
                  <ul className="space-y-1">
                    {data.weakTopics.map((t) => (
                      <li key={`${t.subject}-${t.topic}`} className="flex justify-between gap-2">
                        <span className="truncate text-slate-700">{t.topic}</span>
                        <span className="font-mono text-red-700 shrink-0">{t.accuracy}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <div className="font-semibold text-emerald-700 mb-1.5">Strong Topics</div>
                {data.strongTopics.length === 0 ? (
                  <p className="text-slate-400">Keep practicing</p>
                ) : (
                  <ul className="space-y-1">
                    {data.strongTopics.map((t) => (
                      <li key={`${t.subject}-${t.topic}`} className="flex justify-between gap-2">
                        <span className="truncate text-slate-700">{t.topic}</span>
                        <span className="font-mono text-emerald-700 shrink-0">{t.accuracy}%</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Subject-wise Accuracy Overview */}
      {data.subjectPerformance.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-md p-5">
          <h2 className="text-sm font-semibold text-slate-900 mb-4">
            Cumulative Subject-Wise Accuracy (%)
          </h2>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.subjectPerformance} margin={{ bottom: 28 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="subject"
                  tick={{ fontSize: 10, fill: '#475569' }}
                  angle={-20}
                  textAnchor="end"
                  interval={0}
                  tickFormatter={(v: string) => (v.length > 16 ? `${v.slice(0, 14)}…` : v)}
                />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="accuracy" fill="#1A4F8B" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Attempt Comparison Panel */}
      {comparedAttempts.length === 2 && (
        <div className="bg-[#F8FAFC] border border-[#1A4F8B]/30 rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Side-by-Side Attempt Comparison</h2>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs font-medium text-[#1A4F8B] hover:underline"
            >
              Clear comparison
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {comparedAttempts.map((a) => (
              <div key={a.attemptId} className="bg-white border border-slate-200 rounded p-4 space-y-1.5 font-mono">
                <div className="font-sans font-semibold text-sm text-slate-900">{a.examTitle}</div>
                <div className="text-slate-500 font-sans">
                  {new Date(a.startedAt).toLocaleString()}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <div>Score: <span className="font-semibold text-[#1A4F8B]">{a.finalScore?.toFixed(2)}/{a.totalMarks}</span></div>
                  <div>Accuracy: <span className="font-semibold">{a.accuracy?.toFixed(1)}%</span></div>
                  <div>Negative: <span className="text-red-700">−{a.negativeMarks?.toFixed(2)}</span></div>
                  <div>Time: <span>{formatDurationHMS(a.timeTakenSeconds ?? 0)}</span></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attempt History Table */}
      <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Attempt History</h2>
          <span className="text-xs text-slate-500">
            Select up to 2 submitted attempts to compare
          </span>
        </div>

        {data.attempts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No examination attempts recorded yet. Launch a mock paper above to get started.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 text-left w-10">Cmp</th>
                  <th className="py-2.5 px-4 text-left">Examination</th>
                  <th className="py-2.5 px-4 text-left">Mode / Reason</th>
                  <th className="py-2.5 px-4 text-right">Score</th>
                  <th className="py-2.5 px-4 text-right">Accuracy</th>
                  <th className="py-2.5 px-4 text-right">Negative</th>
                  <th className="py-2.5 px-4 text-right">Time</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.attempts.map((a) => (
                  <tr key={a.attemptId} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4">
                      {a.status === 'SUBMITTED' && (
                        <input
                          type="checkbox"
                          checked={compareIds.includes(a.attemptId)}
                          onChange={() => toggleCompare(a.attemptId)}
                          aria-label={`Compare attempt ${a.attemptId}`}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-[#1A4F8B]"
                        />
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold text-slate-900">{a.examTitle}</div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(a.startedAt).toLocaleString()}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {a.status === 'IN_PROGRESS'
                        ? 'In Progress'
                        : `${a.mode} · ${formatSubmissionReason(a.submissionReason)}`}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#1A4F8B]">
                      {a.finalScore !== null ? `${a.finalScore.toFixed(2)}/${a.totalMarks}` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {a.accuracy !== null ? `${a.accuracy.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-red-700">
                      {a.negativeMarks !== null ? `−${a.negativeMarks.toFixed(2)}` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-600">
                      {a.timeTakenSeconds !== null ? formatDurationHMS(a.timeTakenSeconds) : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      {a.status === 'IN_PROGRESS' ? (
                        <Link
                          to={`/attempts/${a.attemptId}`}
                          className="font-semibold text-[#1A4F8B] hover:underline"
                        >
                          Resume
                        </Link>
                      ) : (
                        <Link
                          to={`/results/${a.attemptId}`}
                          className="font-semibold text-[#1A4F8B] hover:underline"
                        >
                          Review
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
