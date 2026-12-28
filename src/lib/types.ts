export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  role: 'student' | 'admin';
}

export interface SubjectItem {
  id: number;
  name: string;
  code: string;
  section: string;
  sortOrder: number;
}

export interface TopicItem {
  id: number;
  subjectId: number;
  name: string;
}

export interface ExamSummary {
  id: number;
  title: string;
  description: string;
  examType: string;
  year: number | null;
  durationMinutes: number;
  totalMarks: string;
  integrityPolicy: 'STRICT' | 'STANDARD' | 'OFF';
  showSolutionsDuringExam: boolean;
  questionCount: number;
  gaCount: number;
  coreCount: number;
  gaMarks: number;
  coreMarks: number;
  mcqCount: number;
  msqCount: number;
  natCount: number;
}

export interface QuestionOption {
  label: string;
  text: string;
}

export interface QuestionImage {
  id: number;
  imageUrl: string;
  caption: string;
  pageNumber: number | null;
}

export interface ExamQuestion {
  questionOrder: number;
  section: string;
  id: number;
  questionText: string;
  type: 'MCQ' | 'MSQ' | 'NAT';
  marks: number;
  negativeMarks: number;
  subjectName: string;
  topicName: string;
  difficulty: string;
  options: QuestionOption[];
  images: QuestionImage[];
}

export type ResponseStatus =
  | 'NOT_VISITED'
  | 'NOT_ANSWERED'
  | 'ANSWERED'
  | 'MARKED_FOR_REVIEW'
  | 'ANSWERED_AND_MARKED';

export interface AttemptResponseItem {
  questionId: number;
  status: ResponseStatus;
  selectedAnswer: string | null;
  timeSpentSeconds: number;
}

export interface BreakdownBucket {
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
  subject?: string;
  topic?: string;
}

export interface DriveFileRecord {
  id: number;
  fileId: string;
  fileName: string;
  driveUrl: string;
  mimeType: string;
  fileSize: number;
  fileHash: string;
  folderId: string | null;
  uploadedAt: string;
  processingStatus: string;
  totalQuestionsDetected: number;
  totalQuestionsImported: number;
  pageCount: number | null;
  isScanned: boolean;
  sourceYear: number | null;
  processingError: string | null;
  hasLocalPreview: boolean;
}

export interface ReviewQuestionRecord {
  id: number;
  questionText: string;
  section: 'General Aptitude' | 'Core CS/IT';
  subjectId: number;
  subjectName: string;
  topicId: number | null;
  topicName: string | null;
  type: 'MCQ' | 'MSQ' | 'NAT';
  marks: number;
  negativeMarks: number;
  correctAnswer: string;
  natMin: number | null;
  natMax: number | null;
  explanation: string;
  formulaOrConcept: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  sourceFileDbId: number | null;
  sourceFileName: string | null;
  sourceDriveUrl: string | null;
  sourcePage: number | null;
  sourceYear: number | null;
  questionNumber: string | null;
  confidenceScore: number | null;
  needsReviewFlag: boolean;
  verificationStatus: 'Pending' | 'Approved' | 'Rejected';
  options: QuestionOption[];
  images: QuestionImage[];
}

export function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatSubmissionReason(reason: string | null | undefined): string {
  switch (reason) {
    case 'MANUAL':
      return 'Submitted Manually';
    case 'TIMEOUT':
      return 'Auto-Submitted (Time Expired)';
    case 'FULLSCREEN_EXIT':
      return 'Auto-Submitted (Full-Screen Exited)';
    case 'TAB_SWITCH':
      return 'Auto-Submitted (Browser Tab Switched)';
    case 'WINDOW_BLUR':
      return 'Auto-Submitted (Window Focus Lost)';
    case 'ADMIN_TERMINATED':
      return 'Terminated by Administrator';
    default:
      return 'Completed';
  }
}
