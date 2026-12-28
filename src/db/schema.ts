import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Candidate'),
  photoUrl: text('photo_url'),
  role: text('role').notNull().default('student'), // 'student' | 'admin'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  code: text('code').notNull(),
  section: text('section').notNull(), // 'General Aptitude' | 'Core CS/IT'
  sortOrder: integer('sort_order').notNull().default(0),
});

export const topics = pgTable(
  'topics',
  {
    id: serial('id').primaryKey(),
    subjectId: integer('subject_id')
      .notNull()
      .references(() => subjects.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
  },
  (table) => [uniqueIndex('topics_subject_name_idx').on(table.subjectId, table.name)],
);

export const driveFiles = pgTable(
  'drive_files',
  {
    id: serial('id').primaryKey(),
    fileId: text('file_id').notNull().unique(),
    fileName: text('file_name').notNull(),
    driveUrl: text('drive_url').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSize: integer('file_size').notNull(),
    fileHash: text('file_hash').notNull(),
    folderId: text('folder_id'),
    localStorageName: text('local_storage_name'),
    uploadedByUserId: integer('uploaded_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    uploadedAt: timestamp('uploaded_at').defaultNow().notNull(),
    processingStatus: text('processing_status').notNull().default('QUEUED'),
    // UPLOADING | STORED_IN_DRIVE | QUEUED | ANALYZING | REVIEW_REQUIRED | IMPORTED | FAILED | DUPLICATE | NEEDS_MANUAL_REVIEW
    totalQuestionsDetected: integer('total_questions_detected').notNull().default(0),
    totalQuestionsImported: integer('total_questions_imported').notNull().default(0),
    pageCount: integer('page_count'),
    isScanned: boolean('is_scanned').notNull().default(false),
    sourceYear: integer('source_year'),
    processingError: text('processing_error'),
  },
  (table) => [
    index('drive_files_hash_idx').on(table.fileHash),
    index('drive_files_status_idx').on(table.processingStatus),
  ],
);

export const ingestionJobs = pgTable(
  'ingestion_jobs',
  {
    id: serial('id').primaryKey(),
    driveFileDbId: integer('drive_file_db_id')
      .notNull()
      .references(() => driveFiles.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('QUEUED'), // QUEUED | RUNNING | COMPLETED | FAILED
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    startedAt: timestamp('started_at'),
    completedAt: timestamp('completed_at'),
    errorMessage: text('error_message'),
    extractedSummary: jsonb('extracted_summary'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('ingestion_jobs_file_idx').on(table.driveFileDbId)],
);

export const questions = pgTable(
  'questions',
  {
    id: serial('id').primaryKey(),
    questionText: text('question_text').notNull(),
    section: text('section').notNull(), // 'General Aptitude' | 'Core CS/IT'
    subjectId: integer('subject_id')
      .notNull()
      .references(() => subjects.id),
    topicId: integer('topic_id').references(() => topics.id, { onDelete: 'set null' }),
    type: text('type').notNull(), // 'MCQ' | 'MSQ' | 'NAT'
    marks: integer('marks').notNull().default(1), // 1 | 2
    negativeMarks: numeric('negative_marks', { precision: 6, scale: 4 }).notNull().default('0'),
    correctAnswer: text('correct_answer').notNull().default('UNKNOWN'), // 'A', 'A,C', '42.5', 'UNKNOWN'
    natMin: numeric('nat_min', { precision: 14, scale: 6 }),
    natMax: numeric('nat_max', { precision: 14, scale: 6 }),
    explanation: text('explanation').notNull().default(''),
    formulaOrConcept: text('formula_or_concept').notNull().default(''),
    difficulty: text('difficulty').notNull().default('Medium'), // 'Easy' | 'Medium' | 'Hard'
    collectionType: text('collection_type').notNull().default('Practice'), // 'PYQ' | 'Practice' | 'Custom'
    sourceFileDbId: integer('source_file_db_id').references(() => driveFiles.id, {
      onDelete: 'set null',
    }),
    sourceDriveId: text('source_drive_id'),
    sourcePage: integer('source_page'),
    sourceYear: integer('source_year'),
    questionNumber: text('question_number'),
    confidenceScore: numeric('confidence_score', { precision: 4, scale: 3 }),
    needsReviewFlag: boolean('needs_review_flag').notNull().default(false),
    verificationStatus: text('verification_status').notNull().default('Pending'), // 'Pending' | 'Approved' | 'Rejected'
    contentHash: text('content_hash').notNull().unique(),
    createdByUserId: integer('created_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    verifiedByUserId: integer('verified_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    verifiedAt: timestamp('verified_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('questions_subject_idx').on(table.subjectId),
    index('questions_verification_idx').on(table.verificationStatus),
    index('questions_source_file_idx').on(table.sourceFileDbId),
    index('questions_year_idx').on(table.sourceYear),
  ],
);

export const questionOptions = pgTable(
  'question_options',
  {
    id: serial('id').primaryKey(),
    questionId: integer('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    label: text('label').notNull(), // 'A' | 'B' | 'C' | 'D'
    optionText: text('option_text').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => [uniqueIndex('question_options_q_label_idx').on(table.questionId, table.label)],
);

export const questionImages = pgTable('question_images', {
  id: serial('id').primaryKey(),
  questionId: integer('question_id')
    .notNull()
    .references(() => questions.id, { onDelete: 'cascade' }),
  imageUrl: text('image_url').notNull(),
  caption: text('caption').notNull().default(''),
  pageNumber: integer('page_number'),
  mimeType: text('mime_type').notNull().default('image/svg+xml'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const examinations = pgTable('examinations', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  examType: text('exam_type').notNull().default('CUSTOM_MOCK'), // FULL_GATE | CUSTOM_MOCK | QUICK_EXAM | QUICK_LEARNING
  year: integer('year'),
  durationMinutes: integer('duration_minutes').notNull().default(180),
  totalMarks: numeric('total_marks', { precision: 8, scale: 2 }).notNull().default('100'),
  integrityPolicy: text('integrity_policy').notNull().default('STANDARD'), // STRICT | STANDARD | OFF
  showSolutionsDuringExam: boolean('show_solutions_during_exam').notNull().default(false),
  isPublished: boolean('is_published').notNull().default(true),
  isSystemPreset: boolean('is_system_preset').notNull().default(false),
  createdByUserId: integer('created_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const examinationQuestions = pgTable(
  'examination_questions',
  {
    id: serial('id').primaryKey(),
    examinationId: integer('examination_id')
      .notNull()
      .references(() => examinations.id, { onDelete: 'cascade' }),
    questionId: integer('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    section: text('section').notNull(), // 'General Aptitude' | 'Core CS/IT'
    questionOrder: integer('question_order').notNull(),
    marksOverride: integer('marks_override'),
    negativeMarksOverride: numeric('negative_marks_override', { precision: 6, scale: 4 }),
  },
  (table) => [
    uniqueIndex('exam_questions_exam_q_idx').on(table.examinationId, table.questionId),
    index('exam_questions_order_idx').on(table.examinationId, table.questionOrder),
  ],
);

export const examAttempts = pgTable(
  'exam_attempts',
  {
    id: serial('id').primaryKey(),
    examinationId: integer('examination_id')
      .notNull()
      .references(() => examinations.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    mode: text('mode').notNull().default('EXAM'), // 'EXAM' | 'LEARNING'
    status: text('status').notNull().default('IN_PROGRESS'), // 'IN_PROGRESS' | 'SUBMITTED'
    startedAt: timestamp('started_at').defaultNow().notNull(),
    deadlineAt: timestamp('deadline_at').notNull(),
    submittedAt: timestamp('submitted_at'),
    submissionReason: text('submission_reason'), // MANUAL | TIMEOUT | FULLSCREEN_EXIT | TAB_SWITCH | WINDOW_BLUR | ADMIN_TERMINATED
    violationCount: integer('violation_count').notNull().default(0),
    activeSection: text('active_section').notNull().default('General Aptitude'),
    currentQuestionOrder: integer('current_question_order').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('exam_attempts_user_idx').on(table.userId)],
);

export const attemptResponses = pgTable(
  'attempt_responses',
  {
    id: serial('id').primaryKey(),
    attemptId: integer('attempt_id')
      .notNull()
      .references(() => examAttempts.id, { onDelete: 'cascade' }),
    questionId: integer('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('NOT_VISITED'),
    // NOT_VISITED | NOT_ANSWERED | ANSWERED | MARKED_FOR_REVIEW | ANSWERED_AND_MARKED
    selectedAnswer: text('selected_answer'),
    timeSpentSeconds: integer('time_spent_seconds').notNull().default(0),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('attempt_responses_attempt_q_idx').on(table.attemptId, table.questionId)],
);

export const integrityViolations = pgTable(
  'integrity_violations',
  {
    id: serial('id').primaryKey(),
    attemptId: integer('attempt_id')
      .notNull()
      .references(() => examAttempts.id, { onDelete: 'cascade' }),
    violationType: text('violation_type').notNull(), // FULLSCREEN_EXIT | TAB_SWITCH | WINDOW_BLUR | RELOAD_ATTEMPT | COPY_ATTEMPT
    eventKey: text('event_key').notNull(),
    details: text('details').notNull().default(''),
    occurredAt: timestamp('occurred_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('integrity_violations_event_idx').on(table.attemptId, table.eventKey),
  ],
);

export const examResults = pgTable('exam_results', {
  id: serial('id').primaryKey(),
  attemptId: integer('attempt_id')
    .notNull()
    .unique()
    .references(() => examAttempts.id, { onDelete: 'cascade' }),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  totalMarks: numeric('total_marks', { precision: 8, scale: 2 }).notNull(),
  positiveMarks: numeric('positive_marks', { precision: 8, scale: 2 }).notNull(),
  negativeMarks: numeric('negative_marks', { precision: 8, scale: 2 }).notNull(),
  finalScore: numeric('final_score', { precision: 8, scale: 2 }).notNull(),
  accuracy: numeric('accuracy', { precision: 6, scale: 2 }).notNull(),
  attemptPercentage: numeric('attempt_percentage', { precision: 6, scale: 2 }).notNull(),
  correctCount: integer('correct_count').notNull(),
  incorrectCount: integer('incorrect_count').notNull(),
  unattemptedCount: integer('unattempted_count').notNull(),
  timeTakenSeconds: integer('time_taken_seconds').notNull(),
  breakdownJson: jsonb('breakdown_json').notNull(),
  evaluatedAt: timestamp('evaluated_at').defaultNow().notNull(),
});
