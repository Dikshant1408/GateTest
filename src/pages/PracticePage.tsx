import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Clock, Play } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { SubjectItem, TopicItem } from '../lib/types.ts';

interface CatalogData {
  subjects: SubjectItem[];
  topics: TopicItem[];
  years: number[];
  sourceFiles: Array<{ id: number; fileName: string; sourceYear: number | null }>;
}

export const PracticePage: React.FC = () => {
  const navigate = useNavigate();
  const [catalog, setCatalog] = useState<CatalogData>({
    subjects: [],
    topics: [],
    years: [],
    sourceFiles: [],
  });
  const [mode, setMode] = useState<'EXAM' | 'LEARNING'>('LEARNING');
  const [subjectId, setSubjectId] = useState<string>('');
  const [topicId, setTopicId] = useState<string>('');
  const [sourceFileId, setSourceFileId] = useState<string>('');
  const [year, setYear] = useState<string>('');
  const [difficulty, setDifficulty] = useState<string>('');
  const [questionCount, setQuestionCount] = useState<number>(10);
  const [durationMinutes, setDurationMinutes] = useState<number>(25);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await authFetch('/api/catalog');
        if (res.ok) setCatalog(await res.json());
      } catch {
        // ignore initial load error cleanly
      }
    })();
  }, []);

  const filteredTopics = useMemo(() => {
    if (!subjectId) return catalog.topics;
    return catalog.topics.filter((t) => t.subjectId === Number(subjectId));
  }, [catalog.topics, subjectId]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await authFetch('/api/practice/create', {
        method: 'POST',
        body: JSON.stringify({
          mode,
          subjectId: subjectId ? Number(subjectId) : null,
          topicId: topicId ? Number(topicId) : null,
          sourceFileId: sourceFileId ? Number(sourceFileId) : null,
          year: year ? Number(year) : null,
          difficulty: difficulty || null,
          questionCount,
          durationMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate practice test');
      navigate(`/attempts/${data.attemptId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start practice session');
      setCreating(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Quick Practice</h1>
        <p className="text-sm text-slate-600 mt-1">
          Build a custom test from any GATE CS subject, topic, year, difficulty, or uploaded PDF.
        </p>
      </div>

      <form onSubmit={handleStart} className="bg-white border border-slate-200 rounded-md p-6 space-y-6">
        {/* Mode Switch */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-700">Practice Mode</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMode('LEARNING')}
              className={`p-4 text-left rounded-md border transition-colors ${
                mode === 'LEARNING'
                  ? 'border-[#1A4F8B] bg-[#EBF3FA]'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                <BookOpen className="w-4 h-4 text-[#1A4F8B]" />
                <span>Learning Practice</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Optional explanations immediately after answering. No forced full-screen or violation lock.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('EXAM')}
              className={`p-4 text-left rounded-md border transition-colors ${
                mode === 'EXAM'
                  ? 'border-[#1A4F8B] bg-[#EBF3FA]'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                <Clock className="w-4 h-4 text-[#1A4F8B]" />
                <span>Exam Practice</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Timed CBT session with no solutions until submission and active integrity monitoring.
              </p>
            </button>
          </div>
        </div>

        {/* Filters Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="space-y-1.5 text-xs">
            <span className="font-semibold text-slate-700">Subject</span>
            <select
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setTopicId('');
              }}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white text-sm"
            >
              <option value="">All Subjects</option>
              {catalog.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-semibold text-slate-700">Topic</span>
            <select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white text-sm"
            >
              <option value="">All Topics</option>
              {filteredTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-semibold text-slate-700">Year</span>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white text-sm"
            >
              <option value="">Any Year</option>
              {catalog.years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-semibold text-slate-700">Difficulty</span>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white text-sm"
            >
              <option value="">Mixed Difficulty</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </label>

          <label className="space-y-1.5 text-xs sm:col-span-2">
            <span className="font-semibold text-slate-700">Source PDF (Optional)</span>
            <select
              value={sourceFileId}
              onChange={(e) => setSourceFileId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white text-sm"
            >
              <option value="">All Approved Question Sources</option>
              {catalog.sourceFiles.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.fileName}
                  {f.sourceYear ? ` (${f.sourceYear})` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-semibold text-slate-700">
              Number of Questions: <span className="font-mono text-[#1A4F8B]">{questionCount}</span>
            </span>
            <input
              type="range"
              min={3}
              max={65}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value))}
              className="w-full accent-[#1A4F8B]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-semibold text-slate-700">
              Time Limit (minutes):{' '}
              <span className="font-mono text-[#1A4F8B]">{durationMinutes}</span>
            </span>
            <input
              type="range"
              min={5}
              max={180}
              step={5}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full accent-[#1A4F8B]"
            />
          </label>
        </div>

        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-slate-200">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#1A4F8B] hover:bg-[#143E70] disabled:bg-slate-300 text-white font-semibold text-sm rounded-md"
          >
            <Play className="w-4 h-4" />
            <span>{creating ? 'Generating Test…' : 'Start Practice Session'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
