import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCheck,
  ExternalLink,
  Save,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  DriveFileRecord,
  QuestionOption,
  ReviewQuestionRecord,
  SubjectItem,
} from '../lib/types.ts';
import { MathText } from './MathText.tsx';

interface QuestionReviewWorkspaceProps {
  files: DriveFileRecord[];
  selectedFileId: number | null;
  onSelectFileId: (id: number | null) => void;
  onUpdated: () => void;
}

export const QuestionReviewWorkspace: React.FC<QuestionReviewWorkspaceProps> = ({
  files,
  selectedFileId,
  onSelectFileId,
  onUpdated,
}) => {
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<'Pending' | 'Approved' | 'Rejected' | 'ALL'>(
    'Pending',
  );
  const [questions, setQuestions] = useState<ReviewQuestionRecord[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  // Editable form state
  const [questionText, setQuestionText] = useState('');
  const [section, setSection] = useState<'General Aptitude' | 'Core CS/IT'>('Core CS/IT');
  const [subjectId, setSubjectId] = useState<number>(1);
  const [topicName, setTopicName] = useState('');
  const [qType, setQType] = useState<'MCQ' | 'MSQ' | 'NAT'>('MCQ');
  const [marks, setMarks] = useState<number>(1);
  const [options, setOptions] = useState<QuestionOption[]>([]);
  const [correctAnswer, setCorrectAnswer] = useState('UNKNOWN');
  const [natMin, setNatMin] = useState('');
  const [natMax, setNatMax] = useState('');
  const [explanation, setExplanation] = useState('');
  const [formulaOrConcept, setFormulaOrConcept] = useState('');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard'>('Medium');
  const [sourceYear, setSourceYear] = useState('');
  const [sourcePage, setSourcePage] = useState('');

  useEffect(() => {
    (async () => {
      const res = await authFetch('/api/catalog');
      if (res.ok) {
        const json = await res.json();
        setSubjects(json.subjects ?? []);
      }
    })();
  }, []);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedFileId) params.set('fileId', String(selectedFileId));
      params.set('status', statusFilter);
      const res = await authFetch(`/api/admin/review-questions?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setQuestions(data.questions ?? []);
        setSelectedIndex(0);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedFileId, statusFilter]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const current = questions[selectedIndex] ?? null;

  useEffect(() => {
    if (!current) return;
    setQuestionText(current.questionText);
    setSection(current.section);
    setSubjectId(current.subjectId);
    setTopicName(current.topicName ?? '');
    setQType(current.type);
    setMarks(current.marks);
    setOptions(
      current.options.length > 0
        ? current.options
        : [
            { label: 'A', text: '' },
            { label: 'B', text: '' },
            { label: 'C', text: '' },
            { label: 'D', text: '' },
          ],
    );
    setCorrectAnswer(current.correctAnswer);
    setNatMin(current.natMin !== null ? String(current.natMin) : '');
    setNatMax(current.natMax !== null ? String(current.natMax) : '');
    setExplanation(current.explanation);
    setFormulaOrConcept(current.formulaOrConcept);
    setDifficulty(current.difficulty);
    setSourceYear(current.sourceYear !== null ? String(current.sourceYear) : '');
    setSourcePage(current.sourcePage !== null ? String(current.sourcePage) : '');
  }, [current]);

  // Fetch authenticated PDF blob for embedded left-hand preview
  useEffect(() => {
    const fileDbId = current?.sourceFileDbId ?? selectedFileId;
    if (!fileDbId) {
      setPdfBlobUrl(null);
      return;
    }
    let revoked = false;
    let urlToRevoke: string | null = null;
    (async () => {
      try {
        const res = await authFetch(`/api/admin/files/${fileDbId}/pdf`, {}, true);
        if (!res.ok) {
          setPdfBlobUrl(null);
          return;
        }
        const blob = await res.blob();
        urlToRevoke = URL.createObjectURL(blob);
        if (!revoked) setPdfBlobUrl(urlToRevoke);
      } catch {
        if (!revoked) setPdfBlobUrl(null);
      }
    })();
    return () => {
      revoked = true;
      if (urlToRevoke) URL.revokeObjectURL(urlToRevoke);
    };
  }, [current?.sourceFileDbId, selectedFileId]);

  const handleSave = async (nextStatus?: 'Pending' | 'Approved' | 'Rejected') => {
    if (!current) return;
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        questionText,
        section,
        subjectId,
        topicName,
        type: qType,
        marks,
        correctAnswer,
        natMin: qType === 'NAT' && natMin !== '' ? Number(natMin) : null,
        natMax: qType === 'NAT' && natMax !== '' ? Number(natMax) : null,
        explanation,
        formulaOrConcept,
        difficulty,
        sourceYear: sourceYear !== '' ? Number(sourceYear) : null,
        sourcePage: sourcePage !== '' ? Number(sourcePage) : null,
        verificationStatus: nextStatus ?? current.verificationStatus,
        options: qType === 'NAT' ? [] : options,
      };
      const res = await authFetch(`/api/admin/questions/${current.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save question');
      setNotice(
        nextStatus === 'Approved'
          ? 'Question approved and published to the live question bank.'
          : nextStatus === 'Rejected'
            ? 'Question rejected.'
            : 'Changes saved.',
      );
      await loadQueue();
      onUpdated();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleApproveAll = async () => {
    if (!selectedFileId) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await authFetch(`/api/admin/files/${selectedFileId}/approve-all`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk approve failed');
      setNotice(
        `Approved ${data.approved} question(s).${
          data.skipped > 0
            ? ` Skipped ${data.skipped} question(s) with UNKNOWN answer keys.`
            : ''
        }`,
      );
      await loadQueue();
      onUpdated();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Bulk approve failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Workspace Controls */}
      <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={selectedFileId ?? ''}
            onChange={(e) => onSelectFileId(e.target.value ? Number(e.target.value) : null)}
            className="px-3 py-1.5 border border-slate-300 rounded bg-white"
          >
            <option value="">All Source PDFs</option>
            {files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.fileName} ({f.processingStatus})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded">
            {(['Pending', 'Approved', 'Rejected', 'ALL'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded font-medium ${
                  statusFilter === st
                    ? 'bg-white text-[#1A4F8B] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {selectedFileId && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleApproveAll()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#1E7E34] hover:bg-[#19692C] text-white rounded"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Approve All Verified Questions</span>
          </button>
        )}
      </div>

      {notice && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded text-xs text-[#1A4F8B] font-medium">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-md p-10 text-center text-sm text-slate-500">
          Loading review queue…
        </div>
      ) : questions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-md p-10 text-center text-sm text-slate-500">
          No questions in the &ldquo;{statusFilter}&rdquo; queue for this selection. Upload a PDF in the Drive Upload tab to extract questions.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Question Navigation Strip */}
          <div className="bg-white border border-slate-200 rounded-md p-3 flex items-center gap-2 overflow-x-auto">
            {questions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                className={`px-3 py-1.5 text-xs font-mono rounded border shrink-0 transition-colors ${
                  idx === selectedIndex
                    ? 'bg-[#1A4F8B] text-white border-[#1A4F8B] font-semibold'
                    : q.needsReviewFlag || q.correctAnswer === 'UNKNOWN'
                      ? 'bg-amber-50 text-amber-900 border-amber-300'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {q.questionNumber || `Q${idx + 1}`}
                {q.correctAnswer === 'UNKNOWN' ? ' !' : ''}
              </button>
            ))}
          </div>

          {/* Split-Screen PDF Preview (Left) + Structured Editor (Right) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-md overflow-hidden flex flex-col min-h-[600px]">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 truncate">
                  {current?.sourceFileName || 'Source PDF Preview'}
                  {current?.sourcePage ? ` · Page ${current.sourcePage}` : ''}
                </span>
                {current?.sourceDriveUrl && (
                  <a
                    href={current.sourceDriveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#1A4F8B] hover:underline shrink-0"
                  >
                    <span>Open Drive</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <div className="flex-1 bg-slate-100 flex items-center justify-center">
                {pdfBlobUrl ? (
                  <iframe
                    src={`${pdfBlobUrl}${current?.sourcePage ? `#page=${current.sourcePage}` : ''}`}
                    title="Original PDF Preview"
                    className="w-full h-full min-h-[560px]"
                  />
                ) : (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No local PDF preview attached to this question.
                    {current?.sourceDriveUrl && ' Use the Open Drive link above to inspect the source file.'}
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5 space-y-4">
              {current && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 text-xs">
                    <div className="flex items-center gap-2 font-mono">
                      <span className="font-semibold text-slate-900">ID #{current.id}</span>
                      <span>·</span>
                      <span>
                        Confidence:{' '}
                        <strong
                          className={
                            (current.confidenceScore ?? 0) >= 0.8
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }
                        >
                          {current.confidenceScore !== null
                            ? `${Math.round(current.confidenceScore * 100)}%`
                            : 'N/A'}
                        </strong>
                      </span>
                      <span>·</span>
                      <span className="font-semibold">{current.verificationStatus}</span>
                    </div>
                    {(current.needsReviewFlag || current.correctAnswer === 'UNKNOWN') && (
                      <span className="inline-flex items-center gap-1 text-amber-800 font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Needs Verification
                      </span>
                    )}
                  </div>

                  {/* Metadata Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-medium text-slate-600">Section</span>
                      <select
                        value={section}
                        onChange={(e) =>
                          setSection(e.target.value as 'General Aptitude' | 'Core CS/IT')
                        }
                        className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        <option value="General Aptitude">General Aptitude</option>
                        <option value="Core CS/IT">Core CS/IT</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium text-slate-600">Subject</span>
                      <select
                        value={subjectId}
                        onChange={(e) => setSubjectId(Number(e.target.value))}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium text-slate-600">Type</span>
                      <select
                        value={qType}
                        onChange={(e) => setQType(e.target.value as 'MCQ' | 'MSQ' | 'NAT')}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        <option value="MCQ">MCQ</option>
                        <option value="MSQ">MSQ</option>
                        <option value="NAT">NAT</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium text-slate-600">Marks</span>
                      <select
                        value={marks}
                        onChange={(e) => setMarks(Number(e.target.value))}
                        className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        <option value={1}>1 Mark</option>
                        <option value={2}>2 Marks</option>
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <label className="space-y-1 col-span-2">
                      <span className="font-medium text-slate-600">Topic</span>
                      <input
                        type="text"
                        value={topicName}
                        onChange={(e) => setTopicName(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium text-slate-600">Difficulty</span>
                      <select
                        value={difficulty}
                        onChange={(e) =>
                          setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard')
                        }
                        className="w-full px-2 py-1.5 border border-slate-300 rounded bg-white"
                      >
                        <option value="Easy">Easy</option>
                        <option value="Medium">Medium</option>
                        <option value="Hard">Hard</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium text-slate-600">Year / Page</span>
                      <div className="flex gap-1">
                        <input
                          type="number"
                          placeholder="Year"
                          value={sourceYear}
                          onChange={(e) => setSourceYear(e.target.value)}
                          className="w-1/2 px-2 py-1.5 border border-slate-300 rounded font-mono"
                        />
                        <input
                          type="number"
                          placeholder="Pg"
                          value={sourcePage}
                          onChange={(e) => setSourcePage(e.target.value)}
                          className="w-1/2 px-2 py-1.5 border border-slate-300 rounded font-mono"
                        />
                      </div>
                    </label>
                  </div>

                  {/* Question Text + Live LaTeX Preview */}
                  <div className="space-y-1.5 text-xs">
                    <label className="font-medium text-slate-600">
                      Question Text (Markdown + LaTeX)
                    </label>
                    <textarea
                      rows={4}
                      value={questionText}
                      onChange={(e) => setQuestionText(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded font-mono text-xs"
                    />
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded">
                      <MathText text={questionText} className="text-sm" />
                    </div>
                  </div>

                  {/* Options Editor (MCQ / MSQ only) */}
                  {qType !== 'NAT' && (
                    <div className="space-y-2 text-xs">
                      <span className="font-medium text-slate-600">Options</span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {options.map((opt, idx) => (
                          <div key={opt.label} className="flex items-center gap-2">
                            <span className="font-mono font-semibold w-5">{opt.label}</span>
                            <input
                              type="text"
                              value={opt.text}
                              onChange={(e) => {
                                const copy = [...options];
                                copy[idx] = { ...opt, text: e.target.value };
                                setOptions(copy);
                              }}
                              className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Correct Answer & NAT Tolerance */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-medium text-slate-600">
                        Correct Answer {qType === 'MSQ' ? '(e.g. A,C)' : ''}
                      </span>
                      <input
                        type="text"
                        value={correctAnswer}
                        onChange={(e) => setCorrectAnswer(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono font-semibold"
                      />
                    </label>
                    {qType === 'NAT' && (
                      <>
                        <label className="space-y-1">
                          <span className="font-medium text-slate-600">NAT Min</span>
                          <input
                            type="number"
                            step="any"
                            value={natMin}
                            onChange={(e) => setNatMin(e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-medium text-slate-600">NAT Max</span>
                          <input
                            type="number"
                            step="any"
                            value={natMax}
                            onChange={(e) => setNatMax(e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded font-mono"
                          />
                        </label>
                      </>
                    )}
                  </div>

                  {/* Explanation & Formula */}
                  <div className="grid grid-cols-1 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-medium text-slate-600">Step-by-Step Explanation</span>
                      <textarea
                        rows={3}
                        value={explanation}
                        onChange={(e) => setExplanation(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded font-mono text-xs"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-medium text-slate-600">Formula / Core Concept</span>
                      <input
                        type="text"
                        value={formulaOrConcept}
                        onChange={(e) => setFormulaOrConcept(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded"
                      />
                    </label>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave('Rejected')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-red-300 text-red-700 hover:bg-red-50 rounded"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject Question</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave('Approved')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#1E7E34] hover:bg-[#19692C] text-white rounded"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve Question</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
