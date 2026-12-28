import React, { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { SubjectItem, TopicItem, UserProfile } from '../lib/types.ts';
import { MathText } from '../components/MathText.tsx';

interface BankQuestion {
  id: number;
  questionText: string;
  section: string;
  subjectName: string;
  topicName: string | null;
  type: 'MCQ' | 'MSQ' | 'NAT';
  marks: number;
  difficulty: string;
  sourceYear: number | null;
  sourcePage: number | null;
  sourceFileName: string | null;
  verificationStatus: string;
  options: Array<{ label: string; text: string }>;
  images: Array<{ id: number; imageUrl: string; caption: string }>;
}

interface QuestionBankPageProps {
  user: UserProfile;
}

export const QuestionBankPage: React.FC<QuestionBankPageProps> = ({ user }) => {
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [sourceFiles, setSourceFiles] = useState<Array<{ id: number; fileName: string }>>([]);

  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [year, setYear] = useState('');
  const [type, setType] = useState('');
  const [marks, setMarks] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [sourceFileId, setSourceFileId] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');

  const [items, setItems] = useState<BankQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const res = await authFetch('/api/catalog');
      if (res.ok) {
        const c = await res.json();
        setSubjects(c.subjects ?? []);
        setTopics(c.topics ?? []);
        setYears(c.years ?? []);
        setSourceFiles(c.sourceFiles ?? []);
      }
    })();
  }, []);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (subjectId) params.set('subjectId', subjectId);
      if (topicId) params.set('topicId', topicId);
      if (year) params.set('year', year);
      if (type) params.set('type', type);
      if (marks) params.set('marks', marks);
      if (difficulty) params.set('difficulty', difficulty);
      if (sourceFileId) params.set('sourceFileId', sourceFileId);
      if (status && user.role === 'admin') params.set('status', status);
      if (search.trim()) params.set('search', search.trim());

      const res = await authFetch(`/api/questions?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setItems(data.questions ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [subjectId, topicId, year, type, marks, difficulty, sourceFileId, status, search, user.role]);

  useEffect(() => {
    const t = window.setTimeout(() => void loadQuestions(), 180);
    return () => window.clearTimeout(t);
  }, [loadQuestions]);

  const visibleTopics = subjectId
    ? topics.filter((t) => t.subjectId === Number(subjectId))
    : topics;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Question Bank</h1>
          <p className="text-sm text-slate-600 mt-1">
            Browse verified GATE CS/IT questions across all 11 syllabus subjects.
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500">
          {items.length} question{items.length === 1 ? '' : 's'} shown
        </span>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-md p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by concept, formula, topic, or question text…"
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#1A4F8B]"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 text-xs">
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setTopicId('');
            }}
            className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={topicId}
            onChange={(e) => setTopicId(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
          >
            <option value="">All Topics</option>
            {visibleTopics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
          >
            <option value="">All Types</option>
            <option value="MCQ">MCQ</option>
            <option value="MSQ">MSQ</option>
            <option value="NAT">NAT</option>
          </select>

          <select
            value={marks}
            onChange={(e) => setMarks(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
          >
            <option value="">1 & 2 Marks</option>
            <option value="1">1 Mark</option>
            <option value="2">2 Marks</option>
          </select>

          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
          >
            <option value="">All Levels</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </select>

          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
          >
            <option value="">All Years</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          {user.role === 'admin' ? (
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
            >
              <option value="">All Statuses</option>
              <option value="Approved">Approved</option>
              <option value="Pending">Pending</option>
              <option value="Rejected">Rejected</option>
            </select>
          ) : (
            <select
              value={sourceFileId}
              onChange={(e) => setSourceFileId(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
            >
              <option value="">All Sources</option>
              {sourceFiles.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.fileName}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Results List */}
      <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-200">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading questions…</div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No questions match the selected filters.
          </div>
        ) : (
          items.map((q) => (
            <article key={q.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-semibold text-slate-800">#{q.id}</span>
                  <span>·</span>
                  <span>{q.subjectName}</span>
                  {q.topicName && (
                    <>
                      <span>/</span>
                      <span>{q.topicName}</span>
                    </>
                  )}
                  <span>·</span>
                  <span className="font-mono text-[#1A4F8B] font-semibold">{q.type}</span>
                  <span>·</span>
                  <span className="font-mono">{q.marks}M</span>
                  <span>·</span>
                  <span>{q.difficulty}</span>
                </div>
                <div className="flex items-center gap-2 font-mono">
                  {q.sourceYear && <span>{q.sourceYear}</span>}
                  {user.role === 'admin' && (
                    <span
                      className={
                        q.verificationStatus === 'Approved'
                          ? 'text-emerald-700 font-semibold'
                          : q.verificationStatus === 'Pending'
                            ? 'text-amber-700 font-semibold'
                            : 'text-red-700 font-semibold'
                      }
                    >
                      {q.verificationStatus}
                    </span>
                  )}
                </div>
              </div>

              <MathText text={q.questionText} className="text-sm text-slate-900" />

              {q.images.length > 0 && (
                <div className="flex flex-wrap gap-3">
                  {q.images.map((img) => (
                    <img
                      key={img.id}
                      src={img.imageUrl}
                      alt={img.caption || 'Question diagram'}
                      referrerPolicy="no-referrer"
                      className="max-h-40 border border-slate-200 rounded p-1.5 bg-white"
                    />
                  ))}
                </div>
              )}

              {q.options.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700 pt-1">
                  {q.options.map((o) => (
                    <div key={o.label} className="flex gap-2 bg-slate-50 border border-slate-200 rounded px-3 py-2">
                      <span className="font-mono font-semibold">({o.label})</span>
                      <MathText text={o.text} />
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
};
