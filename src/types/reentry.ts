export type SkillCategory =
  | 'technical'
  | 'domain'
  | 'tools'
  | 'soft'
  | 'communication'
  | 'leadership'
  | 'analytical'
  | 'transferable';

export type SkillProvenance = 'explicit' | 'inferred' | 'project_acquired' | 'career_gap' | 'educational';

export type SkillGroup = 'professional' | 'educational' | 'career_break' | 'transferable';

export type SkillVerificationType = 'demonstrated' | 'learning_based' | 'potential';

export type SkillConfidence = 'high' | 'medium' | 'low';

export interface SkillSourceEntry {
  sourceType: 'cv' | 'education' | 'career_gap' | 'project' | 'manual';
  label: string;
  evidence: string;
}

export interface ProfileSkill {
  id: string;
  name: string;
  category: SkillCategory;
  provenance: SkillProvenance;
  evidence: string;
  description?: string;
  skillGroup?: SkillGroup;
  skillType?: SkillVerificationType;
  confidence?: SkillConfidence;
  sources?: SkillSourceEntry[];
}

export interface EducationItem {
  degree: string;
  institution: string;
  field: string;
  year: string;
  startDate?: string;
  endDate?: string;
}

export interface ExperienceItem {
  role: string;
  organization: string;
  duration: string;
  startDate?: string;
  endDate?: string;
  type: 'work' | 'internship' | 'freelance' | 'volunteering' | 'business';
  highlights: string[];
}

export interface CertificationItem {
  name: string;
  issuer: string;
  year: string;
}

export interface CvProjectItem {
  title: string;
  description: string;
  technologies: string[];
}

export interface EmploymentPeriod {
  role: string;
  organization: string;
  startDate: string;
  endDate: string;
  startLabel: string;
  endLabel: string;
  type: ExperienceItem['type'];
}

export interface CareerGapPeriod {
  id: string;
  startDate: string;
  endDate: string;
  startLabel: string;
  endLabel: string;
  durationMonths: number;
  durationText: string;
  isOngoing: boolean;
  classification: 'career_break' | 'productive_overlap';
  overlapNote?: string;
}

export interface CareerGapSummary {
  hasSufficientDates: boolean;
  needsTimelineVerification: boolean;
  timelineMessage: string;
  employmentPeriods: EmploymentPeriod[];
  lastEmploymentEndDate: string | null;
  lastEmploymentEndLabel: string | null;
  gaps: CareerGapPeriod[];
  totalGapMonths: number;
  totalGapText: string;
  hasCareerBreak: boolean;
  bannerMessage: string;
}

export interface CareerGapQuestionnaireAnswers {
  selectedActivities: string[];
  activitiesDescription: string;
  toolsAndMethods: string;
  learningAndProjects: string;
  followUpQuestions: Array<{
    id: string;
    question: string;
    rationale: string;
    answer: string;
    skipped: boolean;
  }>;
  updatedAt?: string;
}

export interface ExtractedGapSkillCandidate {
  id: string;
  name: string;
  category: SkillCategory;
  skillGroup: SkillGroup;
  description: string;
  source: 'career_gap' | 'education';
  skillType: SkillVerificationType;
  confidence: SkillConfidence;
  evidence: string;
  approved: boolean;
}

export interface UserProfile {
  fullName: string;
  headline: string;
  summary: string;
  cvFilename: string | null;
  cvUploadedAt: string | null;
  skills: ProfileSkill[];
  education: EducationItem[];
  experience: ExperienceItem[];
  certifications: CertificationItem[];
  projects: CvProjectItem[];
  profileApproved?: boolean;
  profileApprovedAt?: string | null;
  gapQuestionnaire?: CareerGapQuestionnaireAnswers | null;
  gapAnalysisCompleted?: boolean;
}

export interface ScoringWeights {
  technical: number;
  domain: number;
  experience: number;
  education: number;
  softSkills: number;
}

export interface JobDescriptionExtracted {
  jobTitle: string;
  companyName: string;
  platform: string;
  location: string;
  mandatorySkills: string[];
  preferredSkills: string[];
  educationalQualifications: string[];
  requiredExperience: string;
  responsibilities: string[];
  otherEligibility: string[];
}

export interface MatchedSkillDetail {
  skill: string;
  requirementLevel: 'mandatory' | 'preferred';
  userEvidence: string;
  provenance: SkillProvenance;
}

export interface RelatedSkillDetail {
  skill: string;
  requirementLevel: 'mandatory' | 'preferred';
  relatedUserSkill: string;
  transferabilityNote: string;
}

export interface PartialSkillDetail {
  skill: string;
  requirementLevel: 'mandatory' | 'preferred';
  relatedUserSkill: string;
  gapNote: string;
}

export interface NotDemonstratedSkillDetail {
  skill: string;
  requirementLevel: 'mandatory' | 'preferred';
  statusLabel: 'Not demonstrated';
  importanceNote: string;
}

export interface DimensionBreakdown {
  technical: { score: number; weight: number; rationale: string };
  domain: { score: number; weight: number; rationale: string };
  experience: { score: number; weight: number; rationale: string };
  education: { score: number; weight: number; rationale: string };
  softSkills: { score: number; weight: number; rationale: string };
}

export interface ProjectResource {
  title: string;
  url: string;
  type: 'Documentation' | 'Guide' | 'Dataset' | 'Tutorial';
}

export interface ProjectCatalogItem {
  id: string;
  title: string;
  category: string;
  description: string;
  skillsCovered: string[];
  tools: string[];
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedTime: string;
  instructions: string[];
  learningResources: ProjectResource[];
  expectedOutcomes: string[];
  source: 'curated' | 'custom';
}

export type ProjectProgressStatus = 'not_started' | 'in_progress' | 'completed';

export interface ProjectWithProgress extends ProjectCatalogItem {
  status: ProjectProgressStatus;
  startedAt: string | null;
  completedAt: string | null;
  notes: string;
}

export interface RecommendedProjectMatch {
  project: ProjectCatalogItem;
  matchedMissingSkills: string[];
  matchedPartialSkills: string[];
  newlyCoveredCount: number;
  relevanceScore: number;
  userStatus: ProjectProgressStatus;
}

export type ApplicationStatus = 'saved' | 'applying' | 'applied' | 'interviewing';

export interface JobAnalysisRecord {
  id: string;
  platform: string;
  jobTitle: string;
  companyName: string;
  applicationUrl: string;
  analyzedAt: string;
  matchScore: number;
  previousMatchScore?: number | null;
  reanalyzedAt?: string | null;
  statusLabel: 'HIGH COMPATIBILITY' | 'MODERATE COMPATIBILITY' | 'BUILDING READINESS';
  recommendationCase: 'APPLY_NOW' | 'UPSKILL_PROJECTS';
  recommendedAction: string;
  headlineMessage: string;
  gapEquityNotice: string;
  relevantExperienceSummary?: string;
  strengtheningSkills?: string[];
  extractedJob: JobDescriptionExtracted;
  breakdown: DimensionBreakdown;
  matchedSkills: MatchedSkillDetail[];
  relatedSkills?: RelatedSkillDetail[];
  partialSkills: PartialSkillDetail[];
  notDemonstratedSkills: NotDemonstratedSkillDetail[];
  recommendedProjects: RecommendedProjectMatch[];
  savedToTracker: boolean;
  applicationStatus: ApplicationStatus | null;
  weightsUsed: ScoringWeights;
}

export interface DashboardSummary {
  profileCompletion: number;
  profileApproved: boolean;
  hasCv: boolean;
  careerGapSummary: CareerGapSummary;
  gapAnalysisCompleted: boolean;
  totalExtractedSkills: number;
  explicitSkillsCount: number;
  inferredSkillsCount: number;
  acquiredSkillsCount: number;
  careerBreakSkillsCount: number;
  jobsAnalyzedCount: number;
  highMatchCount: number;
  uniqueSkillGapsCount: number;
  topSkillGaps: { skill: string; count: number; mandatoryCount: number }[];
  projectsInProgressCount: number;
  projectsCompletedCount: number;
  recommendedProjects: RecommendedProjectMatch[];
  recentAnalyses: JobAnalysisRecord[];
}
