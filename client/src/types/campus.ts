export type DriveStatus = 'DRAFT' | 'OPEN' | 'CLOSED' | 'COMPLETED';
export type RegistrationStatus = 'REGISTERED' | 'SHORTLISTED' | 'REJECTED';
export type SectionType = 'APTITUDE' | 'CS_CORE' | 'CODING';
export type QuestionType = 'MCQ' | 'CODING';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'TIMED_OUT';
export type ProctoringEventType = 'TAB_SWITCH' | 'FULLSCREEN_EXIT' | 'WINDOW_BLUR' | 'PASTE_ATTEMPT';

export interface EligibilityResult {
  eligible: boolean;
  academicallyEligible: boolean;
  reasons: string[];
  checks: {
    cgpa: boolean;
    branch: boolean;
    backlogs: boolean;
    graduationYear: boolean;
    driveOpen: boolean;
    beforeDeadline: boolean;
  };
}

export interface DriveRegistration {
  id: string;
  driveId: string;
  studentId: string;
  status: RegistrationStatus;
  registeredAt: string;
  student?: {
    id: string;
    name: string;
    email: string;
    studentProfile: {
      rollNumber: string | null;
      branch: string;
      cgpa: number;
      activeBacklogs: number;
      graduationYear: number;
    } | null;
  };
}

export interface PlacementDrive {
  id: string;
  companyName: string;
  roleTitle: string;
  description: string;
  packageLpa: number | null;
  minCgpa: number;
  allowedBranches: string[];
  maxBacklogs: number;
  graduationYear: number;
  registrationDeadline: string;
  status: DriveStatus;
  createdById: string;
  registrationCount: number;
  eligibility?: EligibilityResult;
  myRegistration?: DriveRegistration | null;
}

export interface McqOption {
  id: string;
  text: string;
}

export interface TestCase {
  input: string;
  expectedOutput: string;
  isHidden?: boolean;
}

export interface Question {
  id: string;
  sectionId: string | null;
  topic: string;
  difficulty: Difficulty;
  type: QuestionType;
  title: string;
  prompt: string;
  marks: number;
  negativeMarks: number;
  options: McqOption[] | null;
  correctOption?: string | null;
  starterCode: Record<string, string> | null;
  testCases: TestCase[] | null;
  hiddenTestCaseCount?: number;
  timeLimitMs: number;
  orderIndex: number;
}

export interface Section {
  id: string;
  assessmentId: string;
  title: string;
  type: SectionType;
  orderIndex: number;
  durationMinutes: number | null;
  questions: Question[];
}

export interface Assessment {
  id: string;
  driveId: string | null;
  title: string;
  description: string;
  isMock: boolean;
  durationMinutes: number;
  startsAt: string | null;
  endsAt: string | null;
  totalMarks: number;
  isPublished: boolean;
  sectionCount?: number;
  questionCount?: number;
  drive?: { id: string; companyName: string; roleTitle: string; status?: string } | null;
  sections?: Section[];
}

export interface Attempt {
  id: string;
  assessmentId: string;
  studentId: string;
  status: AttemptStatus;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  totalScore: number;
  maxScore: number;
  tabSwitchCount: number;
  assessment?: {
    id: string;
    title: string;
    isMock: boolean;
    durationMinutes: number;
    totalMarks: number;
    drive?: { id: string; companyName: string; roleTitle: string } | null;
  };
}

export interface Submission {
  id: string;
  attemptId: string;
  questionId: string;
  selectedOption: string | null;
  submittedCode: string | null;
  language: string | null;
  passedCases: number;
  totalCases: number;
  score: number;
  isCorrect: boolean;
}

export interface CodeEvaluationSummary {
  language: 'javascript' | 'python';
  passedCases: number;
  totalCases: number;
  allPassed: boolean;
  results: Array<{
    index: number;
    isHidden: boolean;
    input?: string;
    expectedOutput?: string;
    actualOutput?: string;
    passed: boolean;
    error?: string;
    runtimeMs: number;
  }>;
}

export interface AttemptDetailResponse {
  attempt: Attempt;
  serverNow: string;
  assessment: Assessment & { sections: Section[] };
  submissions: Submission[];
  topicBreakdown?: Array<{
    topic: string;
    earned: number;
    possible: number;
    accuracyPct: number;
  }>;
}

export interface StudentAnalyticsResponse {
  summary: {
    totalAttempts: number;
    averagePercentage: number;
    bestPercentage: number;
    mcqAccuracyPct: number;
    codingAccuracyPct: number;
    totalTabSwitches: number;
    eligibleDrivesCount: number;
    registeredDrivesCount: number;
  };
  topicMastery: Array<{
    topic: string;
    earned: number;
    possible: number;
    questionsCount: number;
    accuracyPct: number;
    status: 'STRONG' | 'MODERATE' | 'WEAK';
  }>;
  weakTopics: Array<{
    topic: string;
    accuracyPct: number;
    status: 'STRONG' | 'MODERATE' | 'WEAK';
  }>;
  recentTrend: Array<{
    attemptId: string;
    assessmentId: string;
    assessmentTitle: string;
    isMock: boolean;
    score: number;
    maxScore: number;
    percentage: number;
    cohortPercentile: number;
    tabSwitchCount: number;
    submittedAt: string;
  }>;
}

export interface AssessmentAnalyticsResponse {
  assessment: {
    id: string;
    title: string;
    isMock: boolean;
    totalMarks: number;
    drive?: { id: string; companyName: string; roleTitle: string } | null;
  };
  summary: {
    participantCount: number;
    submittedCount: number;
    inProgressCount: number;
    averagePercentage: number;
    highestPercentage: number;
    medianPercentage: number;
    passRatePct: number;
    flaggedAttemptsCount: number;
  };
  leaderboard: Array<{
    rank: number;
    attemptId: string;
    studentId: string;
    name: string;
    email: string;
    rollNumber: string | null;
    branch: string;
    cgpa: number | null;
    score: number;
    maxScore: number;
    percentage: number;
    percentile: number;
    tabSwitchCount: number;
    status: AttemptStatus;
    submittedAt: string | null;
  }>;
  branchBreakdown: Array<{
    branch: string;
    participants: number;
    averagePercentage: number;
  }>;
  topicStats: Array<{
    topic: string;
    averageAccuracyPct: number;
  }>;
}
