import {
  ArrowUpRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Clock,
  FileUp,
  Layers,
  TrendingUp,
} from 'lucide-react';
import type { DashboardSummary, JobAnalysisRecord, UserProfile } from '../types/reentry';

interface DashboardViewProps {
  summary: DashboardSummary | null;
  profile: UserProfile | null;
  loading: boolean;
  onNavigate: (
    tab: 'dashboard' | 'profile' | 'career-gap' | 'analysis' | 'projects' | 'extension'
  ) => void;
  onSelectAnalysis: (analysis: JobAnalysisRecord) => void;
  onOpenProject: (projectId: string) => void;
}

export function DashboardView({
  summary,
  profile,
  loading,
  onNavigate,
  onSelectAnalysis,
  onOpenProject,
}: DashboardViewProps) {
  if (loading || !summary) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-28 rounded-xl border border-slate-200 bg-white p-5 animate-pulse"
            >
              <div className="h-3 w-28 rounded bg-slate-200" />
              <div className="mt-4 h-7 w-20 rounded bg-slate-200" />
            </div>
          ))}
        </div>
        <div className="h-64 rounded-xl border border-slate-200 bg-white p-6 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Contextual Onboarding Banner if CV not yet uploaded */}
      {!summary.hasCv && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-medium text-teal-700">Step 1 of your career return workflow</p>
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              Build your skill profile from your CV
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Upload your PDF or DOCX CV to extract demonstrated technical, domain, and soft skills.
              ReEntry AI evaluates opportunities strictly on your competencies and never penalizes career breaks.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="h-4 w-4" />
              Upload CV
            </button>
            <button
              type="button"
              onClick={() => onNavigate('extension')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Chrome Extension
            </button>
          </div>
        </section>
      )}

      {/* Career Gap Discovery / Unified Profile Readiness Banner */}
      {summary.hasCv && (!summary.gapAnalysisCompleted || !summary.profileApproved) && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-1">
            <p className="text-xs font-medium text-teal-700">
              {!summary.gapAnalysisCompleted
                ? 'Step 2 · Career-Break Skill Discovery'
                : 'Step 3 · Confirm Unified Skill Profile'}
            </p>
            <h2 className="text-base font-semibold text-slate-900">
              {!summary.gapAnalysisCompleted
                ? summary.careerGapSummary.hasCareerBreak
                  ? `Career break detected (${summary.careerGapSummary.totalGapText}) — capture transferable skills gained during this period`
                  : 'Verify your employment timeline & capture career-break or learning skills'
                : 'Your career-break skills are merged — review and approve your Unified Skill Profile'}
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              {!summary.gapAnalysisCompleted
                ? summary.careerGapSummary.bannerMessage
                : 'Confirm your consolidated professional, educational, career-break, and transferable skills before evaluating live job listings.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!summary.gapAnalysisCompleted ? (
              <button
                type="button"
                onClick={() => onNavigate('career-gap')}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap cursor-pointer"
              >
                <Clock className="h-3.5 w-3.5" />
                Open Career Gap Analysis
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-4 py-2 text-xs font-medium text-white hover:bg-green-800 whitespace-nowrap cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Review &amp; Approve Profile
              </button>
            )}
          </div>
        </section>
      )}

      {/* Primary KPI Strip */}
      <section aria-label="Overview metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Unified profile</span>
            <Layers className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {summary.profileCompletion}%
            </p>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
            >
              {summary.hasCv ? 'Edit profile' : 'Upload CV'}
            </button>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-teal-700 transition-all duration-300"
              style={{ width: `${summary.profileCompletion}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500 truncate">
            {summary.profileApproved
              ? 'Approved & ready for job matching'
              : profile?.cvFilename
                ? `CV: ${profile.cvFilename}`
                : 'No CV uploaded yet'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Unified skills</span>
            <CheckCircle2 className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.totalExtractedSkills}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {summary.explicitSkillsCount} CV · {summary.careerBreakSkillsCount} career-break ·{' '}
            {summary.acquiredSkillsCount} project
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Jobs analysed</span>
            <Briefcase className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.jobsAnalyzedCount}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            <span className="font-medium text-green-700">{summary.highMatchCount} high-match</span>{' '}
            opportunities (&gt; 75%)
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Skill gaps &amp; projects</span>
            <TrendingUp className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-3 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {summary.uniqueSkillGapsCount}
          </p>
          <p className="mt-2 text-xs text-slate-500 tabular-nums">
            {summary.projectsInProgressCount} in progress · {summary.projectsCompletedCount} completed
          </p>
        </div>
      </section>

      {/* Main Content 2-Column Split: Recent Job Analyses + Skill Gaps & Recommended Projects */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Recent Job Analyses Table */}
        <section className="xl:col-span-7 rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent job analyses</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Every score is computed dynamically against your structured skill profile
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analysis')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
            >
              Analyze a job
            </button>
          </div>

          {summary.recentAnalyses.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-900">No job descriptions analysed yet</p>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                Paste a job posting or test a LinkedIn, Naukri, or Indeed listing inside the Extension
                Simulator to compute your real compatibility score.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('analysis')}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 whitespace-nowrap cursor-pointer"
              >
                Open Job Analysis
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-3 pl-6 pr-4 font-medium">Role &amp; company</th>
                    <th className="py-3 px-4 font-medium">Platform</th>
                    <th className="py-3 px-4 font-medium text-right">Match</th>
                    <th className="py-3 pl-4 pr-6 font-medium text-right">Recommendation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {summary.recentAnalyses.map((job) => {
                    const isHigh = job.matchScore > 75;
                    return (
                      <tr
                        key={job.id}
                        onClick={() => onSelectAnalysis(job)}
                        className="cursor-pointer transition-colors hover:bg-slate-50"
                      >
                        <td className="py-3.5 pl-6 pr-4">
                          <p className="font-medium text-slate-900">{job.jobTitle}</p>
                          <p className="text-xs text-slate-500">
                            {job.companyName} · {new Date(job.analyzedAt).toLocaleDateString()}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {job.platform}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-sm font-semibold tabular-nums whitespace-nowrap">
                          <span className={isHigh ? 'text-green-700' : 'text-amber-700'}>
                            {job.matchScore}%
                          </span>
                        </td>
                        <td className="py-3.5 pl-4 pr-6 text-right whitespace-nowrap">
                          <span
                            className={`text-xs font-medium ${
                              isHigh ? 'text-green-700' : 'text-amber-700'
                            }`}
                          >
                            {isHigh ? 'Apply Now' : 'Build Skills'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Skill Gaps Identified + Top Recommended Projects */}
        <section className="xl:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Top skills not yet demonstrated</h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {summary.topSkillGaps.length} tracked
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Skills requested in analysed listings that are currently absent from your CV profile
            </p>

            {summary.topSkillGaps.length === 0 ? (
              <p className="mt-5 text-sm text-slate-500">
                Analyse one or more target job descriptions to see recurring skill gaps here.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {summary.topSkillGaps.map((gap) => (
                  <div key={gap.skill} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <span className="font-medium text-slate-900">{gap.skill}</span>
                      <span className="ml-2 text-xs text-slate-500">
                        · {gap.mandatoryCount > 0 ? 'Mandatory in listings' : 'Preferred skill'}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-red-700 tabular-nums">
                      {gap.count} {gap.count === 1 ? 'role' : 'roles'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Recommended projects</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Dynamically matched from the curated project database
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
              >
                View catalog
              </button>
            </div>

            {summary.recommendedProjects.length === 0 ? (
              <div className="mt-4 flex items-start gap-3 text-sm text-slate-500">
                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <p>
                  When a job analysis identifies skills not yet demonstrated in your CV, practical
                  projects from the database will appear here.
                </p>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {summary.recommendedProjects.map((rec) => (
                  <div key={rec.project.id} className="py-3.5 first:pt-1 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-slate-900">{rec.project.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {rec.project.difficulty} · {rec.project.estimatedTime} · Bridges:{' '}
                          <span className="text-slate-700">
                            {[...rec.matchedMissingSkills, ...rec.matchedPartialSkills].join(', ')}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenProject(rec.project.id)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Open
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
