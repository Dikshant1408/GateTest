import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  Maximize2,
  Delete,
  BookOpen,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  formatDurationHMS,
  type AttemptResponseItem,
  type ExamQuestion,
  type ResponseStatus,
  type UserProfile,
} from '../lib/types.ts';
import { MathText } from '../components/MathText.tsx';
import { ScientificCalculator } from '../components/ScientificCalculator.tsx';
import { useExamIntegrity, type ViolationEventType } from '../hooks/useExamIntegrity.ts';

interface ExamInterfacePageProps {
  user: UserProfile;
}

interface RevealedSolution {
  correctAnswer: string;
  natMin: number | null;
  natMax: number | null;
  explanation: string;
  formulaOrConcept: string;
  outcome: string;
  marksAwarded: number;
}

export const ExamInterfacePage: React.FC<ExamInterfacePageProps> = ({ user }) => {
  const { attemptId } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [examDuration, setExamDuration] = useState(180);
  const [integrityPolicy, setIntegrityPolicy] = useState<'STRICT' | 'STANDARD' | 'OFF'>('STANDARD');
  const [mode, setMode] = useState<'EXAM' | 'LEARNING'>('EXAM');

  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [responses, setResponses] = useState<Record<number, AttemptResponseItem>>({});
  const [activeSection, setActiveSection] = useState<string>('General Aptitude');
  const [currentOrder, setCurrentOrder] = useState<number>(1);
  const [draftAnswer, setDraftAnswer] = useState<string>('');

  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const deadlineMsRef = useRef<number>(0);
  const serverOffsetMsRef = useRef<number>(0);
  const warningsShownRef = useRef<Set<number>>(new Set());
  const [timerBanner, setTimerBanner] = useState<string | null>(null);

  const [paletteOpen, setPaletteOpen] = useState(true);
  const [calcOpen, setCalcOpen] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const [violationModal, setViolationModal] = useState<{
    message: string;
    count: number;
  } | null>(null);

  const [revealedMap, setRevealedMap] = useState<Record<number, RevealedSolution>>({});
  const [revealing, setRevealing] = useState(false);

  const questionStartTimeRef = useRef<number>(Date.now());
  const submittingRef = useRef(false);

  // Load authoritative exam attempt from server
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authFetch(`/api/attempts/${attemptId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to load examination');

        if (!active) return;
        if (data.attempt.status === 'SUBMITTED') {
          navigate(`/results/${attemptId}`, { replace: true });
          return;
        }

        const serverNowMs = new Date(data.attempt.serverNow).getTime();
        serverOffsetMsRef.current = serverNowMs - Date.now();
        deadlineMsRef.current = new Date(data.attempt.deadlineAt).getTime();

        setExamTitle(data.exam.title);
        setExamDuration(data.exam.durationMinutes);
        setIntegrityPolicy(data.exam.integrityPolicy);
        setMode(data.attempt.mode);
        setQuestions(data.questions);

        const rMap: Record<number, AttemptResponseItem> = {};
        for (const r of data.responses as AttemptResponseItem[]) {
          rMap[r.questionId] = r;
        }
        setResponses(rMap);

        const startOrder = data.attempt.currentQuestionOrder || 1;
        const firstQ =
          data.questions.find((q: ExamQuestion) => q.questionOrder === startOrder) ??
          data.questions[0];

        if (firstQ) {
          setActiveSection(firstQ.section);
          setCurrentOrder(firstQ.questionOrder);
          setDraftAnswer(rMap[firstQ.id]?.selectedAnswer ?? '');
        }
        setRemainingSeconds(data.attempt.remainingSeconds);
        questionStartTimeRef.current = Date.now();
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load examination');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attemptId, navigate]);

  const sections = useMemo(() => {
    const set = Array.from(new Set(questions.map((q) => q.section)));
    return set.length > 0 ? set : ['General Aptitude', 'Core CS/IT'];
  }, [questions]);

  const currentQuestion = useMemo(
    () => questions.find((q) => q.questionOrder === currentOrder) ?? questions[0] ?? null,
    [questions, currentOrder],
  );

  const sectionQuestions = useMemo(
    () => questions.filter((q) => q.section === activeSection),
    [questions, activeSection],
  );

  const handleFinalSubmit = useCallback(
    async (reason: string) => {
      if (submittingRef.current) return;
      submittingRef.current = true;
      setIsSubmitting(true);
      try {
        await authFetch(`/api/attempts/${attemptId}/submit`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
      } catch (err) {
        console.error('Submit request encountered error:', err);
      } finally {
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => {});
        }
        navigate(`/results/${attemptId}`, { replace: true });
      }
    },
    [attemptId, navigate],
  );

  // Authoritative synced countdown timer with 30/15/5/1 minute warnings
  useEffect(() => {
    if (loading || error || !deadlineMsRef.current) return;

    const tick = () => {
      const approxServerNow = Date.now() + serverOffsetMsRef.current;
      const secs = Math.max(0, Math.floor((deadlineMsRef.current - approxServerNow) / 1000));
      setRemainingSeconds(secs);

      for (const markMin of [30, 15, 5, 1]) {
        const threshold = markMin * 60;
        if (secs <= threshold && secs > threshold - 5 && !warningsShownRef.current.has(markMin)) {
          warningsShownRef.current.add(markMin);
          setTimerBanner(
            markMin === 1
              ? 'Final warning: 1 minute remaining. Answers will auto-submit at zero.'
              : `${markMin} minutes remaining in this examination.`,
          );
          setTimeout(() => setTimerBanner(null), 6000);
        }
      }

      if (secs === 0 && !submittingRef.current) {
        void handleFinalSubmit('TIMEOUT');
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [loading, error, handleFinalSubmit]);

  // Integrity monitoring hook (disabled only in LEARNING mode or OFF policy)
  const handleViolation = useCallback(
    async (type: ViolationEventType, eventKey: string, details: string) => {
      if (submittingRef.current) return;
      try {
        const res = await authFetch(`/api/attempts/${attemptId}/violation`, {
          method: 'POST',
          body: JSON.stringify({ violationType: type, eventKey, details }),
        });
        const data = await res.json();
        if (data.action === 'AUTO_SUBMITTED' || data.action === 'ALREADY_SUBMITTED') {
          submittingRef.current = true;
          if (document.fullscreenElement) {
            void document.exitFullscreen().catch(() => {});
          }
          navigate(`/results/${attemptId}`, { replace: true });
        } else if (data.action === 'WARNING') {
          setViolationModal({
            message: `${details} This is warning ${data.violationCount} of 1. Another violation will automatically submit your examination.`,
            count: data.violationCount,
          });
        }
      } catch (err) {
        console.error('Violation report error:', err);
      }
    },
    [attemptId, navigate],
  );

  useExamIntegrity({
    enabled: !loading && !error && mode === 'EXAM' && integrityPolicy !== 'OFF',
    isSubmitting,
    onViolation: handleViolation,
  });

  // Persist response helper
  const persistResponse = useCallback(
    async (
      question: ExamQuestion,
      status: ResponseStatus,
      selectedAnswer: string | null,
      nextSection?: string,
      nextOrder?: number,
    ) => {
      const elapsedSec = Math.max(0, Math.round((Date.now() - questionStartTimeRef.current) / 1000));
      const prevTime = responses[question.id]?.timeSpentSeconds ?? 0;
      const totalTime = prevTime + elapsedSec;
      questionStartTimeRef.current = Date.now();

      const updatedItem: AttemptResponseItem = {
        questionId: question.id,
        status,
        selectedAnswer,
        timeSpentSeconds: totalTime,
      };
      setResponses((prev) => ({ ...prev, [question.id]: updatedItem }));
      setSaveState('saving');

      try {
        const res = await authFetch(`/api/attempts/${attemptId}/response`, {
          method: 'PUT',
          body: JSON.stringify({
            questionId: question.id,
            status,
            selectedAnswer,
            timeSpentSeconds: totalTime,
            activeSection: nextSection ?? question.section,
            currentQuestionOrder: nextOrder ?? question.questionOrder,
          }),
        });
        if (res.status === 409) {
          // Expired / submitted on server
          navigate(`/results/${attemptId}`, { replace: true });
          return;
        }
        const data = await res.json();
        if (typeof data.remainingSeconds === 'number') {
          deadlineMsRef.current = Date.now() + serverOffsetMsRef.current + data.remainingSeconds * 1000;
        }
        setSaveState('saved');
      } catch {
        setSaveState('error');
      }
    },
    [attemptId, navigate, responses],
  );

  const navigateToQuestion = async (target: ExamQuestion) => {
    if (currentQuestion && currentQuestion.id !== target.id) {
      // Preserve existing status if already visited; only mark current NOT_ANSWERED if still NOT_VISITED
      const curResp = responses[currentQuestion.id];
      const curStatus =
        curResp?.status === 'NOT_VISITED' || !curResp
          ? currentQuestion && draftAnswer.trim()
            ? 'ANSWERED'
            : 'NOT_ANSWERED'
          : curResp.status;

      // Don't overwrite saved answer when jumping directly; update target to NOT_ANSWERED if NOT_VISITED
      if (!curResp || curResp.status === 'NOT_VISITED') {
        void persistResponse(currentQuestion, curStatus, curResp?.selectedAnswer ?? null, target.section, target.questionOrder);
      }
    }

    const targetResp = responses[target.id];
    setActiveSection(target.section);
    setCurrentOrder(target.questionOrder);
    setDraftAnswer(targetResp?.selectedAnswer ?? '');
    questionStartTimeRef.current = Date.now();

    if (!targetResp || targetResp.status === 'NOT_VISITED') {
      void persistResponse(target, 'NOT_ANSWERED', targetResp?.selectedAnswer ?? null, target.section, target.questionOrder);
    }
  };

  const handleSaveAndNext = async () => {
    if (!currentQuestion) return;
    const clean = draftAnswer.trim();
    const nextStatus: ResponseStatus = clean ? 'ANSWERED' : 'NOT_ANSWERED';
    const nextIdx = questions.findIndex((q) => q.id === currentQuestion.id) + 1;
    const nextQ = questions[nextIdx];

    await persistResponse(
      currentQuestion,
      nextStatus,
      clean || null,
      nextQ?.section ?? currentQuestion.section,
      nextQ?.questionOrder ?? currentQuestion.questionOrder,
    );

    if (nextQ) {
      setActiveSection(nextQ.section);
      setCurrentOrder(nextQ.questionOrder);
      setDraftAnswer(responses[nextQ.id]?.selectedAnswer ?? '');
      if (!responses[nextQ.id] || responses[nextQ.id].status === 'NOT_VISITED') {
        setResponses((prev) => ({
          ...prev,
          [nextQ.id]: {
            questionId: nextQ.id,
            status: 'NOT_ANSWERED',
            selectedAnswer: null,
            timeSpentSeconds: 0,
          },
        }));
      }
    }
  };

  const handleMarkAndNext = async () => {
    if (!currentQuestion) return;
    const clean = draftAnswer.trim();
    const nextStatus: ResponseStatus = clean ? 'ANSWERED_AND_MARKED' : 'MARKED_FOR_REVIEW';
    const nextIdx = questions.findIndex((q) => q.id === currentQuestion.id) + 1;
    const nextQ = questions[nextIdx];

    await persistResponse(
      currentQuestion,
      nextStatus,
      clean || null,
      nextQ?.section ?? currentQuestion.section,
      nextQ?.questionOrder ?? currentQuestion.questionOrder,
    );

    if (nextQ) {
      setActiveSection(nextQ.section);
      setCurrentOrder(nextQ.questionOrder);
      setDraftAnswer(responses[nextQ.id]?.selectedAnswer ?? '');
      if (!responses[nextQ.id] || responses[nextQ.id].status === 'NOT_VISITED') {
        setResponses((prev) => ({
          ...prev,
          [nextQ.id]: {
            questionId: nextQ.id,
            status: 'NOT_ANSWERED',
            selectedAnswer: null,
            timeSpentSeconds: 0,
          },
        }));
      }
    }
  };

  const handleClear = async () => {
    if (!currentQuestion) return;
    setDraftAnswer('');
    await persistResponse(currentQuestion, 'NOT_ANSWERED', null);
  };

  const handlePrevious = () => {
    if (!currentQuestion) return;
    const prevIdx = questions.findIndex((q) => q.id === currentQuestion.id) - 1;
    if (prevIdx >= 0) {
      void navigateToQuestion(questions[prevIdx]);
    }
  };

  const toggleMsqOption = (label: string) => {
    const selected = draftAnswer
      ? draftAnswer
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const set = new Set(selected);
    if (set.has(label)) set.delete(label);
    else set.add(label);
    setDraftAnswer(Array.from(set).sort().join(','));
  };

  const handleCheckLearningAnswer = async () => {
    if (!currentQuestion || mode !== 'LEARNING') return;
    const clean = draftAnswer.trim();
    await persistResponse(currentQuestion, clean ? 'ANSWERED' : 'NOT_ANSWERED', clean || null);
    setRevealing(true);
    try {
      const res = await authFetch(`/api/attempts/${attemptId}/reveal/${currentQuestion.id}`);
      const data = await res.json();
      if (res.ok) {
        setRevealedMap((prev) => ({ ...prev, [currentQuestion.id]: data }));
      }
    } finally {
      setRevealing(false);
    }
  };

  const paletteCounts = useMemo(() => {
    const counts = {
      answered: 0,
      notAnswered: 0,
      notVisited: 0,
      marked: 0,
      answeredMarked: 0,
    };
    for (const q of questions) {
      const st = responses[q.id]?.status ?? 'NOT_VISITED';
      if (st === 'ANSWERED') counts.answered += 1;
      else if (st === 'NOT_ANSWERED') counts.notAnswered += 1;
      else if (st === 'MARKED_FOR_REVIEW') counts.marked += 1;
      else if (st === 'ANSWERED_AND_MARKED') counts.answeredMarked += 1;
      else counts.notVisited += 1;
    }
    return counts;
  }, [questions, responses]);

  const shapeClassFor = (status: ResponseStatus) => {
    switch (status) {
      case 'ANSWERED':
        return 'tcs-answered';
      case 'NOT_ANSWERED':
        return 'tcs-not-answered';
      case 'MARKED_FOR_REVIEW':
        return 'tcs-marked';
      case 'ANSWERED_AND_MARKED':
        return 'tcs-answered-marked';
      default:
        return 'tcs-not-visited';
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center text-sm text-slate-600">
        Synchronizing examination environment…
      </div>
    );
  }

  if (error || !currentQuestion) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center p-6 gap-3">
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 px-4 py-3 rounded">
          {error || 'No questions available.'}
        </div>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="text-sm font-medium text-[#1A4F8B] hover:underline"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  const negLabel =
    currentQuestion.type === 'MCQ'
      ? currentQuestion.marks === 2
        ? '−2/3'
        : '−1/3'
      : '0';

  const revealed = revealedMap[currentQuestion.id];

  return (
    <div
      className={`h-screen flex flex-col bg-white overflow-hidden ${
        mode === 'EXAM' ? 'exam-lockdown' : ''
      }`}
    >
      {/* Top TCS iON Header */}
      <header className="h-12 bg-[#1E3A5F] text-white px-4 flex items-center justify-between gap-4 shrink-0 border-b border-[#142942]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-semibold text-sm truncate">{examTitle}</span>
          <span className="hidden md:inline text-xs text-slate-300 whitespace-nowrap">
            · {examDuration} min · {mode === 'LEARNING' ? 'Learning Mode' : `${integrityPolicy} Mode`}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setCalcOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
              calcOpen
                ? 'bg-amber-400 text-slate-900 border-amber-500'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/25'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Calculator</span>
          </button>

          <div
            className={`flex items-center gap-1.5 px-3 py-1 rounded font-mono text-sm font-semibold tabular-nums ${
              remainingSeconds <= 300
                ? 'bg-red-600 text-white'
                : remainingSeconds <= 900
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#12263F] text-white border border-white/20'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>{formatDurationHMS(remainingSeconds)}</span>
          </div>
        </div>
      </header>

      {/* Timer Warning Banner */}
      {timerBanner && (
        <div className="bg-amber-100 border-b border-amber-300 px-4 py-1.5 text-xs font-medium text-amber-900 flex items-center justify-center gap-2 shrink-0">
          <AlertTriangle className="w-3.5 h-3.5" />
          <span>{timerBanner}</span>
        </div>
      )}

      {/* Section Navigation Ribbon */}
      <div className="bg-[#EBF3FA] border-b border-[#C8D8E8] px-4 flex items-center justify-between gap-4 shrink-0 h-10">
        <div className="flex items-center gap-1 overflow-x-auto h-full">
          {sections.map((sec) => {
            const countInSec = questions.filter((q) => q.section === sec).length;
            const ansInSec = questions.filter(
              (q) =>
                q.section === sec &&
                (responses[q.id]?.status === 'ANSWERED' ||
                  responses[q.id]?.status === 'ANSWERED_AND_MARKED'),
            ).length;
            const active = sec === activeSection;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => {
                  const firstInSec = questions.find((q) => q.section === sec);
                  if (firstInSec) void navigateToQuestion(firstInSec);
                }}
                className={`h-full px-4 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-2 ${
                  active
                    ? 'bg-white text-[#1A4F8B] border-[#1A4F8B]'
                    : 'text-slate-700 border-transparent hover:bg-white/60'
                }`}
              >
                <span>{sec}</span>
                <span className="font-mono text-[11px] text-slate-500">
                  {ansInSec}/{countInSec}
                </span>
              </button>
            );
          })}
        </div>

        <div className="hidden sm:flex items-center gap-3 text-xs text-slate-600 shrink-0">
          <span>{saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : saveState === 'error' ? 'Retry needed' : ''}</span>
          <span className="font-medium text-slate-800">{user.displayName}</span>
        </div>
      </div>

      {/* Main Workspace Split */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left: Question Area */}
        <div className="flex-1 flex flex-col min-w-0 bg-white overflow-hidden">
          {/* Question Header Meta Bar */}
          <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-sm text-slate-900 font-mono">
                Question No. {currentQuestion.questionOrder}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-semibold text-[#1A4F8B]">
                {currentQuestion.type === 'MCQ'
                  ? 'Multiple Choice (Single Correct)'
                  : currentQuestion.type === 'MSQ'
                    ? 'Multiple Select (One or More Correct)'
                    : 'Numerical Answer Type (NAT)'}
              </span>
              <span className="text-slate-400 hidden md:inline">·</span>
              <span className="text-slate-600 hidden md:inline">
                {currentQuestion.subjectName} / {currentQuestion.topicName}
              </span>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs">
              <span className="text-emerald-700 font-semibold">
                Marks: +{currentQuestion.marks}
              </span>
              <span className="text-red-700 font-semibold">Negative: {negLabel}</span>
            </div>
          </div>

          {/* Scrollable Question Content */}
          <div className="flex-1 overflow-y-auto px-6 py-6">
            <div className="max-w-3xl space-y-6">
              <MathText
                text={currentQuestion.questionText}
                className="text-[15px] text-slate-900"
              />

              {/* Associated Diagrams */}
              {currentQuestion.images.length > 0 && (
                <div className="space-y-3">
                  {currentQuestion.images.map((img) => (
                    <figure
                      key={img.id}
                      className="inline-block border border-slate-200 rounded-md p-3 bg-white"
                    >
                      <img
                        src={img.imageUrl}
                        alt={img.caption || 'Question diagram'}
                        referrerPolicy="no-referrer"
                        className="max-w-full max-h-[300px] object-contain"
                      />
                      {img.caption && (
                        <figcaption className="text-xs text-slate-500 mt-2 text-center">
                          {img.caption}
                          {img.pageNumber ? ` (Page ${img.pageNumber})` : ''}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              )}

              {/* Answer Input Area */}
              {currentQuestion.type === 'MCQ' && (
                <div className="space-y-2.5 pt-2">
                  {currentQuestion.options.map((opt) => {
                    const checked = draftAnswer === opt.label;
                    return (
                      <label
                        key={opt.label}
                        className={`flex items-start gap-3 p-3.5 border rounded-md cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#EBF3FA] border-[#1A4F8B]'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${currentQuestion.id}`}
                          value={opt.label}
                          checked={checked}
                          onChange={() => setDraftAnswer(opt.label)}
                          className="mt-1 h-4 w-4 text-[#1A4F8B] focus:ring-[#1A4F8B]"
                        />
                        <span className="font-mono font-semibold text-sm text-slate-700 w-5 shrink-0">
                          ({opt.label})
                        </span>
                        <div className="flex-1 text-sm text-slate-900">
                          <MathText text={opt.text} />
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {currentQuestion.type === 'MSQ' && (
                <div className="space-y-2.5 pt-2">
                  <p className="text-xs text-slate-500">
                    Select all correct options. Full marks awarded only for the exact combination.
                  </p>
                  {currentQuestion.options.map((opt) => {
                    const selectedList = draftAnswer
                      ? draftAnswer.split(',').map((s) => s.trim())
                      : [];
                    const checked = selectedList.includes(opt.label);
                    return (
                      <label
                        key={opt.label}
                        className={`flex items-start gap-3 p-3.5 border rounded-md cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#EBF3FA] border-[#1A4F8B]'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMsqOption(opt.label)}
                          className="mt-1 h-4 w-4 rounded text-[#1A4F8B] focus:ring-[#1A4F8B]"
                        />
                        <span className="font-mono font-semibold text-sm text-slate-700 w-5 shrink-0">
                          ({opt.label})
                        </span>
                        <div className="flex-1 text-sm text-slate-900">
                          <MathText text={opt.text} />
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              {currentQuestion.type === 'NAT' && (
                <div className="pt-2 space-y-3 max-w-xs">
                  <label className="block text-xs font-medium text-slate-600">
                    Enter your numerical answer using the keypad below:
                  </label>
                  <input
                    type="text"
                    value={draftAnswer}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (/^-?\d*\.?\d*$/.test(val)) {
                        setDraftAnswer(val);
                      }
                    }}
                    placeholder="e.g. 42 or -10.5"
                    className="w-full px-3 py-2.5 border border-slate-400 rounded font-mono text-base font-semibold text-slate-900 bg-white focus:outline-none focus:border-[#1A4F8B]"
                  />
                  {/* Official TCS iON Virtual Numeric Keypad */}
                  <div className="bg-slate-100 border border-slate-300 rounded-md p-2.5 space-y-1.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      {['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', '-'].map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => {
                            if (k === '-') {
                              setDraftAnswer((prev) =>
                                prev.startsWith('-') ? prev.slice(1) : `-${prev}`,
                              );
                            } else if (k === '.') {
                              setDraftAnswer((prev) => (prev.includes('.') ? prev : `${prev}.`));
                            } else {
                              setDraftAnswer((prev) => `${prev}${k}`);
                            }
                          }}
                          className="h-9 bg-white hover:bg-slate-50 border border-slate-300 rounded font-mono text-sm font-semibold text-slate-900 active:scale-[0.98]"
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDraftAnswer((prev) => prev.slice(0, -1))}
                        className="h-9 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded text-xs font-semibold text-amber-900 inline-flex items-center justify-center gap-1"
                      >
                        <Delete className="w-3.5 h-3.5" />
                        <span>Backspace</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraftAnswer('')}
                        className="h-9 bg-white hover:bg-slate-50 border border-slate-300 rounded text-xs font-semibold text-slate-700"
                      >
                        Clear All
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Learning Mode Solution Reveal */}
              {mode === 'LEARNING' && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <button
                    type="button"
                    disabled={revealing}
                    onClick={handleCheckLearningAnswer}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#1A4F8B] hover:bg-[#143E70] text-white rounded-md"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>{revealing ? 'Checking…' : 'Check Answer & View Explanation'}</span>
                  </button>

                  {revealed && (
                    <div
                      className={`p-4 rounded-md border text-sm space-y-2 ${
                        revealed.outcome === 'CORRECT'
                          ? 'bg-emerald-50 border-emerald-200'
                          : 'bg-amber-50 border-amber-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold">
                        {revealed.outcome === 'CORRECT' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <XCircle className="w-4 h-4 text-red-700" />
                        )}
                        <span className="text-slate-900">
                          {revealed.outcome === 'CORRECT'
                            ? `Correct (+${revealed.marksAwarded} marks)`
                            : revealed.outcome === 'UNATTEMPTED'
                              ? 'Unattempted'
                              : `Incorrect (${revealed.marksAwarded} marks)`}
                        </span>
                        <span className="text-xs font-mono text-slate-600 ml-auto">
                          Correct Answer: {revealed.correctAnswer}
                          {revealed.natMin !== null && revealed.natMax !== null
                            ? ` [${revealed.natMin} to ${revealed.natMax}]`
                            : ''}
                        </span>
                      </div>
                      {revealed.explanation && (
                        <MathText text={revealed.explanation} className="text-sm text-slate-800" />
                      )}
                      {revealed.formulaOrConcept && (
                        <div className="text-xs text-slate-600 pt-1">
                          Key concept: <span className="font-medium">{revealed.formulaOrConcept}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Examination Control Bar */}
          <footer className="border-t border-slate-300 bg-[#F8FAFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleMarkAndNext}
                className="px-3.5 py-2 text-xs font-semibold bg-white hover:bg-purple-50 text-[#6A3D9A] border border-[#6A3D9A] rounded transition-colors whitespace-nowrap"
              >
                Mark for Review & Next
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded transition-colors whitespace-nowrap"
              >
                Clear Response
              </button>
              <button
                type="button"
                onClick={handlePrevious}
                disabled={currentOrder <= 1}
                className="px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-100 disabled:opacity-40 text-slate-700 border border-slate-300 rounded transition-colors whitespace-nowrap"
              >
                Previous
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveAndNext}
                className="px-5 py-2 text-xs font-semibold bg-[#1A4F8B] hover:bg-[#143E70] text-white rounded transition-colors whitespace-nowrap"
              >
                Save & Next
              </button>
              <button
                type="button"
                onClick={() => setShowSubmitModal(true)}
                className="px-4 py-2 text-xs font-semibold bg-[#1E7E34] hover:bg-[#19692C] text-white rounded transition-colors whitespace-nowrap"
              >
                Submit Exam
              </button>
            </div>
          </footer>
        </div>

        {/* Palette Collapse Handle */}
        <button
          type="button"
          onClick={() => setPaletteOpen((o) => !o)}
          aria-label="Toggle question palette"
          className="hidden md:flex items-center justify-center w-5 bg-slate-200 hover:bg-slate-300 border-l border-slate-300 text-slate-700 shrink-0"
        >
          {paletteOpen ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>

        {/* Right: Collapsible Question Palette */}
        {paletteOpen && (
          <aside className="w-[268px] bg-[#EBF3FA] border-l border-[#C8D8E8] flex flex-col shrink-0 overflow-hidden">
            {/* Legend */}
            <div className="p-3 bg-white border-b border-slate-200 grid grid-cols-2 gap-2 text-[11px] text-slate-700 shrink-0">
              <div className="flex items-center gap-1.5">
                <span className="w-6 h-6 tcs-answered flex items-center justify-center font-mono text-[10px] font-semibold shrink-0">
                  {paletteCounts.answered}
                </span>
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-6 h-6 tcs-not-answered flex items-center justify-center font-mono text-[10px] font-semibold shrink-0">
                  {paletteCounts.notAnswered}
                </span>
                <span>Not Answered</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-6 h-6 tcs-not-visited flex items-center justify-center font-mono text-[10px] font-semibold shrink-0">
                  {paletteCounts.notVisited}
                </span>
                <span>Not Visited</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-6 h-6 tcs-marked flex items-center justify-center font-mono text-[10px] font-semibold shrink-0">
                  {paletteCounts.marked}
                </span>
                <span>Marked</span>
              </div>
              <div className="flex items-center gap-1.5 col-span-2">
                <span className="w-6 h-6 tcs-answered-marked flex items-center justify-center font-mono text-[10px] font-semibold shrink-0">
                  {paletteCounts.answeredMarked}
                </span>
                <span>Answered & Marked for Review</span>
              </div>
            </div>

            {/* Section Label */}
            <div className="px-3 py-2 bg-[#1E3A5F] text-white text-xs font-semibold shrink-0">
              {activeSection}
            </div>

            {/* Grid of Question Numbers */}
            <div className="flex-1 overflow-y-auto p-3">
              <div className="grid grid-cols-5 gap-2">
                {sectionQuestions.map((q) => {
                  const st = responses[q.id]?.status ?? 'NOT_VISITED';
                  const active = q.questionOrder === currentOrder;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => void navigateToQuestion(q)}
                      className={`h-9 w-full font-mono text-xs font-semibold flex items-center justify-center transition-transform ${shapeClassFor(
                        st,
                      )} ${active ? 'ring-2 ring-offset-1 ring-slate-900 scale-105' : ''}`}
                    >
                      {q.questionOrder}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-3 bg-white border-t border-slate-200 shrink-0">
              <button
                type="button"
                onClick={() => setShowSubmitModal(true)}
                className="w-full py-2 text-xs font-semibold bg-[#1E7E34] hover:bg-[#19692C] text-white rounded transition-colors"
              >
                Submit Examination
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Draggable Floating GATE Virtual Scientific Calculator */}
      <ScientificCalculator open={calcOpen} onClose={() => setCalcOpen(false)} />

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-md max-w-lg w-full p-6 space-y-4 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">Confirm Final Submission</h2>
            <p className="text-sm text-slate-600">
              Review your question summary below. Once submitted, your answers will be locked and evaluated immediately.
            </p>
            <div className="border border-slate-200 rounded overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Status</th>
                    <th className="text-right px-3 py-2 font-semibold">Questions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono">
                  <tr>
                    <td className="px-3 py-2 font-sans">Answered</td>
                    <td className="px-3 py-2 text-right font-semibold text-emerald-700">{paletteCounts.answered}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans">Answered & Marked for Review</td>
                    <td className="px-3 py-2 text-right font-semibold text-purple-700">{paletteCounts.answeredMarked}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans">Marked for Review (Not Answered)</td>
                    <td className="px-3 py-2 text-right">{paletteCounts.marked}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans">Not Answered</td>
                    <td className="px-3 py-2 text-right text-red-700">{paletteCounts.notAnswered}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 font-sans">Not Visited</td>
                    <td className="px-3 py-2 text-right text-slate-500">{paletteCounts.notVisited}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 text-xs font-semibold border border-slate-300 rounded text-slate-700 hover:bg-slate-50"
              >
                Return to Exam
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleFinalSubmit('MANUAL')}
                className="px-5 py-2 text-xs font-semibold bg-[#1E7E34] hover:bg-[#19692C] text-white rounded"
              >
                {isSubmitting ? 'Submitting…' : 'Confirm Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standard Mode First-Violation Warning Modal */}
      {violationModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-red-300 rounded-md max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center gap-2 text-red-700 font-semibold">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Integrity Warning</span>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{violationModal.message}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (!document.fullscreenElement) {
                      await document.documentElement.requestFullscreen();
                    }
                  } catch {
                    // user may need browser permission
                  }
                  setViolationModal(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1A4F8B] hover:bg-[#143E70] text-white rounded"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Return to Full Screen</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
