import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FolderPlus,
  Play,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import type {
  ProjectProgressStatus,
  ProjectWithProgress,
  RecommendedProjectMatch,
  UserProfile,
} from '../types/reentry';
import { api } from '../services/api';

interface ProjectsViewProps {
  projects: ProjectWithProgress[];
  recommended: RecommendedProjectMatch[];
  profile: UserProfile;
  initialProjectId: string | null;
  onClearInitialProject: () => void;
  onProjectsUpdated: () => Promise<void>;
  onGoToAnalysis: () => void;
}

type ProjectFilterTab = 'recommended' | 'in_progress' | 'completed' | 'all';

const SAMPLE_IMPORT_JSON = JSON.stringify(
  [
    {
      id: 'proj-custom-looker-kpi',
      title: 'Executive Marketing Funnel in Looker Studio',
      category: 'Data Analytics & BI',
      description:
        'Connect multi-channel acquisition spreadsheets to Looker Studio and construct conversion funnel visuals with blended KPI metrics.',
      skillsCovered: ['Looker Studio', 'Data Visualization', 'Campaign Analytics', 'KPI Reporting'],
      tools: ['Looker Studio', 'Google Sheets', 'GA4'],
      difficulty: 'Beginner',
      estimatedTime: '3–4 hours',
      instructions: [
        'Import campaign spend and lead conversion tables into Google Sheets.',
        'Connect Looker Studio and build blended data sources calculating CPL and ROAS.',
        'Publish an interactive executive scorecard with date range filters.',
      ],
      learningResources: [
        {
          title: 'Looker Studio Help Center',
          url: 'https://support.google.com/looker-studio',
          type: 'Documentation',
        },
      ],
      expectedOutcomes: ['Live interactive Looker Studio dashboard demonstrating funnel analytics'],
    },
  ],
  null,
  2
);

export function ProjectsView({
  projects,
  recommended,
  profile,
  initialProjectId,
  onClearInitialProject,
  onProjectsUpdated,
  onGoToAnalysis,
}: ProjectsViewProps) {
  const [filterTab, setFilterTab] = useState<ProjectFilterTab>(
    recommended.length > 0 ? 'recommended' : 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(initialProjectId);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [confirmingCompletion, setConfirmingCompletion] = useState(false);
  const [confirmedSkillsDraft, setConfirmedSkillsDraft] = useState<string[]>([]);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [completionSuccess, setCompletionSuccess] = useState<string | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importJsonText, setImportJsonText] = useState(SAMPLE_IMPORT_JSON);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  if (initialProjectId && initialProjectId !== activeProjectId) {
    setActiveProjectId(initialProjectId);
    const match = projects.find((p) => p.id === initialProjectId);
    setNotesDraft(match?.notes ?? '');
    setConfirmedSkillsDraft(match?.skillsCovered ?? []);
    setConfirmingCompletion(false);
    setCompletionError(null);
    setCompletionSuccess(null);
    onClearInitialProject();
  }

  const recommendedMap = useMemo(() => {
    const map = new Map<string, RecommendedProjectMatch>();
    for (const r of recommended) {
      map.set(r.project.id, r);
    }
    return map;
  }, [recommended]);

  const categories = useMemo(() => {
    const set = new Set<string>(projects.map((p) => p.category));
    return ['All', ...Array.from(set).sort()];
  }, [projects]);

  const acquiredSkills = useMemo(
    () => profile.skills.filter((s) => s.provenance === 'project_acquired'),
    [profile.skills]
  );

  const filteredProjects = useMemo(() => {
    let list = projects;
    if (filterTab === 'recommended') {
      list = recommended
        .map((r) => projects.find((p) => p.id === r.project.id))
        .filter((p): p is ProjectWithProgress => Boolean(p));
    } else if (filterTab === 'in_progress') {
      list = projects.filter((p) => p.status === 'in_progress');
    } else if (filterTab === 'completed') {
      list = projects.filter((p) => p.status === 'completed');
    }

    if (selectedCategory !== 'All') {
      list = list.filter((p) => p.category === selectedCategory);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.skillsCovered.some((s) => s.toLowerCase().includes(q)) ||
          p.tools.some((t) => t.toLowerCase().includes(q))
      );
    }

    return list;
  }, [projects, recommended, filterTab, selectedCategory, searchQuery]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  function openProjectDrawer(project: ProjectWithProgress, startConfirmation = false) {
    setActiveProjectId(project.id);
    setNotesDraft(project.notes);
    setConfirmedSkillsDraft(project.skillsCovered);
    setConfirmingCompletion(startConfirmation);
    setCompletionError(null);
    setCompletionSuccess(null);
  }

  async function handleStatusChange(
    projectId: string,
    nextStatus: ProjectProgressStatus,
    notes?: string,
    options?: { confirmedSkills?: string[]; evidence?: string; addToProfile?: boolean }
  ) {
    setCompletionError(null);
    setUpdatingId(projectId);
    try {
      await api.updateProjectProgress(projectId, nextStatus, notes, options);
      await onProjectsUpdated();
      if (nextStatus === 'completed' && options?.addToProfile) {
        setConfirmingCompletion(false);
        setCompletionSuccess(
          `Project marked completed and ${options.confirmedSkills?.length ?? 0} verified skill${
            (options.confirmedSkills?.length ?? 0) === 1 ? '' : 's'
          } added to your Unified Skill Profile.`
        );
      }
    } catch (err) {
      setCompletionError(err instanceof Error ? err.message : 'Failed to update project status.');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleImportSubmit() {
    setImportError(null);
    setImportSuccess(null);
    setImporting(true);
    try {
      const parsed = JSON.parse(importJsonText);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const result = await api.importProjects(arr);
      await onProjectsUpdated();
      setImportSuccess(
        `Imported ${result.importedCount} project${result.importedCount === 1 ? '' : 's'} into the SQLite project database.`
      );
      setTimeout(() => {
        setShowImportModal(false);
        setImportSuccess(null);
      }, 1200);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON format.');
    } finally {
      setImporting(false);
    }
  }

  const inProgressCount = projects.filter((p) => p.status === 'in_progress').length;
  const completedCount = projects.filter((p) => p.status === 'completed').length;

  return (
    <div className="space-y-6">
      {/* Header & Skills Acquired Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Curated Practical Project Database</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              All recommendations are dynamically retrieved from the developer-provided SQLite database to
              bridge missing job skills. Completing projects strengthens your portfolio and updates your
              skill profile, though no project guarantees employment or a fixed score.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setImportError(null);
              setImportSuccess(null);
              setShowImportModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderPlus className="h-4 w-4 text-teal-700" />
            Import Project JSON
          </button>
        </div>

        {/* Skills Acquired from Completed Projects */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 text-sm">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 tabular-nums">
            <span className="text-slate-600">
              Catalog total: <strong className="font-mono text-slate-900">{projects.length}</strong>
            </span>
            <span className="text-slate-600">
              In progress: <strong className="font-mono text-amber-700">{inProgressCount}</strong>
            </span>
            <span className="text-slate-600">
              Completed: <strong className="font-mono text-green-700">{completedCount}</strong>
            </span>
          </div>
          <div className="text-xs text-slate-600">
            <span className="font-medium text-slate-900">Skills acquired via projects:</span>{' '}
            {acquiredSkills.length > 0
              ? acquiredSkills.map((s) => s.name).join(' · ')
              : 'Mark any project completed to add its skills to your profile'}
          </div>
        </div>
      </section>

      {/* Filter Segmented Controls + Search */}
      <section className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 self-start">
          {(
            [
              { id: 'recommended', label: `Recommended (${recommended.length})` },
              { id: 'in_progress', label: `In Progress (${inProgressCount})` },
              { id: 'completed', label: `Completed (${completedCount})` },
              { id: 'all', label: `All Projects (${projects.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterTab(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by skill, tool, or title..."
              className="w-64 rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Filter by project category"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700 focus:border-teal-700 focus:outline-none"
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Project Cards Grid */}
      {filteredProjects.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-900">
            {filterTab === 'recommended'
              ? 'No gap-bridging project recommendations yet'
              : 'No projects match your current filter'}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {filterTab === 'recommended'
              ? 'Analyse a job description in Job Analysis first—or browse All Projects to explore the full curated database.'
              : 'Try clearing your search term or switching filter tabs.'}
          </p>
          {filterTab !== 'all' && (
            <button
              type="button"
              onClick={() => {
                setFilterTab('all');
                setSearchQuery('');
                setSelectedCategory('All');
              }}
              className="mt-4 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Browse All Catalog Projects
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredProjects.map((project) => {
            const recInfo = recommendedMap.get(project.id);
            const isBusy = updatingId === project.id;

            return (
              <article
                key={project.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="truncate">
                      {project.category} · {project.difficulty} · {project.estimatedTime}
                    </span>
                    {project.status === 'completed' && (
                      <span className="font-medium text-green-700 whitespace-nowrap">Completed</span>
                    )}
                    {project.status === 'in_progress' && (
                      <span className="font-medium text-amber-700 whitespace-nowrap">In Progress</span>
                    )}
                  </div>

                  <h3 className="mt-2 text-base font-semibold text-slate-900">{project.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 line-clamp-3">
                    {project.description}
                  </p>

                  {recInfo && (
                    <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs">
                      <span className="font-medium text-teal-800">Bridges your job gaps: </span>
                      <span className="text-slate-700">
                        {[...recInfo.matchedMissingSkills, ...recInfo.matchedPartialSkills].join(', ')}
                      </span>
                    </div>
                  )}

                  <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">Skills covered: </span>
                    {project.skillsCovered.join(' · ')}
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3.5">
                  <button
                    type="button"
                    onClick={() => openProjectDrawer(project, false)}
                    className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
                  >
                    View Instructions
                  </button>

                  <div className="flex items-center gap-2">
                    {project.status === 'not_started' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(project.id, 'in_progress')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <Play className="h-3 w-3" />
                        Start Project
                      </button>
                    )}

                    {project.status === 'in_progress' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openProjectDrawer(project, true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-green-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-green-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Confirm Completion
                      </button>
                    )}

                    {project.status === 'completed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(project.id, 'in_progress')}
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Project Detail Drawer / Modal */}
      {activeProject && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/35"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-drawer-title"
        >
          <div className="flex h-full w-full max-w-xl flex-col bg-white border-l border-slate-200 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <p className="text-xs text-slate-500">
                  {activeProject.category} · {activeProject.difficulty} · {activeProject.estimatedTime}
                </p>
                <h3 id="project-drawer-title" className="mt-1 text-lg font-semibold text-slate-900">
                  {activeProject.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveProjectId(null)}
                aria-label="Close project details"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 text-sm">
              <p className="leading-relaxed text-slate-700">{activeProject.description}</p>

              <div className="grid grid-cols-1 gap-4 border-y border-slate-100 py-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-slate-500">Skills covered</p>
                  <p className="mt-1 text-slate-900">{activeProject.skillsCovered.join(', ')}</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">Tools &amp; technologies</p>
                  <p className="mt-1 text-slate-900">{activeProject.tools.join(', ')}</p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900">Step-by-step instructions</h4>
                <ol className="mt-2.5 space-y-2 list-decimal pl-5 text-slate-700">
                  {activeProject.instructions.map((step, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-slate-900">Expected outcomes</h4>
                <ul className="mt-2 space-y-1.5 list-disc pl-5 text-slate-700">
                  {activeProject.expectedOutcomes.map((out, idx) => (
                    <li key={idx}>{out}</li>
                  ))}
                </ul>
              </div>

              {activeProject.learningResources.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold text-slate-900">Learning resources</h4>
                  <ul className="mt-2 divide-y divide-slate-100">
                    {activeProject.learningResources.map((res, idx) => (
                      <li key={idx} className="flex items-center justify-between py-2">
                        <div>
                          <p className="font-medium text-slate-900">{res.title}</p>
                          <p className="text-xs text-slate-500">{res.type}</p>
                        </div>
                        <a
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
                        >
                          Open
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <label htmlFor="project-notes" className="block text-sm font-semibold text-slate-900">
                  Completion evidence (portfolio link or summary of what you built)
                </label>
                <p className="mt-0.5 text-xs text-slate-500">
                  Required before adding project skills to your Unified Skill Profile
                </p>
                <textarea
                  id="project-notes"
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Paste your GitHub repository, Tableau/Power BI link, or summarize the deliverable you completed..."
                  className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
                />
              </div>

              {/* Evidence-Based Skill Confirmation Panel */}
              {confirmingCompletion && activeProject.status !== 'completed' && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-4 space-y-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">
                      Confirm skills acquired from this project
                    </h4>
                    <p className="mt-0.5 text-xs text-slate-600">
                      ReEntry AI updates your Unified Skill Profile only with skills you explicitly
                      confirm and support with evidence above.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeProject.skillsCovered.map((skill) => {
                      const checked = confirmedSkillsDraft.includes(skill);
                      return (
                        <label
                          key={skill}
                          className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setConfirmedSkillsDraft((prev) =>
                                e.target.checked
                                  ? [...prev, skill]
                                  : prev.filter((s) => s !== skill)
                              );
                            }}
                            className="h-3.5 w-3.5 accent-teal-700"
                          />
                          <span>{skill}</span>
                        </label>
                      );
                    })}
                  </div>

                  {completionError && (
                    <p className="text-xs font-medium text-red-700">{completionError}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setConfirmingCompletion(false)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={updatingId === activeProject.id}
                      onClick={() =>
                        handleStatusChange(activeProject.id, 'completed', notesDraft, {
                          confirmedSkills: confirmedSkillsDraft,
                          evidence: notesDraft,
                          addToProfile: confirmedSkillsDraft.length > 0,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-green-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-green-800 disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Confirm &amp; Update Unified Profile ({confirmedSkillsDraft.length})
                    </button>
                  </div>
                </div>
              )}

              {completionSuccess && (
                <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-2.5">
                  <p className="text-xs font-medium text-green-900">{completionSuccess}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveProjectId(null);
                      onGoToAnalysis();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 cursor-pointer"
                  >
                    Re-analyse Jobs to Check Updated Match
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
              <div className="flex items-center gap-1.5 text-xs text-slate-600">
                <Clock className="h-3.5 w-3.5" />
                <span>
                  Status:{' '}
                  <strong className="text-slate-900">
                    {activeProject.status === 'completed'
                      ? 'Completed'
                      : activeProject.status === 'in_progress'
                        ? 'In Progress'
                        : 'Not Started'}
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={updatingId === activeProject.id}
                  onClick={() => handleStatusChange(activeProject.id, activeProject.status, notesDraft)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                >
                  Save Notes
                </button>
                {activeProject.status !== 'in_progress' && (
                  <button
                    type="button"
                    disabled={updatingId === activeProject.id}
                    onClick={() => handleStatusChange(activeProject.id, 'in_progress', notesDraft)}
                    className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    Mark In Progress
                  </button>
                )}
                {activeProject.status !== 'completed' && !confirmingCompletion && (
                  <button
                    type="button"
                    disabled={updatingId === activeProject.id}
                    onClick={() => {
                      setConfirmedSkillsDraft(activeProject.skillsCovered);
                      setCompletionError(null);
                      setConfirmingCompletion(true);
                    }}
                    className="rounded-lg bg-green-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-green-800 whitespace-nowrap cursor-pointer"
                  >
                    Complete &amp; Confirm Skills
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Developer JSON Project Import Modal */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-projects-title"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 id="import-projects-title" className="text-base font-semibold text-slate-900">
                  Import Developer Project Database (JSON)
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Add or update structured projects in SQLite—immediately available to the recommendation engine
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <textarea
                rows={12}
                value={importJsonText}
                onChange={(e) => setImportJsonText(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-teal-700 focus:bg-white focus:outline-none"
              />
              {importError && (
                <p className="text-xs font-medium text-red-700">{importError}</p>
              )}
              {importSuccess && (
                <p className="text-xs font-medium text-green-700">{importSuccess}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={handleImportSubmit}
                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {importing ? 'Importing...' : 'Import into Database'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
