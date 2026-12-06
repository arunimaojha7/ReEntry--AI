import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CareerGapQuestionnaireAnswers,
  CareerGapSummary,
  ExperienceItem,
  ExtractedGapSkillCandidate,
  SkillCategory,
  SkillVerificationType,
  UserProfile,
} from '../types/reentry';
import { api } from '../services/api';

interface CareerGapViewProps {
  profile: UserProfile;
  careerGapSummary: CareerGapSummary | null;
  onProfileUpdated: (profile: UserProfile, completion: number, summary: CareerGapSummary) => void;
  onGoToProfile: () => void;
}

const GAP_ACTIVITY_OPTIONS = [
  'Studying or pursuing a degree/diploma',
  'Taking online courses or certifications',
  'Freelancing or consulting',
  'Running a small business or home-based venture',
  'Managing household operations or caregiving',
  'Volunteering or community work',
  'Working on personal projects or portfolios',
  'Learning new technologies or tools',
  'Teaching, tutoring, or mentoring',
  'Writing, content creation, or social media management',
  'Other activities',
];

const SKILL_CATEGORY_OPTIONS: Array<{ value: SkillCategory; label: string }> = [
  { value: 'technical', label: 'Technical' },
  { value: 'domain', label: 'Domain-Specific' },
  { value: 'tools', label: 'Software & Tools' },
  { value: 'communication', label: 'Communication' },
  { value: 'leadership', label: 'Leadership' },
  { value: 'analytical', label: 'Analytical' },
  { value: 'transferable', label: 'Transferable' },
  { value: 'soft', label: 'Soft Skills' },
];

const SKILL_TYPE_LABELS: Record<SkillVerificationType, string> = {
  demonstrated: 'Demonstrated',
  learning_based: 'Learning-based',
  potential: 'Potential (needs confirmation)',
};

const EMPTY_ANSWERS: CareerGapQuestionnaireAnswers = {
  selectedActivities: [],
  activitiesDescription: '',
  toolsAndMethods: '',
  learningAndProjects: '',
  followUpQuestions: [],
};

export function CareerGapView({
  profile,
  careerGapSummary,
  onProfileUpdated,
  onGoToProfile,
}: CareerGapViewProps) {
  // Timeline editor state
  const [editingTimeline, setEditingTimeline] = useState(
    Boolean(careerGapSummary?.needsTimelineVerification)
  );
  const [expDraft, setExpDraft] = useState<ExperienceItem[]>(profile.experience ?? []);
  const [savingTimeline, setSavingTimeline] = useState(false);
  const [timelineFeedback, setTimelineFeedback] = useState<string | null>(null);

  // Questionnaire state
  const [answers, setAnswers] = useState<CareerGapQuestionnaireAnswers>(
    profile.gapQuestionnaire ?? EMPTY_ANSWERS
  );
  const [generatingFollowUps, setGeneratingFollowUps] = useState(false);
  const [extractingSkills, setExtractingSkills] = useState(false);
  const [mergingSkills, setMergingSkills] = useState(false);

  // Extracted candidates review state
  const [candidates, setCandidates] = useState<ExtractedGapSkillCandidate[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mergeFeedback, setMergeFeedback] = useState<string | null>(null);

  // Keep experience draft synced when CV is re-uploaded
  const [syncedExpKey, setSyncedExpKey] = useState(
    `${profile.cvUploadedAt ?? ''}:${profile.experience.length}`
  );
  const currentExpKey = `${profile.cvUploadedAt ?? ''}:${profile.experience.length}`;
  if (currentExpKey !== syncedExpKey) {
    setExpDraft(profile.experience ?? []);
    setSyncedExpKey(currentExpKey);
  }

  function toggleActivity(activity: string) {
    setAnswers((prev) => {
      const exists = prev.selectedActivities.includes(activity);
      return {
        ...prev,
        selectedActivities: exists
          ? prev.selectedActivities.filter((a) => a !== activity)
          : [...prev.selectedActivities, activity],
      };
    });
  }

  function handleAddExperienceRow() {
    setExpDraft((prev) => [
      ...prev,
      {
        role: '',
        organization: '',
        duration: '',
        startDate: '',
        endDate: '',
        type: 'work',
        highlights: [],
      },
    ]);
  }

  function handleUpdateExp(idx: number, patch: Partial<ExperienceItem>) {
    setExpDraft((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        if (patch.startDate !== undefined || patch.endDate !== undefined) {
          const s = (patch.startDate ?? item.startDate ?? '').trim();
          const e = (patch.endDate ?? item.endDate ?? '').trim();
          if (s || e) {
            next.duration = `${s || '?'} – ${e || 'Present'}`;
          }
        }
        return next;
      })
    );
  }

  function handleRemoveExp(idx: number) {
    setExpDraft((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSaveTimeline() {
    setErrorMsg(null);
    setTimelineFeedback(null);
    setSavingTimeline(true);
    try {
      const cleaned = expDraft.filter((e) => e.role.trim() || e.organization.trim());
      const res = await api.saveProfile({
        ...profile,
        experience: cleaned,
      });
      setExpDraft(res.profile.experience);
      setSyncedExpKey(`${res.profile.cvUploadedAt ?? ''}:${res.profile.experience.length}`);
      onProfileUpdated(res.profile, res.completion, res.careerGapSummary);
      setEditingTimeline(false);
      setTimelineFeedback('Employment timeline saved and career gap duration recalculated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save employment timeline.');
    } finally {
      setSavingTimeline(false);
    }
  }

  async function handleGenerateFollowUps() {
    setErrorMsg(null);
    setGeneratingFollowUps(true);
    try {
      const res = await api.generateGapFollowUps(answers);
      setAnswers((prev) => ({
        ...prev,
        followUpQuestions: res.followUpQuestions,
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not generate follow-up questions.');
    } finally {
      setGeneratingFollowUps(false);
    }
  }

  async function handleExtractSkills() {
    setErrorMsg(null);
    setMergeFeedback(null);
    setExtractingSkills(true);
    try {
      const res = await api.extractGapSkills(answers);
      setCandidates(res.candidates);
      if (res.candidates.length === 0) {
        setErrorMsg(
          'No verifiable skills could be extracted yet. Add specific tasks, tools, courses, or projects you worked on so ReEntry AI can ground each skill accurately.'
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Skill extraction failed.');
    } finally {
      setExtractingSkills(false);
    }
  }

  function handleUpdateCandidate(id: string, patch: Partial<ExtractedGapSkillCandidate>) {
    setCandidates((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  async function handleMergeApprovedSkills() {
    const approvedCount = candidates.filter((c) => c.approved).length;
    if (approvedCount === 0) {
      setErrorMsg('Select at least one verified skill to merge into your unified profile.');
      return;
    }
    setErrorMsg(null);
    setMergeFeedback(null);
    setMergingSkills(true);
    try {
      const res = await api.mergeGapSkills(candidates, answers);
      onProfileUpdated(res.profile, res.completion, res.careerGapSummary);
      setMergeFeedback(
        `Merged ${res.mergedCount} verified skill${res.mergedCount === 1 ? '' : 's'} into your Unified Skill Profile (${res.addedCount} added, ${res.updatedCount} consolidated with existing CV evidence).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to merge skills.');
    } finally {
      setMergingSkills(false);
    }
  }

  const approvedCount = candidates.filter((c) => c.approved).length;

  return (
    <div className="space-y-8">
      {/* Stage A: Career Timeline & Gap Calculation */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-medium text-teal-700">Step 2 · Career Timeline &amp; Break Analysis</p>
            <h2 className="text-lg font-semibold text-slate-900">
              {careerGapSummary?.bannerMessage ||
                "We identified a career break in your professional timeline. Let's explore the skills and experiences you gained during this period."}
            </h2>
            <p className="text-sm text-slate-600">
              Studying, freelancing, volunteering, or running a business are recognized as productive
              experience—never unexplained gaps. ReEntry AI never invents missing CV dates.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingTimeline((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" />
            {editingTimeline ? 'Close Timeline Editor' : 'Verify / Edit Dates'}
          </button>
        </div>

        {/* KPI Strip for Timeline */}
        {careerGapSummary && (
          <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Recorded roles</span>
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <p className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {careerGapSummary.employmentPeriods.length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {careerGapSummary.lastEmploymentEndLabel
                  ? `Last role ended: ${careerGapSummary.lastEmploymentEndLabel}`
                  : 'Add start & end dates below'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Detected career breaks</span>
                <Clock className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <p className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {careerGapSummary.gaps.filter((g) => g.classification === 'career_break').length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {careerGapSummary.hasCareerBreak
                  ? `Total duration: ${careerGapSummary.totalGapText}`
                  : 'No unexplained breaks >= 3 months'}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Career-break skills saved</span>
                <ShieldCheck className="h-3.5 w-3.5 text-teal-700" />
              </div>
              <p className="mt-2 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                {
                  profile.skills.filter(
                    (s) => s.provenance === 'career_gap' || s.skillGroup === 'career_break'
                  ).length
                }
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {profile.gapAnalysisCompleted
                  ? 'Merged into your unified profile'
                  : 'Complete questionnaire below to add'}
              </p>
            </div>
          </div>
        )}

        {/* Timeline Verification Warning if CV lacked dates */}
        {careerGapSummary?.needsTimelineVerification && (
          <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <p>{careerGapSummary.timelineMessage}</p>
          </div>
        )}

        {timelineFeedback && (
          <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-xs text-green-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{timelineFeedback}</span>
          </div>
        )}

        {/* Employment Periods & Detected Gaps Summary */}
        {careerGapSummary && !editingTimeline && (
          <div className="grid grid-cols-1 gap-6 border-t border-slate-100 pt-5 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Previous Employment Periods</h3>
              {careerGapSummary.employmentPeriods.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  No dated employment entries found yet. Click &ldquo;Verify / Edit Dates&rdquo; to enter
                  your work history.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {careerGapSummary.employmentPeriods.map((period, idx) => (
                    <li key={`${period.organization}-${idx}`} className="py-2.5 first:pt-0 text-sm">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-slate-900">{period.role || 'Role'}</span>
                        <span className="font-mono text-xs text-slate-500 whitespace-nowrap">
                          {period.startLabel} – {period.endLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {period.organization} · {period.type}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900">Identified Career Breaks &amp; Intervals</h3>
              {careerGapSummary.gaps.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  No employment gaps of 3+ months were detected in your verified dates. You can still
                  complete the questionnaire below to capture additional learning or transferable skills.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {careerGapSummary.gaps.map((gap) => (
                    <li key={gap.id} className="py-2.5 first:pt-0 text-sm">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-slate-900">
                          {gap.startLabel} – {gap.endLabel}
                        </span>
                        <span
                          className={`font-mono text-xs font-semibold whitespace-nowrap ${
                            gap.classification === 'productive_overlap'
                              ? 'text-teal-700'
                              : 'text-amber-800'
                          }`}
                        >
                          {gap.durationText}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {gap.classification === 'productive_overlap'
                          ? 'Recognized productive interval (not counted as unexplained gap)'
                          : gap.isOngoing
                            ? 'Ongoing career break · Zero scoring penalty'
                            : 'Past career break · Zero scoring penalty'}
                      </p>
                      {gap.overlapNote && (
                        <p className="mt-0.5 text-xs text-teal-700">{gap.overlapNote}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Inline Editable Employment Timeline */}
        {editingTimeline && (
          <div className="border-t border-slate-200 pt-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Verify Employment Timeline</h3>
                <p className="text-xs text-slate-500">
                  Use format <span className="font-mono">YYYY-MM</span> (e.g.{' '}
                  <span className="font-mono">2019-01</span>) or <span className="font-mono">Present</span>.
                  Mark freelancing, volunteering, or business ownership accurately so they are never
                  classified as gaps.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddExperienceRow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Role
              </button>
            </div>

            {expDraft.length === 0 ? (
              <p className="text-xs text-slate-500">
                No roles listed yet. Click &ldquo;Add Role&rdquo; to enter your employment history.
              </p>
            ) : (
              <div className="space-y-3">
                {expDraft.map((exp, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 md:grid-cols-12"
                  >
                    <input
                      type="text"
                      value={exp.role}
                      onChange={(e) => handleUpdateExp(idx, { role: e.target.value })}
                      placeholder="Job Role / Title"
                      className="md:col-span-3 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={exp.organization}
                      onChange={(e) => handleUpdateExp(idx, { organization: e.target.value })}
                      placeholder="Company / Organization"
                      className="md:col-span-3 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={exp.startDate ?? ''}
                      onChange={(e) => handleUpdateExp(idx, { startDate: e.target.value })}
                      placeholder="Start (YYYY-MM)"
                      className="md:col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={exp.endDate ?? ''}
                      onChange={(e) => handleUpdateExp(idx, { endDate: e.target.value })}
                      placeholder="End (YYYY-MM / Present)"
                      className="md:col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                    />
                    <div className="md:col-span-2 flex items-center gap-1.5">
                      <select
                        value={exp.type}
                        onChange={(e) =>
                          handleUpdateExp(idx, {
                            type: e.target.value as ExperienceItem['type'],
                          })
                        }
                        aria-label="Experience type"
                        className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
                      >
                        <option value="work">Work</option>
                        <option value="internship">Internship</option>
                        <option value="freelance">Freelance</option>
                        <option value="volunteering">Volunteering</option>
                        <option value="business">Business</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemoveExp(idx)}
                        aria-label="Remove role"
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setExpDraft(profile.experience ?? []);
                  setEditingTimeline(false);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingTimeline}
                onClick={handleSaveTimeline}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
              >
                {savingTimeline ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save Timeline &amp; Recalculate Gaps
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Stage B: Adaptive Gap-Period Activity Questionnaire */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
        <div className="border-b border-slate-100 pb-4">
          <p className="text-xs font-medium text-teal-700">Adaptive Career-Break Activity Discovery</p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">
            Your career break doesn&apos;t mean your skills stopped growing. Tell us what you&apos;ve been
            doing during this time.
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Share only what you feel comfortable sharing. ReEntry AI extracts skills strictly from the
            concrete tasks, tools, and learning you describe—never assuming skills or asking intrusive
            personal questions.
          </p>
        </div>

        {/* Question 1 */}
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              1. Which of the following activities were you involved in during your career break?
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">Select all that apply</p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {GAP_ACTIVITY_OPTIONS.map((option) => {
              const checked = answers.selectedActivities.includes(option);
              return (
                <label
                  key={option}
                  className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-xs transition-colors cursor-pointer ${
                    checked
                      ? 'border-teal-700 bg-teal-50/60 text-slate-900 font-medium'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleActivity(option)}
                    className="mt-0.5 h-3.5 w-3.5 accent-teal-700 shrink-0"
                  />
                  <span className="leading-snug">{option}</span>
                </label>
              );
            })}
          </div>
        </div>

        {/* Question 2 */}
        <div className="space-y-2 border-t border-slate-100 pt-5">
          <label htmlFor="gap-q2" className="block text-sm font-semibold text-slate-900">
            2. Can you briefly describe what you did in these activities?
          </label>
          <p className="text-xs text-slate-500">
            Examples: managing monthly budgets and expenses, coordinating schedules or vendors, running a
            home-based online store, tutoring students, organizing community events, or managing social
            media pages.
          </p>
          <textarea
            id="gap-q2"
            rows={4}
            value={answers.activitiesDescription}
            onChange={(e) => setAnswers({ ...answers, activitiesDescription: e.target.value })}
            placeholder="Describe concrete tasks, responsibilities, or deliverables you handled..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
          />
        </div>

        {/* Question 3 & Question 4 side by side */}
        <div className="grid grid-cols-1 gap-5 border-t border-slate-100 pt-5 lg:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="gap-q3" className="block text-sm font-semibold text-slate-900">
              3. Did you use any software, tools, platforms, or methods?
            </label>
            <p className="text-xs text-slate-500">
              Examples: Excel, Tally, Canva, Google Sheets, SQL, Python, WordPress, Shopify, Notion, CRM
              tools
            </p>
            <textarea
              id="gap-q3"
              rows={3}
              value={answers.toolsAndMethods}
              onChange={(e) => setAnswers({ ...answers, toolsAndMethods: e.target.value })}
              placeholder="List any tools, software, platforms, or structured methods you used..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="gap-q4" className="block text-sm font-semibold text-slate-900">
              4. Did you complete any courses, certifications, workshops, or projects?
            </label>
            <p className="text-xs text-slate-500">
              Examples: Coursera/Udemy certificates, Power BI dashboards, accounting refreshers, freelance
              deliverables
            </p>
            <textarea
              id="gap-q4"
              rows={3}
              value={answers.learningAndProjects}
              onChange={(e) => setAnswers({ ...answers, learningAndProjects: e.target.value })}
              placeholder="Mention courses, self-study topics, certifications, or independent projects..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>
        </div>

        {/* Adaptive AI Follow-Up Questions */}
        <div className="border-t border-slate-100 pt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Optional: Adaptive AI Follow-Up Questions
              </h3>
              <p className="text-xs text-slate-500">
                Generate tailored follow-up prompts based on your selected activities. You may skip any
                question at any time.
              </p>
            </div>
            <button
              type="button"
              disabled={generatingFollowUps}
              onClick={handleGenerateFollowUps}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {generatingFollowUps ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-teal-700" />
              )}
              {generatingFollowUps
                ? 'Generating Questions...'
                : answers.followUpQuestions.length > 0
                  ? 'Refresh Follow-Up Questions'
                  : 'Generate Follow-Up Questions'}
            </button>
          </div>

          {answers.followUpQuestions.length > 0 && (
            <div className="space-y-3">
              {answers.followUpQuestions.map((fq, idx) => (
                <div
                  key={fq.id}
                  className={`rounded-lg border p-4 space-y-2 ${
                    fq.skipped ? 'border-slate-200 bg-slate-50 opacity-70' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {idx + 1}. {fq.question}
                      </p>
                      {fq.rationale && (
                        <p className="mt-0.5 text-xs text-slate-500">{fq.rationale}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          followUpQuestions: prev.followUpQuestions.map((item) =>
                            item.id === fq.id ? { ...item, skipped: !item.skipped } : item
                          ),
                        }))
                      }
                      className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap cursor-pointer"
                    >
                      {fq.skipped ? 'Answer instead' : 'Skip question'}
                    </button>
                  </div>

                  {!fq.skipped && (
                    <textarea
                      rows={2}
                      value={fq.answer}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          followUpQuestions: prev.followUpQuestions.map((item) =>
                            item.id === fq.id ? { ...item, answer: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="Optional response..."
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Extract CTA */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5">
          <p className="text-xs text-slate-500">
            Every extracted skill will be shown for your review and confirmation before updating your
            profile.
          </p>
          <button
            type="button"
            disabled={extractingSkills}
            onClick={handleExtractSkills}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {extractingSkills ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {extractingSkills ? 'Extracting Transferable Skills...' : 'Extract Transferable Skills with AI'}
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {errorMsg}
          </div>
        )}
      </section>

      {/* Stage C: Review, Edit, and Approve Extracted Career-Break Skills */}
      {candidates.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Review &amp; Approve Extracted Career-Break Skills
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Edit any skill name, category, verification type, or evidence. Skills marked{' '}
                <strong>Potential</strong> are unchecked by default until you explicitly confirm them.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-teal-800 tabular-nums">
              {approvedCount} of {candidates.length} selected
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {candidates.map((cand) => (
              <div
                key={cand.id}
                className={`py-4 first:pt-1 grid grid-cols-1 gap-3 lg:grid-cols-12 items-start ${
                  cand.approved ? '' : 'opacity-65'
                }`}
              >
                <div className="lg:col-span-4 flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={cand.approved}
                    onChange={(e) => handleUpdateCandidate(cand.id, { approved: e.target.checked })}
                    aria-label={`Approve ${cand.name}`}
                    className="mt-1.5 h-4 w-4 accent-teal-700 shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <input
                      type="text"
                      value={cand.name}
                      onChange={(e) => handleUpdateCandidate(cand.id, { name: e.target.value })}
                      className="w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 focus:border-teal-700 focus:outline-none"
                    />
                    <p className="text-xs text-slate-500">
                      Source: {cand.source === 'education' ? 'Learning / Courses' : 'Career-Break Activity'}{' '}
                      · Confidence:{' '}
                      <span
                        className={
                          cand.confidence === 'high'
                            ? 'text-green-700 font-medium'
                            : cand.confidence === 'medium'
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-600'
                        }
                      >
                        {cand.confidence}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-3 grid grid-cols-2 gap-2">
                  <select
                    value={cand.category}
                    onChange={(e) =>
                      handleUpdateCandidate(cand.id, { category: e.target.value as SkillCategory })
                    }
                    aria-label={`Category for ${cand.name}`}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
                  >
                    {SKILL_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={cand.skillType}
                    onChange={(e) =>
                      handleUpdateCandidate(cand.id, {
                        skillType: e.target.value as SkillVerificationType,
                      })
                    }
                    aria-label={`Verification type for ${cand.name}`}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-teal-700 focus:outline-none"
                  >
                    {(Object.keys(SKILL_TYPE_LABELS) as SkillVerificationType[]).map((t) => (
                      <option key={t} value={t}>
                        {SKILL_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="lg:col-span-5 space-y-1">
                  <input
                    type="text"
                    value={cand.evidence}
                    onChange={(e) => handleUpdateCandidate(cand.id, { evidence: e.target.value })}
                    aria-label={`Evidence for ${cand.name}`}
                    className="w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 focus:border-teal-700 focus:outline-none"
                  />
                  <p className="text-xs text-slate-500">{cand.description}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
            <p className="text-xs text-slate-500">
              Duplicate skills already in your CV will be consolidated cleanly with combined evidence.
            </p>
            <button
              type="button"
              disabled={mergingSkills || approvedCount === 0}
              onClick={handleMergeApprovedSkills}
              className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-green-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {mergingSkills ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {mergingSkills
                ? 'Merging into Unified Profile...'
                : `Approve & Merge ${approvedCount} Skill${approvedCount === 1 ? '' : 's'}`}
            </button>
          </div>
        </section>
      )}

      {mergeFeedback && (
        <section className="flex flex-col gap-3 rounded-xl border border-green-200 bg-green-50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm text-green-900">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
            <div>
              <p className="font-semibold">{mergeFeedback}</p>
              <p className="mt-0.5 text-xs text-green-800">
                Review your Unified Skill Profile next to confirm and approve it before matching jobs.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToProfile}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review Unified Profile
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}
    </div>
  );
}
