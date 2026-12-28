import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  FolderOpen,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { authFetch, reconnectGoogleDrive } from '../lib/firebase.ts';
import { formatFileSize, type DriveFileRecord, type UserProfile } from '../lib/types.ts';
import { QuestionReviewWorkspace } from '../components/QuestionReviewWorkspace.tsx';

interface AdminOverviewStats {
  totalPdfs: number;
  totalExtracted: number;
  totalApproved: number;
  pendingReview: number;
  failedJobs: number;
  totalAttempts: number;
}

interface DriveStatus {
  connected: boolean;
  folderId?: string;
  folderName?: string;
  userEmail?: string;
  error?: string;
}

interface DriveBrowseFile {
  id: string;
  name: string;
  size?: string;
  webViewLink?: string;
  modifiedTime?: string;
}

interface AdminUserRow {
  id: number;
  email: string;
  displayName: string;
  photoUrl: string | null;
  role: 'student' | 'admin';
  createdAt: string;
}

interface ApprovedQOption {
  id: number;
  questionText: string;
  subjectName: string;
  section: string;
  type: string;
  marks: number;
}

interface AdminPageProps {
  user: UserProfile;
}

type AdminTab = 'upload' | 'review' | 'exams' | 'users';

export const AdminPage: React.FC<AdminPageProps> = ({ user }) => {
  const [tab, setTab] = useState<AdminTab>('upload');
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [driveStatus, setDriveStatus] = useState<DriveStatus | null>(null);
  const [files, setFiles] = useState<DriveFileRecord[]>([]);
  const [selectedReviewFileId, setSelectedReviewFileId] = useState<number | null>(null);

  const [dragActive, setDragActive] = useState(false);
  const [sourceYearInput, setSourceYearInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [showDriveBrowser, setShowDriveBrowser] = useState(false);
  const [driveBrowseList, setDriveBrowseList] = useState<DriveBrowseFile[]>([]);
  const [browsingDrive, setBrowsingDrive] = useState(false);

  // Mock Exam Builder state
  const [approvedQs, setApprovedQs] = useState<ApprovedQOption[]>([]);
  const [pickedQIds, setPickedQIds] = useState<Set<number>>(new Set());
  const [examTitle, setExamTitle] = useState('');
  const [examDesc, setExamDesc] = useState('');
  const [examDuration, setExamDuration] = useState(60);
  const [examPolicy, setExamPolicy] = useState<'STRICT' | 'STANDARD' | 'OFF'>('STANDARD');
  const [examMsg, setExamMsg] = useState<string | null>(null);

  // User Management state
  const [usersList, setUsersList] = useState<AdminUserRow[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshOverviewAndFiles = useCallback(async () => {
    const [ovRes, fRes, dRes] = await Promise.all([
      authFetch('/api/admin/overview'),
      authFetch('/api/admin/files'),
      authFetch('/api/admin/drive/status', {}, true),
    ]);
    if (ovRes.ok) {
      const json = await ovRes.json();
      setStats(json.stats);
    }
    if (fRes.ok) {
      const json = await fRes.json();
      setFiles(json.files ?? []);
    }
    if (dRes.ok) {
      setDriveStatus(await dRes.json());
    }
  }, []);

  useEffect(() => {
    if (user.role === 'admin') {
      void refreshOverviewAndFiles();
    }
  }, [user.role, refreshOverviewAndFiles]);

  // Poll gently while any file is ANALYZING or QUEUED
  useEffect(() => {
    const hasActiveJob = files.some((f) =>
      ['QUEUED', 'STORED_IN_DRIVE', 'ANALYZING'].includes(f.processingStatus),
    );
    if (!hasActiveJob) return;
    const t = window.setInterval(() => {
      void refreshOverviewAndFiles();
    }, 4000);
    return () => window.clearInterval(t);
  }, [files, refreshOverviewAndFiles]);

  useEffect(() => {
    if (tab === 'exams') {
      void (async () => {
        const res = await authFetch('/api/questions?status=Approved');
        if (res.ok) {
          const data = await res.json();
          setApprovedQs(data.questions ?? []);
        }
      })();
    }
    if (tab === 'users') {
      void (async () => {
        const res = await authFetch('/api/admin/users');
        if (res.ok) {
          const data = await res.json();
          setUsersList(data.users ?? []);
        }
      })();
    }
  }, [tab]);

  if (user.role !== 'admin') {
    return (
      <div className="bg-white border border-slate-200 rounded-md p-10 text-center text-sm text-slate-600">
        Administrator role is required to access PDF ingestion and question bank verification.
      </div>
    );
  }

  const handleReconnectDrive = async () => {
    setUploadError(null);
    try {
      await reconnectGoogleDrive();
      await refreshOverviewAndFiles();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not reconnect Google Drive.');
    }
  };

  const handleUploadFiles = async (fileList: FileList | File[]) => {
    const pdfs = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
    );
    if (pdfs.length === 0) {
      setUploadError('Please select valid PDF files.');
      return;
    }

    setUploading(true);
    setUploadError(null);
    let completed = 0;

    for (const file of pdfs) {
      setUploadProgress(`Uploading ${completed + 1} of ${pdfs.length}: ${file.name}`);
      try {
        const formData = new FormData();
        formData.append('file', file);
        if (sourceYearInput.trim()) formData.append('sourceYear', sourceYearInput.trim());

        const res = await authFetch('/api/admin/files/upload', { method: 'POST', body: formData }, true);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Failed to upload ${file.name}`);
        }
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : `Upload error on ${file.name}`);
      }
      completed += 1;
    }

    setUploading(false);
    setUploadProgress(null);
    await refreshOverviewAndFiles();
  };

  const handleBrowseDrive = async () => {
    setBrowsingDrive(true);
    setShowDriveBrowser(true);
    setUploadError(null);
    try {
      const res = await authFetch('/api/admin/drive/browse', {}, true);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not browse Google Drive');
      setDriveBrowseList(data.files ?? []);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Google Drive browse failed');
    } finally {
      setBrowsingDrive(false);
    }
  };

  const handleImportDrivePdf = async (driveFileId: string) => {
    setUploadError(null);
    const res = await authFetch(
      '/api/admin/files/import-drive',
      { method: 'POST', body: JSON.stringify({ driveFileId }) },
      true,
    );
    const data = await res.json();
    if (!res.ok) {
      setUploadError(data.error || 'Failed to import PDF from Drive');
      return;
    }
    setShowDriveBrowser(false);
    await refreshOverviewAndFiles();
  };

  const handleRetryFile = async (id: number) => {
    await authFetch(`/api/admin/files/${id}/retry`, { method: 'POST' }, true);
    await refreshOverviewAndFiles();
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setExamMsg(null);
    const res = await authFetch('/api/admin/exams', {
      method: 'POST',
      body: JSON.stringify({
        title: examTitle,
        description: examDesc,
        examType: pickedQIds.size >= 60 ? 'FULL_GATE' : 'CUSTOM_MOCK',
        durationMinutes: examDuration,
        integrityPolicy: examPolicy,
        questionIds: Array.from(pickedQIds),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setExamMsg(data.error || 'Failed to create examination');
      return;
    }
    setExamMsg(`Published "${data.exam.title}" with ${pickedQIds.size} approved questions.`);
    setExamTitle('');
    setExamDesc('');
    setPickedQIds(new Set());
  };

  const handleToggleRole = async (row: AdminUserRow) => {
    const nextRole = row.role === 'admin' ? 'student' : 'admin';
    const res = await authFetch(`/api/admin/users/${row.id}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role: nextRole }),
    });
    if (res.ok) {
      setUsersList((prev) =>
        prev.map((u) => (u.id === row.id ? { ...u, role: nextRole } : u)),
      );
    }
  };

  const statusTextColor = (st: string) => {
    switch (st) {
      case 'IMPORTED':
        return 'text-emerald-700 font-semibold';
      case 'REVIEW_REQUIRED':
        return 'text-[#1A4F8B] font-semibold';
      case 'ANALYZING':
      case 'QUEUED':
      case 'STORED_IN_DRIVE':
        return 'text-amber-700 font-semibold';
      case 'FAILED':
      case 'NEEDS_MANUAL_REVIEW':
        return 'text-red-700 font-semibold';
      default:
        return 'text-slate-700';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Admin Console</h1>
          <p className="text-sm text-slate-600 mt-1">
            Google Drive PDF ingestion pipeline, human verification workspace, mock exam builder, and user roles.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-md text-xs">
          {(
            [
              ['upload', 'Drive PDF Ingestion'],
              ['review', 'Question Review'],
              ['exams', 'Exam Builder'],
              ['users', 'Users'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3.5 py-1.5 rounded font-medium transition-colors whitespace-nowrap ${
                tab === key ? 'bg-white text-[#1A4F8B] shadow-sm font-semibold' : 'text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Overview KPIs */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 bg-white border border-slate-200 rounded-md divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4">
            <div className="text-xs text-slate-500">PDFs Uploaded</div>
            <div className="font-mono text-xl font-semibold text-slate-900 mt-1">
              {stats.totalPdfs}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Extracted from PDF</div>
            <div className="font-mono text-xl font-semibold text-slate-900 mt-1">
              {stats.totalExtracted}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Approved Bank</div>
            <div className="font-mono text-xl font-semibold text-emerald-700 mt-1">
              {stats.totalApproved}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Awaiting Review</div>
            <div className="font-mono text-xl font-semibold text-[#1A4F8B] mt-1">
              {stats.pendingReview}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Failed Jobs</div>
            <div className="font-mono text-xl font-semibold text-red-700 mt-1">
              {stats.failedJobs}
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">Exam Attempts</div>
            <div className="font-mono text-xl font-semibold text-slate-900 mt-1">
              {stats.totalAttempts}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: GOOGLE DRIVE PDF UPLOAD & PIPELINE */}
      {tab === 'upload' && (
        <div className="space-y-6">
          {/* Drive Connection Card */}
          <div className="bg-white border border-slate-200 rounded-md p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5 text-sm">
              <div className="font-semibold text-slate-900">
                Google Drive Integration:{' '}
                <span className={driveStatus?.connected ? 'text-emerald-700' : 'text-amber-700'}>
                  {driveStatus?.connected ? 'Connected' : 'Authorization Required'}
                </span>
              </div>
              <p className="text-xs text-slate-600">
                {driveStatus?.connected
                  ? `Target folder: "${driveStatus.folderName}" (${driveStatus.userEmail || user.email})`
                  : driveStatus?.error || 'Reconnect Google Drive to upload or read PDF files.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleBrowseDrive()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 rounded"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Browse Drive PDFs</span>
              </button>
              <button
                type="button"
                onClick={() => void handleReconnectDrive()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#1A4F8B] hover:bg-[#143E70] text-white rounded"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{driveStatus?.connected ? 'Refresh Drive Auth' : 'Connect Google Drive'}</span>
              </button>
            </div>
          </div>

          {/* Drag-and-Drop PDF Uploader */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files?.length) {
                void handleUploadFiles(e.dataTransfer.files);
              }
            }}
            className={`bg-white border-2 border-dashed rounded-md p-8 text-center transition-colors ${
              dragActive ? 'border-[#1A4F8B] bg-[#EBF3FA]' : 'border-slate-300'
            }`}
          >
            <Upload className="w-8 h-8 text-[#1A4F8B] mx-auto mb-3" />
            <h2 className="text-base font-semibold text-slate-900">
              Upload GATE Question Paper PDFs to Google Drive
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Drag and drop one or more PDF files (up to 20 MB each). Files are hashed for duplicate prevention, stored in your Drive folder, and analyzed into structured MCQ/MSQ/NAT drafts for human verification.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
              <input
                type="number"
                placeholder="Optional Year (e.g. 2025)"
                value={sourceYearInput}
                onChange={(e) => setSourceYearInput(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded w-44 font-mono"
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2 text-xs font-semibold bg-[#1A4F8B] hover:bg-[#143E70] disabled:bg-slate-300 text-white rounded"
              >
                {uploading ? 'Uploading…' : 'Select PDF Files'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleUploadFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
            </div>
            {uploadProgress && (
              <p className="text-xs font-mono text-[#1A4F8B] mt-3">{uploadProgress}</p>
            )}
            {uploadError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2 mt-4 inline-block">
                {uploadError}
              </p>
            )}
          </div>

          {/* Ingestion Queue Table */}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">PDF Ingestion Pipeline</h2>
              <button
                type="button"
                onClick={() => void refreshOverviewAndFiles()}
                className="text-xs font-medium text-[#1A4F8B] hover:underline inline-flex items-center gap-1"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
            </div>

            {files.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No PDF files uploaded yet. Upload a GATE paper or browse existing files from your Google Drive.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-4 text-left">File</th>
                      <th className="py-2.5 px-4 text-left">Status</th>
                      <th className="py-2.5 px-4 text-right">Size</th>
                      <th className="py-2.5 px-4 text-right">Detected / Imported</th>
                      <th className="py-2.5 px-4 text-left">Uploaded</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {files.map((f) => (
                      <tr key={f.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <span>{f.fileName}</span>
                            {f.driveUrl && (
                              <a
                                href={f.driveUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#1A4F8B]"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                          {f.processingError && (
                            <div className="text-[11px] text-red-700 mt-0.5 max-w-md">
                              {f.processingError}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-500 font-mono">
                            {f.isScanned ? 'OCR / Scanned · ' : ''}
                            {f.pageCount ? `${f.pageCount} pages · ` : ''}
                            Hash: {f.fileHash.slice(0, 10)}…
                          </div>
                        </td>
                        <td className={`py-3 px-4 font-mono ${statusTextColor(f.processingStatus)}`}>
                          {f.processingStatus}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-600">
                          {formatFileSize(f.fileSize)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono">
                          {f.totalQuestionsDetected} / {f.totalQuestionsImported}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {new Date(f.uploadedAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right space-x-3 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedReviewFileId(f.id);
                              setTab('review');
                            }}
                            className="font-semibold text-[#1A4F8B] hover:underline"
                          >
                            Review
                          </button>
                          {(f.processingStatus === 'FAILED' ||
                            f.processingStatus === 'NEEDS_MANUAL_REVIEW') && (
                            <button
                              type="button"
                              onClick={() => void handleRetryFile(f.id)}
                              className="font-semibold text-amber-700 hover:underline"
                            >
                              Retry
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Drive File Browser Modal */}
          {showDriveBrowser && (
            <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
              <div className="bg-white border border-slate-300 rounded-md max-w-2xl w-full max-h-[80vh] flex flex-col overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Select Existing PDF from Google Drive
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowDriveBrowser(false)}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Close
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
                  {browsingDrive ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Listing PDF files from Google Drive…
                    </div>
                  ) : driveBrowseList.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No PDF files found in your Google Drive.
                    </div>
                  ) : (
                    driveBrowseList.map((df) => (
                      <div
                        key={df.id}
                        className="px-5 py-3 flex items-center justify-between gap-4 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{df.name}</div>
                          <div className="text-slate-500 font-mono">
                            {df.size ? formatFileSize(Number(df.size)) : 'PDF'}
                            {df.modifiedTime
                              ? ` · ${new Date(df.modifiedTime).toLocaleDateString()}`
                              : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleImportDrivePdf(df.id)}
                          className="px-3 py-1.5 font-semibold bg-[#1A4F8B] hover:bg-[#143E70] text-white rounded shrink-0"
                        >
                          Import & Extract
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: HUMAN QUESTION REVIEW WORKSPACE */}
      {tab === 'review' && (
        <QuestionReviewWorkspace
          files={files}
          selectedFileId={selectedReviewFileId}
          onSelectFileId={setSelectedReviewFileId}
          onUpdated={() => void refreshOverviewAndFiles()}
        />
      )}

      {/* TAB 3: MOCK EXAMINATION BUILDER */}
      {tab === 'exams' && (
        <form
          onSubmit={handleCreateExam}
          className="bg-white border border-slate-200 rounded-md p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <label className="space-y-1 sm:col-span-2">
              <span className="font-semibold text-slate-700">Examination Title</span>
              <input
                required
                type="text"
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                placeholder="e.g. GATE CS Full Mock Paper 02"
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Duration (Minutes)</span>
              <input
                type="number"
                min={10}
                max={240}
                value={examDuration}
                onChange={(e) => setExamDuration(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700">Integrity Policy</span>
              <select
                value={examPolicy}
                onChange={(e) => setExamPolicy(e.target.value as 'STRICT' | 'STANDARD' | 'OFF')}
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm bg-white"
              >
                <option value="STRICT">STRICT (Submit on 1st exit)</option>
                <option value="STANDARD">STANDARD (Warn once, submit on 2nd)</option>
                <option value="OFF">OFF (Practice only)</option>
              </select>
            </label>
            <label className="space-y-1 sm:col-span-4">
              <span className="font-semibold text-slate-700">Description</span>
              <input
                type="text"
                value={examDesc}
                onChange={(e) => setExamDesc(e.target.value)}
                placeholder="Optional examination syllabus description"
                className="w-full px-3 py-2 border border-slate-300 rounded text-sm"
              />
            </label>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Select Approved Questions ({pickedQIds.size} selected)
              </span>
              <div className="space-x-3">
                <button
                  type="button"
                  onClick={() => setPickedQIds(new Set(approvedQs.map((q) => q.id)))}
                  className="text-[#1A4F8B] hover:underline font-medium"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setPickedQIds(new Set())}
                  className="text-slate-600 hover:underline font-medium"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto border border-slate-200 rounded divide-y divide-slate-200 text-xs">
              {approvedQs.map((q) => {
                const checked = pickedQIds.has(q.id);
                return (
                  <label
                    key={q.id}
                    className={`flex items-start gap-3 px-4 py-2.5 cursor-pointer ${
                      checked ? 'bg-[#EBF3FA]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const next = new Set(pickedQIds);
                        if (next.has(q.id)) next.delete(q.id);
                        else next.add(q.id);
                        setPickedQIds(next);
                      }}
                      className="mt-0.5 h-3.5 w-3.5 rounded text-[#1A4F8B]"
                    />
                    <span className="font-mono text-slate-500 shrink-0">#{q.id}</span>
                    <span className="font-mono text-[#1A4F8B] shrink-0">
                      {q.type} · {q.marks}M
                    </span>
                    <span className="truncate text-slate-800 flex-1">{q.questionText}</span>
                    <span className="text-slate-500 shrink-0 hidden sm:inline">{q.subjectName}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {examMsg && (
            <div className="p-3 bg-blue-50 border border-blue-200 rounded text-xs text-[#1A4F8B]">
              {examMsg}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={pickedQIds.size === 0 || !examTitle.trim()}
              className="px-5 py-2 text-xs font-semibold bg-[#1A4F8B] hover:bg-[#143E70] disabled:bg-slate-300 text-white rounded"
            >
              Publish Mock Examination
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: USER MANAGEMENT */}
      {tab === 'users' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">Registered Users</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 text-left">Name</th>
                  <th className="py-2.5 px-4 text-left">Email</th>
                  <th className="py-2.5 px-4 text-left">Role</th>
                  <th className="py-2.5 px-4 text-left">Joined</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {usersList.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{u.displayName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{u.email}</td>
                    <td className="py-2.5 px-4 font-mono uppercase">{u.role}</td>
                    <td className="py-2.5 px-4 text-slate-500">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {u.id !== user.id && (
                        <button
                          type="button"
                          onClick={() => void handleToggleRole(u)}
                          className="font-semibold text-[#1A4F8B] hover:underline"
                        >
                          Switch to {u.role === 'admin' ? 'Student' : 'Admin'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
