import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Maximize2, ShieldAlert } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { ExamSummary, UserProfile } from '../lib/types.ts';

interface ExamInstructionsPageProps {
  user: UserProfile;
}

export const ExamInstructionsPage: React.FC<ExamInstructionsPageProps> = ({ user }) => {
  const { examId } = useParams();
  const navigate = useNavigate();
  const [exam, setExam] = useState<ExamSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [fsError, setFsError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authFetch(`/api/exams/${examId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load instructions');
        if (active) setExam(data.exam);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load examination');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [examId]);

  const handleBegin = async () => {
    if (!exam || !agreed || starting) return;
    setFsError(null);
    setStarting(true);

    // Strictly enforce browser full-screen entry BEFORE starting timer
    if (exam.integrityPolicy !== 'OFF') {
      try {
        if (!document.fullscreenElement) {
          if (!document.documentElement.requestFullscreen) {
            throw new Error(
              'Your browser does not support full-screen mode required for this examination.',
            );
          }
          await document.documentElement.requestFullscreen();
        }
      } catch (err) {
        setStarting(false);
        setFsError(
          err instanceof Error && err.message.includes('not support')
            ? err.message
            : 'Full-screen mode is required to start this examination. Please allow full-screen permission in your browser and click "I AM READY TO BEGIN" again.',
        );
        return;
      }
    }

    try {
      const res = await authFetch(`/api/exams/${exam.id}/start`, {
        method: 'POST',
        body: JSON.stringify({ mode: 'EXAM' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not start examination');
      navigate(`/attempts/${data.attemptId}`, { replace: true });
    } catch (err) {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
      setFsError(err instanceof Error ? err.message : 'Failed to start examination');
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center">
        <div className="text-sm text-slate-600">Loading examination instructions…</div>
      </div>
    );
  }

  if (error || !exam) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-6 gap-4">
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 px-4 py-3 rounded-md">
          {error || 'Examination not found.'}
        </div>
        <Link to="/" className="text-sm font-medium text-[#1A4F8B] hover:underline">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <header className="h-14 bg-[#1E3A5F] text-white px-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs text-slate-200 hover:text-white">
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </Link>
          <span className="font-semibold text-sm">{exam.title}</span>
        </div>
        <span className="text-xs text-slate-200">{user.displayName}</span>
      </header>

      <div className="flex-1 max-w-4xl w-full mx-auto px-6 py-8 space-y-6">
        <div className="border-b border-slate-200 pb-4">
          <h1 className="text-2xl font-semibold text-slate-900">
            General Instructions for Candidates
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Read all examination rules and marking criteria carefully before entering full-screen mode.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-[#F8FAFC] border border-slate-200 rounded-md p-4">
          <div>
            <div className="text-xs text-slate-500">Total Duration</div>
            <div className="font-mono text-lg font-semibold text-slate-900 mt-0.5">
              {exam.durationMinutes} min
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Total Questions</div>
            <div className="font-mono text-lg font-semibold text-slate-900 mt-0.5">
              {exam.questionCount}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Maximum Marks</div>
            <div className="font-mono text-lg font-semibold text-slate-900 mt-0.5">
              {Number(exam.totalMarks)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500">Integrity Mode</div>
            <div className="font-mono text-sm font-semibold text-[#1A4F8B] mt-1">
              {exam.integrityPolicy}
            </div>
          </div>
        </div>

        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <section>
            <h2 className="font-semibold text-slate-900 mb-2">1. Paper Pattern & Marking Scheme</h2>
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                  <tr>
                    <th className="text-left px-4 py-2 font-semibold">Question Type</th>
                    <th className="text-left px-4 py-2 font-semibold">Response Format</th>
                    <th className="text-right px-4 py-2 font-semibold">1-Mark Rule</th>
                    <th className="text-right px-4 py-2 font-semibold">2-Mark Rule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-4 py-2.5 font-medium text-slate-900">MCQ ({exam.mcqCount})</td>
                    <td className="px-4 py-2.5">Single correct option (A–D)</td>
                    <td className="px-4 py-2.5 text-right font-mono">+1 / −1/3</td>
                    <td className="px-4 py-2.5 text-right font-mono">+2 / −2/3</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-medium text-slate-900">MSQ ({exam.msqCount})</td>
                    <td className="px-4 py-2.5">One or more correct options</td>
                    <td className="px-4 py-2.5 text-right font-mono">+1 / 0</td>
                    <td className="px-4 py-2.5 text-right font-mono">+2 / 0</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-medium text-slate-900">NAT ({exam.natCount})</td>
                    <td className="px-4 py-2.5">Numerical value via keypad</td>
                    <td className="px-4 py-2.5 text-right font-mono">+1 / 0</td>
                    <td className="px-4 py-2.5 text-right font-mono">+2 / 0</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs text-slate-500 mt-2">
              Sections: General Aptitude ({exam.gaCount}Q, {exam.gaMarks} marks) · Core CS/IT ({exam.coreCount}Q, {exam.coreMarks} marks). Unattempted questions carry 0 marks.
            </p>
          </section>

          <section>
            <h2 className="font-semibold text-slate-900 mb-2">2. Question Palette Symbols</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 tcs-not-visited flex items-center justify-center font-mono font-semibold shrink-0">1</span>
                <span>You have not visited the question yet.</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 tcs-not-answered flex items-center justify-center font-mono font-semibold shrink-0">2</span>
                <span>You have visited but not answered the question.</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 tcs-answered flex items-center justify-center font-mono font-semibold shrink-0">3</span>
                <span>You have answered the question.</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 tcs-marked flex items-center justify-center font-mono font-semibold shrink-0">4</span>
                <span>Marked for review without answering.</span>
              </div>
              <div className="flex items-center gap-3 sm:col-span-2">
                <span className="w-7 h-7 tcs-answered-marked flex items-center justify-center font-mono font-semibold shrink-0">5</span>
                <span>Answered and marked for review (will be evaluated).</span>
              </div>
            </div>
          </section>

          <section className="bg-amber-50 border border-amber-200 rounded-md p-4 space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-amber-900">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Full-Screen & Integrity Monitoring Policy ({exam.integrityPolicy})</span>
            </div>
            <p className="text-xs text-amber-900/90 leading-relaxed">
              {exam.integrityPolicy === 'STRICT'
                ? 'STRICT MODE: The examination starts only after entering browser full-screen mode. Your first exiting of full-screen, switching tabs, minimizing, or losing window focus will immediately trigger automatic server-side submission.'
                : 'STANDARD MODE: The examination starts only after entering browser full-screen mode. The first violation (leaving full-screen, switching tabs, or losing focus) issues a warning; a second violation automatically submits your attempt.'}
            </p>
            <p className="text-xs text-amber-800">
              Note: Right-click context menus, copy/paste, and unnecessary text selection are disabled during the active examination. Browser monitoring cannot detect every external device or action.
            </p>
          </section>
        </div>

        {fsError && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{fsError}</span>
          </div>
        )}

        <div className="border-t border-slate-200 pt-5 space-y-4">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 text-[#1A4F8B] focus:ring-[#1A4F8B]"
            />
            <span className="text-sm text-slate-800">
              I have read and understood all instructions. I agree to take this examination in full-screen mode under the configured integrity monitoring policy.
            </span>
          </label>

          <div className="flex items-center justify-between pt-2">
            <Link
              to="/"
              className="text-sm font-medium text-slate-600 hover:text-slate-900 px-4 py-2 border border-slate-300 rounded-md"
            >
              Cancel
            </Link>
            <button
              type="button"
              disabled={!agreed || starting}
              onClick={handleBegin}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#1A4F8B] hover:bg-[#143E70] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-md transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
              <span>{starting ? 'Entering Full-Screen…' : 'I AM READY TO BEGIN'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
