import { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  Clock,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Puzzle,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  CareerGapSummary,
  DashboardSummary,
  JobAnalysisRecord,
  ProjectWithProgress,
  RecommendedProjectMatch,
  ScoringWeights,
  UserProfile,
} from './types/reentry';
import { api } from './services/api';
import { DashboardView } from './components/DashboardView';
import { JobAnalysisView } from './components/JobAnalysisView';
import { ProjectsView } from './components/ProjectsView';
import { ProfileView } from './components/ProfileView';
import { CareerGapView } from './components/CareerGapView';
import { ExtensionView } from './components/ExtensionView';

type NavTab = 'dashboard' | 'profile' | 'career-gap' | 'analysis' | 'projects' | 'extension';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'profile', label: 'My Profile', icon: UserCheck },
  { id: 'career-gap', label: 'Career Gap', icon: Clock },
  { id: 'analysis', label: 'Job Analysis', icon: Briefcase },
  { id: 'projects', label: 'My Projects', icon: FolderKanban },
  { id: 'extension', label: 'Chrome Extension', icon: Puzzle },
];

const EMPTY_PROFILE: UserProfile = {
  fullName: '',
  headline: '',
  summary: '',
  cvFilename: null,
  cvUploadedAt: null,
  skills: [],
  education: [],
  experience: [],
  certifications: [],
  projects: [],
};

const DEFAULT_WEIGHTS: ScoringWeights = {
  technical: 40,
  domain: 20,
  experience: 20,
  education: 10,
  softSkills: 10,
};

const BREADCRUMB_MAP: Record<NavTab, string> = {
  dashboard: 'Overview',
  profile: 'Unified Skill Profile & CV Extraction',
  'career-gap': 'Career Gap Analysis & Skill Discovery',
  analysis: 'Job Analysis & Extension Simulator',
  projects: 'My Projects & Curated Database',
  extension: 'Chrome Extension (Manifest V3)',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [profileCompletion, setProfileCompletion] = useState(0);
  const [careerGapSummary, setCareerGapSummary] = useState<CareerGapSummary | null>(null);
  const [weights, setWeights] = useState<ScoringWeights>(DEFAULT_WEIGHTS);
  const [analyses, setAnalyses] = useState<JobAnalysisRecord[]>([]);
  const [selectedAnalysis, setSelectedAnalysis] = useState<JobAnalysisRecord | null>(null);
  const [projects, setProjects] = useState<ProjectWithProgress[]>([]);
  const [recommendedProjects, setRecommendedProjects] = useState<RecommendedProjectMatch[]>([]);
  const [initialProjectId, setInitialProjectId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const refreshAllData = useCallback(async () => {
    try {
      const [dashRes, profileRes, jobsRes, projRes] = await Promise.all([
        api.getDashboard(),
        api.getProfile(),
        api.listJobs(),
        api.listProjects(),
      ]);
      setSummary(dashRes.summary);
      setWeights(dashRes.weights);
      setProfile(profileRes.profile);
      setProfileCompletion(profileRes.completion);
      setCareerGapSummary(profileRes.careerGapSummary);
      setAnalyses(jobsRes.analyses);
      setProjects(projRes.projects);
      setRecommendedProjects(projRes.recommended);
      setGlobalError(null);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Unable to reach ReEntry AI backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAllData();
  }, [refreshAllData]);

  function handleNavigate(tab: NavTab) {
    setActiveTab(tab);
    setMobileMenuOpen(false);
  }

  function handleSelectAnalysis(analysis: JobAnalysisRecord) {
    setSelectedAnalysis(analysis);
    setActiveTab('analysis');
    setMobileMenuOpen(false);
  }

  function handleOpenProject(projectId: string) {
    setInitialProjectId(projectId);
    setActiveTab('projects');
    setMobileMenuOpen(false);
  }

  const primaryCtaLabel =
    activeTab === 'profile'
      ? !profile.gapAnalysisCompleted
        ? 'Explore Career Gap'
        : 'Analyze a Job'
      : profile.skills.length === 0
        ? 'Upload CV'
        : 'Analyze a Job';

  function handlePrimaryCta() {
    if (profile.skills.length === 0 && activeTab !== 'profile') {
      handleNavigate('profile');
    } else if (activeTab === 'profile' && !profile.gapAnalysisCompleted) {
      handleNavigate('career-gap');
    } else {
      handleNavigate('analysis');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center px-6 border-b border-slate-200">
          <button
            type="button"
            onClick={() => handleNavigate('dashboard')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ReEntry AI
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-900 truncate">
            {profile.fullName || 'Career Return Workspace'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {profile.skills.length} skills · {profileCompletion}% complete
            {profile.profileApproved ? ' · Approved' : ''}
          </p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative flex w-64 max-w-xs flex-col bg-white border-r border-slate-200">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200">
              <span className="text-lg font-bold tracking-tight text-slate-900">ReEntry AI</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium whitespace-nowrap ${
                      isActive
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0">
        {/* Top Header Contract: Contextual Breadcrumb on left + 1 Primary Action on right */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 sm:px-8 backdrop-blur-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">ReEntry AI</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-semibold text-slate-900 truncate">
                {BREADCRUMB_MAP[activeTab]}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrimaryCta}
            className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {primaryCtaLabel}
          </button>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {globalError && (
            <div
              role="alert"
              className="mb-6 rounded-xl border border-red-200 bg-red-50 px-5 py-3.5 text-sm text-red-800"
            >
              {globalError}
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardView
              summary={summary}
              profile={profile}
              loading={loading}
              onNavigate={handleNavigate}
              onSelectAnalysis={handleSelectAnalysis}
              onOpenProject={handleOpenProject}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView
              profile={profile}
              completion={profileCompletion}
              careerGapSummary={careerGapSummary}
              onProfileUpdated={(nextProfile, nextCompletion, nextGapSummary) => {
                setProfile(nextProfile);
                setProfileCompletion(nextCompletion);
                setCareerGapSummary(nextGapSummary);
                refreshAllData();
              }}
              onGoToCareerGap={() => handleNavigate('career-gap')}
              onGoToAnalysis={() => handleNavigate('analysis')}
            />
          )}

          {activeTab === 'career-gap' && (
            <CareerGapView
              profile={profile}
              careerGapSummary={careerGapSummary}
              onProfileUpdated={(nextProfile, nextCompletion, nextGapSummary) => {
                setProfile(nextProfile);
                setProfileCompletion(nextCompletion);
                setCareerGapSummary(nextGapSummary);
                refreshAllData();
              }}
              onGoToProfile={() => handleNavigate('profile')}
            />
          )}

          {activeTab === 'analysis' && (
            <JobAnalysisView
              profile={profile}
              weights={weights}
              analyses={analyses}
              selectedAnalysis={selectedAnalysis}
              onSelectAnalysis={setSelectedAnalysis}
              onWeightsUpdated={setWeights}
              onAnalysisCreated={async (analysis) => {
                setSelectedAnalysis(analysis);
                await refreshAllData();
              }}
              onAnalysisMutated={refreshAllData}
              onOpenProject={handleOpenProject}
              onGoToProfile={() => handleNavigate('profile')}
            />
          )}

          {activeTab === 'projects' && (
            <ProjectsView
              projects={projects}
              recommended={recommendedProjects}
              profile={profile}
              initialProjectId={initialProjectId}
              onClearInitialProject={() => setInitialProjectId(null)}
              onProjectsUpdated={refreshAllData}
              onGoToAnalysis={() => handleNavigate('analysis')}
            />
          )}

          {activeTab === 'extension' && <ExtensionView />}
        </main>
      </div>
    </div>
  );
}
