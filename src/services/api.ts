import type {
  ApplicationStatus,
  CareerGapQuestionnaireAnswers,
  CareerGapSummary,
  DashboardSummary,
  ExtractedGapSkillCandidate,
  JobAnalysisRecord,
  ProjectCatalogItem,
  ProjectProgressStatus,
  ProjectWithProgress,
  RecommendedProjectMatch,
  ScoringWeights,
  UserProfile,
} from '../types/reentry';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  return data as T;
}

export const api = {
  getDashboard: () =>
    requestJson<{ summary: DashboardSummary; weights: ScoringWeights }>('/api/dashboard'),

  getProfile: () =>
    requestJson<{ profile: UserProfile; completion: number; careerGapSummary: CareerGapSummary }>(
      '/api/profile'
    ),

  saveProfile: (profile: UserProfile) =>
    requestJson<{ profile: UserProfile; completion: number; careerGapSummary: CareerGapSummary }>(
      '/api/profile',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profile }),
      }
    ),

  approveProfile: () =>
    requestJson<{
      profile: UserProfile;
      completion: number;
      careerGapSummary: CareerGapSummary;
      message: string;
    }>('/api/profile/approve', {
      method: 'POST',
    }),

  uploadCvFile: async (file: File) => {
    const formData = new FormData();
    formData.append('cv', file);
    const response = await fetch('/api/profile/upload-cv', {
      method: 'POST',
      body: formData,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || `Upload failed with status ${response.status}`);
    }
    return data as {
      profile: UserProfile;
      completion: number;
      careerGapSummary: CareerGapSummary;
      extractedCharacters: number;
    };
  },

  extractCvText: (text: string, filename = 'pasted_cv.txt') =>
    requestJson<{ profile: UserProfile; completion: number; careerGapSummary: CareerGapSummary }>(
      '/api/profile/extract-text',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, filename }),
      }
    ),

  getCareerGapSummary: () =>
    requestJson<{
      careerGapSummary: CareerGapSummary;
      profile: UserProfile;
      completion: number;
    }>('/api/career-gap/summary'),

  generateGapFollowUps: (answers: CareerGapQuestionnaireAnswers) =>
    requestJson<{
      followUpQuestions: CareerGapQuestionnaireAnswers['followUpQuestions'];
    }>('/api/career-gap/follow-up', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers }),
    }),

  extractGapSkills: (answers: CareerGapQuestionnaireAnswers) =>
    requestJson<{ candidates: ExtractedGapSkillCandidate[] }>('/api/career-gap/extract-skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers }),
    }),

  mergeGapSkills: (
    approvedSkills: ExtractedGapSkillCandidate[],
    answers: CareerGapQuestionnaireAnswers
  ) =>
    requestJson<{
      profile: UserProfile;
      completion: number;
      careerGapSummary: CareerGapSummary;
      addedCount: number;
      updatedCount: number;
      mergedCount: number;
    }>('/api/career-gap/merge-skills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvedSkills, answers }),
    }),

  getWeights: () =>
    requestJson<{ weights: ScoringWeights; defaults: ScoringWeights }>('/api/settings/weights'),

  saveWeights: (weights: ScoringWeights) =>
    requestJson<{ weights: ScoringWeights }>('/api/settings/weights', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weights }),
    }),

  analyzeJob: (payload: {
    rawJobText: string;
    platform: string;
    jobTitle?: string;
    companyName?: string;
    location?: string;
    applicationUrl?: string;
  }) =>
    requestJson<{ analysis: JobAnalysisRecord }>('/api/jobs/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),

  reanalyzeJob: (jobId: string) =>
    requestJson<{ analysis: JobAnalysisRecord }>(`/api/jobs/${encodeURIComponent(jobId)}/reanalyze`, {
      method: 'POST',
    }),

  listJobs: () => requestJson<{ analyses: JobAnalysisRecord[] }>('/api/jobs'),

  updateJobTracker: (
    jobId: string,
    savedToTracker: boolean,
    applicationStatus: ApplicationStatus | null
  ) =>
    requestJson<{ analysis: JobAnalysisRecord }>(`/api/jobs/${encodeURIComponent(jobId)}/tracker`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ savedToTracker, applicationStatus }),
    }),

  deleteJob: (jobId: string) =>
    requestJson<{ deleted: boolean }>(`/api/jobs/${encodeURIComponent(jobId)}`, {
      method: 'DELETE',
    }),

  listProjects: () =>
    requestJson<{ projects: ProjectWithProgress[]; recommended: RecommendedProjectMatch[] }>(
      '/api/projects'
    ),

  updateProjectProgress: (
    projectId: string,
    status: ProjectProgressStatus,
    notes?: string,
    options?: {
      confirmedSkills?: string[];
      evidence?: string;
      addToProfile?: boolean;
    }
  ) =>
    requestJson<{ project: ProjectWithProgress; profile: UserProfile }>(
      `/api/projects/${encodeURIComponent(projectId)}/progress`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          notes,
          confirmedSkills: options?.confirmedSkills,
          evidence: options?.evidence,
          addToProfile: options?.addToProfile,
        }),
      }
    ),

  importProjects: (projects: Partial<ProjectCatalogItem>[]) =>
    requestJson<{ importedCount: number; projects: ProjectWithProgress[] }>('/api/projects/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projects }),
    }),

  getExtensionFiles: () =>
    requestJson<{ files: Array<{ name: string; content: string }>; apiBaseUrl: string }>(
      '/api/extension/files'
    ),
};
