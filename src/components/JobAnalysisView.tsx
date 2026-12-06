import { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Globe,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  ApplicationStatus,
  JobAnalysisRecord,
  ScoringWeights,
  UserProfile,
} from '../types/reentry';
import { api } from '../services/api';
import { PORTAL_JOB_SAMPLES } from '../data/portalSamples';

interface JobAnalysisViewProps {
  profile: UserProfile;
  weights: ScoringWeights;
  analyses: JobAnalysisRecord[];
  selectedAnalysis: JobAnalysisRecord | null;
  onSelectAnalysis: (analysis: JobAnalysisRecord | null) => void;
  onWeightsUpdated: (weights: ScoringWeights) => void;
  onAnalysisCreated: (analysis: JobAnalysisRecord) => Promise<void>;
  onAnalysisMutated: () => Promise<void>;
  onOpenProject: (projectId: string) => void;
  onGoToProfile: () => void;
}

function safeExternalUrl(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // ignore invalid
  }
  return '';
}

export function JobAnalysisView({
  profile,
  weights,
  analyses,
  selectedAnalysis,
  onSelectAnalysis,
  onWeightsUpdated,
  onAnalysisCreated,
  onAnalysisMutated,
  onOpenProject,
  onGoToProfile,
}: JobAnalysisViewProps) {
  const [inputMode, setInputMode] = useState<'simulator' | 'paste'>('simulator');
  const [selectedSampleId, setSelectedSampleId] = useState(PORTAL_JOB_SAMPLES[0].id);

  // Manual paste form state
  const [platform, setPlatform] = useState('LinkedIn Jobs');
  const [jobTitle, setJobTitle] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [applicationUrl, setApplicationUrl] = useState('');
  const [rawJobText, setRawJobText] = useState('');

  // Scoring weights drawer state
  const [showWeights, setShowWeights] = useState(false);
  const [weightDraft, setWeightDraft] = useState<ScoringWeights>(weights);
  const [savingWeights, setSavingWeights] = useState(false);
  const [weightFeedback, setWeightFeedback] = useState<string | null>(null);

  // Execution state
  const [analyzing, setAnalyzing] = useState(false);
  const [reanalyzingId, setReanalyzingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [trackerBusy, setTrackerBusy] = useState(false);

  const activeSample =
    PORTAL_JOB_SAMPLES.find((s) => s.id === selectedSampleId) ?? PORTAL_JOB_SAMPLES[0];

  const hasProfileSkills = profile.skills.length > 0 || profile.experience.length > 0;
  const weightTotal =
    weightDraft.technical +
    weightDraft.domain +
    weightDraft.experience +
    weightDraft.education +
    weightDraft.softSkills;

  async function handleSaveWeights() {
    setWeightFeedback(null);
    if (weightTotal !== 100) {
      setWeightFeedback(`Weights must add up to 100% (currently ${weightTotal}%).`);
      return;
    }
    setSavingWeights(true);
    try {
      const res = await api.saveWeights(weightDraft);
      onWeightsUpdated(res.weights);
      setWeightFeedback('Scoring weights saved for all future analyses.');
    } catch (err) {
      setWeightFeedback(err instanceof Error ? err.message : 'Failed to save weights.');
    } finally {
      setSavingWeights(false);
    }
  }

  function handleResetDefaultWeights() {
    setWeightDraft({
      technical: 40,
      domain: 20,
      experience: 20,
      education: 10,
      softSkills: 10,
    });
    setWeightFeedback(null);
  }

  async function runAnalysis(payload: {
    rawJobText: string;
    platform: string;
    jobTitle?: string;
    companyName?: string;
    location?: string;
    applicationUrl?: string;
  }) {
    setErrorMsg(null);
    setAnalyzing(true);
    try {
      const res = await api.analyzeJob(payload);
      await onAnalysisCreated(res.analysis);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Job compatibility analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleToggleTracker(analysis: JobAnalysisRecord, nextStatus?: ApplicationStatus) {
    setTrackerBusy(true);
    try {
      const nextSaved = nextStatus ? true : !analysis.savedToTracker;
      const status = nextSaved ? nextStatus ?? analysis.applicationStatus ?? 'saved' : null;
      const res = await api.updateJobTracker(analysis.id, nextSaved, status);
      onSelectAnalysis(res.analysis);
      await onAnalysisMutated();
    } finally {
      setTrackerBusy(false);
    }
  }

  async function handleReanalyzeJob(jobId: string) {
    setErrorMsg(null);
    setReanalyzingId(jobId);
    try {
      const res = await api.reanalyzeJob(jobId);
      onSelectAnalysis(res.analysis);
      await onAnalysisMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Job re-analysis failed.');
    } finally {
      setReanalyzingId(null);
    }
  }

  async function handleDeleteAnalysis(jobId: string) {
    await api.deleteJob(jobId);
    if (selectedAnalysis?.id === jobId) {
      onSelectAnalysis(null);
    }
    await onAnalysisMutated();
  }

  const activeReport = selectedAnalysis ?? analyses[0] ?? null;

  return (
    <div className="space-y-8">
      {/* Missing CV warning */}
      {!hasProfileSkills && (
        <section className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Upload your CV before running job matching
              </p>
              <p className="mt-0.5 text-xs text-slate-700">
                ReEntry AI computes every match percentage from your actual CV profile—no fabricated scores.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToProfile}
            className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Go to My Profile
          </button>
        </section>
      )}

      {/* Top Mode Bar + Weight Configuration Trigger */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setInputMode('simulator')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                inputMode === 'simulator'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Browser Extension Portal Simulator
            </button>
            <button
              type="button"
              onClick={() => setInputMode('paste')}
              className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                inputMode === 'paste'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Paste Any Job Description
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setWeightDraft(weights);
              setShowWeights((v) => !v);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
            Scoring Weights ({weights.technical}/{weights.domain}/{weights.experience}/
            {weights.education}/{weights.softSkills})
          </button>
        </div>

        {/* Configurable Weighted Scoring Panel */}
        {showWeights && (
          <div className="border-b border-slate-200 bg-slate-50 px-6 py-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Configurable Match Scoring Weights
                </h3>
                <p className="text-xs text-slate-500">
                  Customize how each competency dimension contributes to your overall job match score (must total 100%)
                </p>
              </div>
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  weightTotal === 100 ? 'text-green-700' : 'text-red-700'
                }`}
              >
                Total: {weightTotal}%
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {(
                [
                  { key: 'technical', label: 'Technical Skills' },
                  { key: 'domain', label: 'Domain Knowledge' },
                  { key: 'experience', label: 'Experience & Projects' },
                  { key: 'education', label: 'Education' },
                  { key: 'softSkills', label: 'Soft Skills' },
                ] as const
              ).map((item) => (
                <div key={item.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor={`weight-${item.key}`} className="font-medium text-slate-700">
                      {item.label}
                    </label>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {weightDraft[item.key]}%
                    </span>
                  </div>
                  <input
                    id={`weight-${item.key}`}
                    type="range"
                    min={0}
                    max={70}
                    step={5}
                    value={weightDraft[item.key]}
                    onChange={(e) =>
                      setWeightDraft({ ...weightDraft, [item.key]: Number(e.target.value) })
                    }
                    className="w-full accent-teal-700"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-slate-600">
                {weightFeedback ?? 'Default formula: 40% Technical · 20% Domain · 20% Experience · 10% Education · 10% Soft Skills'}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetDefaultWeights}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Reset Defaults
                </button>
                <button
                  type="button"
                  disabled={savingWeights || weightTotal !== 100}
                  onClick={handleSaveWeights}
                  className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  {savingWeights ? 'Saving...' : 'Save Weights'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mode 1: Interactive Browser Extension Portal Simulator */}
        {inputMode === 'simulator' ? (
          <div className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Test Live Job Detection Across Supported Portals
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Switch between LinkedIn Jobs, Naukri.com, and Indeed listings and run the real AI
                  matching engine against your uploaded CV
                </p>
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                {PORTAL_JOB_SAMPLES.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => setSelectedSampleId(sample.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedSampleId === sample.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sample.platform}
                  </button>
                ))}
              </div>
            </div>

            {/* Simulated Browser Viewport */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              {/* Browser Address Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5">
                <div className="flex items-center gap-2 min-w-0 text-xs text-slate-600">
                  <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate font-mono">{activeSample.portalUrl}</span>
                </div>
                <button
                  type="button"
                  disabled={analyzing || !hasProfileSkills}
                  onClick={() =>
                    runAnalysis({
                      rawJobText: activeSample.description,
                      platform: activeSample.platform,
                      jobTitle: activeSample.jobTitle,
                      companyName: activeSample.companyName,
                      location: activeSample.location,
                      applicationUrl: activeSample.portalUrl,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {analyzing ? 'Evaluating with Gemini AI...' : 'Run ReEntry AI Extension Match'}
                </button>
              </div>

              {/* Job Listing Preview Body */}
              <div className="p-5 bg-white">
                <p className="text-xs text-slate-500">
                  {activeSample.platform} · {activeSample.employmentType} · {activeSample.postedLabel}
                </p>
                <h3 className="mt-1 text-lg font-semibold text-slate-900">
                  {activeSample.jobTitle}
                </h3>
                <p className="text-sm text-slate-600">
                  {activeSample.companyName} · {activeSample.location}
                </p>
                <pre className="mt-4 max-h-56 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700 border-t border-slate-100 pt-4">
                  {activeSample.description}
                </pre>
              </div>
            </div>
          </div>
        ) : (
          /* Mode 2: Paste Any Job Posting */
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAnalysis({
                rawJobText,
                platform,
                jobTitle,
                companyName,
                applicationUrl,
              });
            }}
            className="p-6 space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              <div>
                <label htmlFor="job-platform" className="block text-xs font-medium text-slate-700">
                  Job Portal
                </label>
                <select
                  id="job-platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                >
                  <option value="LinkedIn Jobs">LinkedIn Jobs</option>
                  <option value="Naukri.com">Naukri.com</option>
                  <option value="Indeed">Indeed</option>
                  <option value="Other Job Portal">Other Job Portal</option>
                </select>
              </div>
              <div>
                <label htmlFor="job-title" className="block text-xs font-medium text-slate-700">
                  Job Title (optional — auto-detected)
                </label>
                <input
                  id="job-title"
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Data Analyst"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="job-company" className="block text-xs font-medium text-slate-700">
                  Company (optional)
                </label>
                <input
                  id="job-company"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="e.g. Acme Analytics"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="job-url" className="block text-xs font-medium text-slate-700">
                  Original Application URL
                </label>
                <input
                  id="job-url"
                  type="url"
                  value={applicationUrl}
                  onChange={(e) => setApplicationUrl(e.target.value)}
                  placeholder="https://www.linkedin.com/jobs/view/..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="job-desc-text" className="block text-xs font-medium text-slate-700">
                Full Job Description
              </label>
              <textarea
                id="job-desc-text"
                rows={6}
                required
                value={rawJobText}
                onChange={(e) => setRawJobText(e.target.value)}
                placeholder="Paste the complete job description including responsibilities, required skills, preferred qualifications, and education..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <p className="text-xs text-slate-500">
                ReEntry AI separates mandatory vs preferred skills and evaluates match score purely on competencies.
              </p>
              <button
                type="submit"
                disabled={analyzing || !hasProfileSkills || rawJobText.trim().length < 50}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {analyzing ? 'Analysing Job Match...' : 'Run AI Match Analysis'}
              </button>
            </div>
          </form>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mx-6 mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {errorMsg}
          </div>
        )}
      </section>

      {/* Active Job Matchability Dashboard Report */}
      {activeReport && (
        <section className="space-y-6">
          {/* Decision Banner (CASE 1 >75% Green vs CASE 2 <=75% Amber) */}
          <div
            className={`rounded-xl border p-6 ${
              activeReport.matchScore > 75
                ? 'border-green-200 bg-green-50/70'
                : 'border-amber-200 bg-amber-50/70'
            }`}
          >
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-600">
                  {activeReport.platform} · {activeReport.companyName} ·{' '}
                  {activeReport.extractedJob.location}
                </p>
                <h2 className="text-xl font-semibold text-slate-900">{activeReport.jobTitle}</h2>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 pt-1">
                  <span
                    className={`font-mono text-2xl font-bold tabular-nums ${
                      activeReport.matchScore > 75 ? 'text-green-800' : 'text-amber-800'
                    }`}
                  >
                    JOB MATCH: {activeReport.matchScore}%
                  </span>
                  {activeReport.previousMatchScore != null && (
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        activeReport.matchScore >= activeReport.previousMatchScore
                          ? 'text-teal-800'
                          : 'text-slate-600'
                      }`}
                    >
                      Previous: {activeReport.previousMatchScore}% → Now: {activeReport.matchScore}% (
                      {activeReport.matchScore - activeReport.previousMatchScore >= 0 ? '+' : ''}
                      {activeReport.matchScore - activeReport.previousMatchScore}%)
                    </span>
                  )}
                  <span className="text-xs font-semibold tracking-wide text-slate-700">
                    Status: {activeReport.statusLabel}
                  </span>
                  <span className="text-xs font-semibold text-slate-700">
                    Recommended Action: {activeReport.recommendedAction}
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-900">{activeReport.headlineMessage}</p>
                {activeReport.matchScore > 75 && activeReport.relevantExperienceSummary && (
                  <p className="text-xs text-slate-700">
                    <strong className="font-semibold text-slate-900">Relevant Experience: </strong>
                    {activeReport.relevantExperienceSummary}
                  </p>
                )}
                {activeReport.matchScore > 75 &&
                  activeReport.strengtheningSkills &&
                  activeReport.strengtheningSkills.length > 0 && (
                    <p className="text-xs text-green-900">
                      <strong className="font-semibold">Skills strengthening your application: </strong>
                      {activeReport.strengtheningSkills.join(' · ')}
                    </p>
                  )}
                <p className="text-xs text-slate-600">{activeReport.gapEquityNotice}</p>
              </div>

              {/* Action Controls — Never Auto-Submits */}
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {activeReport.matchScore > 75 && safeExternalUrl(activeReport.applicationUrl) && (
                  <a
                    href={safeExternalUrl(activeReport.applicationUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-800 whitespace-nowrap"
                  >
                    APPLY NOW
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}

                <button
                  type="button"
                  disabled={reanalyzingId === activeReport.id}
                  onClick={() => handleReanalyzeJob(activeReport.id)}
                  className="inline-flex items-center gap-2 rounded-lg border border-teal-700 bg-white px-3.5 py-2.5 text-xs font-medium text-teal-800 hover:bg-teal-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  {reanalyzingId === activeReport.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  {reanalyzingId === activeReport.id
                    ? 'Re-analysing...'
                    : 'Re-analyse with Updated Profile'}
                </button>

                <button
                  type="button"
                  disabled={trackerBusy}
                  onClick={() => handleToggleTracker(activeReport)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                >
                  {activeReport.savedToTracker ? (
                    <BookmarkCheck className="h-4 w-4 text-teal-700" />
                  ) : (
                    <Bookmark className="h-4 w-4 text-slate-500" />
                  )}
                  {activeReport.savedToTracker ? 'Saved in Tracker' : 'Save to Tracker'}
                </button>

                {activeReport.savedToTracker && (
                  <select
                    value={activeReport.applicationStatus ?? 'saved'}
                    onChange={(e) =>
                      handleToggleTracker(activeReport, e.target.value as ApplicationStatus)
                    }
                    aria-label="Application status"
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-800 focus:border-teal-700 focus:outline-none"
                  >
                    <option value="saved">Status: Saved</option>
                    <option value="applying">Status: Preparing Application</option>
                    <option value="applied">Status: Applied</option>
                    <option value="interviewing">Status: Interviewing</option>
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* CASE 2 (<= 75%): Dynamically Retrieved Database Project Recommendations */}
          {activeReport.matchScore <= 75 && (
            <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Recommended Projects to Bridge Skill Gaps
                  </h3>
                  <p className="mt-1 text-sm text-slate-600">
                    Complete these projects to strengthen your profile and improve your compatibility
                    with similar job opportunities.
                  </p>
                </div>
                <span className="text-xs text-slate-500">
                  Source: Curated SQLite Project Database
                </span>
              </div>

              {activeReport.recommendedProjects.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No direct project matches were found in the current database for these specific gaps.
                  You can import custom projects in the My Projects tab.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                        <th className="py-2.5 pr-4 font-medium">Project</th>
                        <th className="py-2.5 px-4 font-medium">Skills Covered</th>
                        <th className="py-2.5 px-4 font-medium">Effort</th>
                        <th className="py-2.5 pl-4 text-right font-medium">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {activeReport.recommendedProjects.map((rec) => (
                        <tr key={rec.project.id} className="hover:bg-slate-50/70">
                          <td className="py-3.5 pr-4">
                            <p className="font-medium text-slate-900">{rec.project.title}</p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {rec.project.category} · {rec.project.difficulty}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-700">
                            <p className="font-medium text-teal-800">
                              Bridges:{' '}
                              {[...rec.matchedMissingSkills, ...rec.matchedPartialSkills].join(', ')}
                            </p>
                            <p className="mt-0.5 text-slate-500">
                              Full project scope: {rec.project.skillsCovered.join(', ')}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {rec.project.estimatedTime}
                          </td>
                          <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onOpenProject(rec.project.id)}
                              className="text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                            >
                              View &amp; Start
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="text-xs text-slate-500 border-t border-slate-100 pt-3">
                Note: Completing recommended projects builds verifiable skills and portfolio evidence,
                but does not guarantee job placement or a predetermined match score.
              </p>
            </section>
          )}

          {/* 4-Category Semantic Skills Match Matrix */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* 1. Direct Skill Matches */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-700 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900">Direct Skill Matches</h3>
                </div>
                <span className="font-mono text-xs font-semibold text-green-700 tabular-nums">
                  {activeReport.matchedSkills.length}
                </span>
              </div>

              {activeReport.matchedSkills.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">No direct overlapping skills found.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {activeReport.matchedSkills.map((item, idx) => (
                    <li key={`${item.skill}-${idx}`} className="py-2.5 first:pt-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-green-800">{item.skill}</span>
                        <span className="text-xs text-slate-500 whitespace-nowrap">
                          {item.requirementLevel === 'mandatory' ? 'Mandatory' : 'Preferred'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {item.provenance === 'explicit'
                          ? 'Explicit in CV'
                          : item.provenance === 'career_gap'
                            ? 'Career-break verified'
                            : item.provenance === 'educational'
                              ? 'Educational'
                              : item.provenance === 'project_acquired'
                                ? 'Project acquired'
                                : 'Transferable'}{' '}
                        · {item.userEvidence}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 2. Related / Transferable Skills */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-teal-700 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Related / Transferable Skills
                  </h3>
                </div>
                <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                  {(activeReport.relatedSkills ?? []).length}
                </span>
              </div>

              {(activeReport.relatedSkills ?? []).length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  No additional adjacent or transferable skill mappings noted for this role.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {(activeReport.relatedSkills ?? []).map((item, idx) => (
                    <li key={`${item.skill}-${idx}`} className="py-2.5 first:pt-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-teal-800">{item.skill}</span>
                        <span className="text-xs text-slate-500 whitespace-nowrap">
                          {item.requirementLevel === 'mandatory' ? 'Mandatory' : 'Preferred'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Your transferable skill: <strong>{item.relatedUserSkill}</strong>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">{item.transferabilityNote}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 3. Partially Matching Skills */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900">Partially Matching Skills</h3>
                </div>
                <span className="font-mono text-xs font-semibold text-amber-700 tabular-nums">
                  {activeReport.partialSkills.length}
                </span>
              </div>

              {activeReport.partialSkills.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">No partial skill overlaps detected.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {activeReport.partialSkills.map((item, idx) => (
                    <li key={`${item.skill}-${idx}`} className="py-2.5 first:pt-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-amber-800">{item.skill}</span>
                        <span className="text-xs text-slate-500 whitespace-nowrap">
                          {item.requirementLevel === 'mandatory' ? 'Mandatory' : 'Preferred'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Related profile skill: <strong>{item.relatedUserSkill}</strong>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">{item.gapNote}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 4. Skills Not Demonstrated */}
            <section className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <XCircle className="h-4 w-4 text-red-700 shrink-0" />
                  <h3 className="text-sm font-semibold text-slate-900">
                    Skills Not Demonstrated
                  </h3>
                </div>
                <span className="font-mono text-xs font-semibold text-red-700 tabular-nums">
                  {activeReport.notDemonstratedSkills.length}
                </span>
              </div>

              {activeReport.notDemonstratedSkills.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                  All listed job skills are demonstrated, related, or partially covered in your profile.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {activeReport.notDemonstratedSkills.map((item, idx) => (
                    <li key={`${item.skill}-${idx}`} className="py-2.5 first:pt-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`text-sm font-medium ${
                            item.requirementLevel === 'mandatory' ? 'text-red-800' : 'text-amber-800'
                          }`}
                        >
                          {item.skill}
                        </span>
                        <span className="text-xs text-slate-500 whitespace-nowrap">
                          {item.requirementLevel === 'mandatory' ? 'Mandatory' : 'Preferred'} ·{' '}
                          {item.statusLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{item.importanceNote}</p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Weighted Scoring Breakdown + Extracted Job Structure */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Weighted Compatibility Breakdown</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Transparent weighted scoring formula applied to your structured CV profile
                </p>
              </div>

              <div className="space-y-4">
                {(
                  [
                    { label: 'Technical Skill Compatibility', data: activeReport.breakdown.technical },
                    { label: 'Domain Knowledge', data: activeReport.breakdown.domain },
                    { label: 'Relevant Experience & Projects', data: activeReport.breakdown.experience },
                    { label: 'Educational Qualifications', data: activeReport.breakdown.education },
                    { label: 'Soft Skills', data: activeReport.breakdown.softSkills },
                  ] as const
                ).map((dim) => (
                  <div key={dim.label}>
                    <div className="flex items-baseline justify-between text-xs">
                      <span className="font-medium text-slate-900">
                        {dim.label}{' '}
                        <span className="font-normal text-slate-500">({dim.data.weight}% weight)</span>
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {dim.data.score}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          dim.data.score > 75
                            ? 'bg-green-600'
                            : dim.data.score >= 50
                              ? 'bg-amber-600'
                              : 'bg-red-600'
                        }`}
                        style={{ width: `${dim.data.score}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{dim.data.rationale}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 space-y-4 text-xs">
              <h3 className="text-base font-semibold text-slate-900">Extracted Job Requirements</h3>

              <div className="space-y-3">
                <div>
                  <p className="font-medium text-slate-500">Mandatory Skills</p>
                  <p className="mt-1 text-slate-900">
                    {activeReport.extractedJob.mandatorySkills.join(' · ') || 'None specified'}
                  </p>
                </div>
                <div className="border-t border-slate-100 pt-2.5">
                  <p className="font-medium text-slate-500">Preferred Skills</p>
                  <p className="mt-1 text-slate-700">
                    {activeReport.extractedJob.preferredSkills.join(' · ') || 'None specified'}
                  </p>
                </div>
                <div className="border-t border-slate-100 pt-2.5">
                  <p className="font-medium text-slate-500">Educational Qualifications</p>
                  <p className="mt-1 text-slate-700">
                    {activeReport.extractedJob.educationalQualifications.join(' · ') || 'Not specified'}
                  </p>
                </div>
                <div className="border-t border-slate-100 pt-2.5">
                  <p className="font-medium text-slate-500">Experience Requirement</p>
                  <p className="mt-1 text-slate-700">{activeReport.extractedJob.requiredExperience}</p>
                </div>
                {activeReport.extractedJob.responsibilities.length > 0 && (
                  <div className="border-t border-slate-100 pt-2.5">
                    <p className="font-medium text-slate-500">Core Responsibilities</p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-700">
                      {activeReport.extractedJob.responsibilities.slice(0, 5).map((r, i) => (
                        <li key={i}>{r}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          </div>
        </section>
      )}

      {/* Analysis History & Saved Application Tracker */}
      {analyses.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Analysed Jobs &amp; Application Tracker
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Select any past analysis to review skills, projects, or update your application status
              </p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              {analyses.filter((a) => a.savedToTracker).length} saved · {analyses.length} total
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-6 pr-4 font-medium">Role &amp; Company</th>
                  <th className="py-3 px-4 font-medium">Platform</th>
                  <th className="py-3 px-4 font-medium text-right">Match</th>
                  <th className="py-3 px-4 font-medium">Tracker</th>
                  <th className="py-3 pl-4 pr-6 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {analyses.map((job) => {
                  const isActive = activeReport?.id === job.id;
                  const isHigh = job.matchScore > 75;
                  return (
                    <tr
                      key={job.id}
                      onClick={() => onSelectAnalysis(job)}
                      className={`cursor-pointer transition-colors ${
                        isActive ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 pl-6 pr-4">
                        <p className="font-medium text-slate-900">{job.jobTitle}</p>
                        <p className="text-xs text-slate-500">
                          {job.companyName} · {new Date(job.analyzedAt).toLocaleDateString()}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {job.platform}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                        <span className={isHigh ? 'text-green-700' : 'text-amber-700'}>
                          {job.matchScore}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {job.savedToTracker ? `Saved (${job.applicationStatus ?? 'saved'})` : 'Not saved'}
                      </td>
                      <td
                        className="py-3 pl-4 pr-6 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleDeleteAnalysis(job.id)}
                          aria-label={`Delete analysis for ${job.jobTitle}`}
                          className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
