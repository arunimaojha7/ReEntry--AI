import { useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  CareerGapSummary,
  ProfileSkill,
  SkillCategory,
  SkillGroup,
  UserProfile,
} from '../types/reentry';
import { api } from '../services/api';
import { SAMPLE_RETURNSHIP_CV_TEXT } from '../data/portalSamples';

interface ProfileViewProps {
  profile: UserProfile;
  completion: number;
  careerGapSummary: CareerGapSummary | null;
  onProfileUpdated: (
    profile: UserProfile,
    completion: number,
    careerGapSummary: CareerGapSummary
  ) => void;
  onGoToCareerGap: () => void;
  onGoToAnalysis: () => void;
}

const CATEGORY_LABELS: Record<SkillCategory, string> = {
  technical: 'Technical',
  domain: 'Domain-Specific',
  tools: 'Software & Tools',
  communication: 'Communication',
  leadership: 'Leadership',
  analytical: 'Analytical',
  transferable: 'Transferable',
  soft: 'Soft Skills',
};

const SKILL_GROUPS: Array<{ id: SkillGroup; title: string; subtitle: string }> = [
  {
    id: 'professional',
    title: 'A. Professional Skills',
    subtitle: 'Technical, domain, tool, and project-acquired competencies from prior roles and portfolio work',
  },
  {
    id: 'educational',
    title: 'B. Educational Skills',
    subtitle: 'Skills supported by academic degrees, online courses, workshops, and certifications',
  },
  {
    id: 'career_break',
    title: 'C. Career-Break Skills',
    subtitle: 'Verified competencies gained through documented activities during your career break',
  },
  {
    id: 'transferable',
    title: 'D. Transferable Skills',
    subtitle: 'Communication, leadership, analytical, coordination, and cross-domain strengths',
  },
];

const PROVENANCE_LABELS: Record<ProfileSkill['provenance'], string> = {
  explicit: 'Explicit in CV',
  inferred: 'Inferred from experience',
  project_acquired: 'Acquired via project',
  career_gap: 'Career-break activity',
  educational: 'Education / coursework',
};

const VERIFICATION_LABELS: Record<NonNullable<ProfileSkill['skillType']>, string> = {
  demonstrated: 'Demonstrated',
  learning_based: 'Learning-based',
  potential: 'Potential',
};

function resolveSkillGroup(skill: ProfileSkill): SkillGroup {
  if (skill.skillGroup) return skill.skillGroup;
  if (skill.provenance === 'career_gap') return 'career_break';
  if (skill.provenance === 'educational') return 'educational';
  if (
    skill.category === 'communication' ||
    skill.category === 'leadership' ||
    skill.category === 'transferable' ||
    skill.category === 'soft'
  ) {
    return 'transferable';
  }
  return 'professional';
}

export function ProfileView({
  profile,
  completion,
  careerGapSummary,
  onProfileUpdated,
  onGoToCareerGap,
  onGoToAnalysis,
}: ProfileViewProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedCv, setPastedCv] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Add new skill inline state
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState<SkillCategory>('technical');
  const [newSkillGroup, setNewSkillGroup] = useState<SkillGroup>('professional');
  const [newSkillEvidence, setNewSkillEvidence] = useState('');

  // Keep draft synced when profile updates externally (e.g., completing a project or career-gap merge)
  const syncSignature = `${profile.cvUploadedAt ?? ''}:${profile.skills.length}:${profile.profileApproved ? '1' : '0'}:${profile.gapAnalysisCompleted ? '1' : '0'}`;
  const [lastSyncedAt, setLastSyncedAt] = useState(syncSignature);
  if (syncSignature !== lastSyncedAt) {
    setDraft(profile);
    setLastSyncedAt(syncSignature);
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setUploading(true);
    try {
      const result = await api.uploadCvFile(file);
      setDraft(result.profile);
      setLastSyncedAt(
        `${result.profile.cvUploadedAt ?? ''}:${result.profile.skills.length}:${result.profile.profileApproved ? '1' : '0'}:${result.profile.gapAnalysisCompleted ? '1' : '0'}`
      );
      onProfileUpdated(result.profile, result.completion, result.careerGapSummary);
      setStatusMsg(
        `Extracted ${result.profile.skills.length} skills and structured profile from "${file.name}". Review and verify below — never assume every extracted item is final until you confirm.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to extract CV.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  async function handleExtractPastedText(text: string, filename: string) {
    setErrorMsg(null);
    setStatusMsg(null);
    setUploading(true);
    try {
      const result = await api.extractCvText(text, filename);
      setDraft(result.profile);
      setLastSyncedAt(
        `${result.profile.cvUploadedAt ?? ''}:${result.profile.skills.length}:${result.profile.profileApproved ? '1' : '0'}:${result.profile.gapAnalysisCompleted ? '1' : '0'}`
      );
      onProfileUpdated(result.profile, result.completion, result.careerGapSummary);
      setShowPasteBox(false);
      setPastedCv('');
      setStatusMsg(
        `Extracted ${result.profile.skills.length} skills using AI NLP extraction. Review your timeline and explore career-break skills next.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'CV extraction failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSaveChanges() {
    setErrorMsg(null);
    setStatusMsg(null);
    setSaving(true);
    try {
      const result = await api.saveProfile(draft);
      setDraft(result.profile);
      setLastSyncedAt(
        `${result.profile.cvUploadedAt ?? ''}:${result.profile.skills.length}:${result.profile.profileApproved ? '1' : '0'}:${result.profile.gapAnalysisCompleted ? '1' : '0'}`
      );
      onProfileUpdated(result.profile, result.completion, result.careerGapSummary);
      setStatusMsg('Unified profile changes saved to your local ReEntry AI database.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleApproveUnifiedProfile() {
    setErrorMsg(null);
    setStatusMsg(null);
    setApproving(true);
    try {
      // Save any pending edits first, then approve
      await api.saveProfile(draft);
      const res = await api.approveProfile();
      setDraft(res.profile);
      setLastSyncedAt(
        `${res.profile.cvUploadedAt ?? ''}:${res.profile.skills.length}:${res.profile.profileApproved ? '1' : '0'}:${res.profile.gapAnalysisCompleted ? '1' : '0'}`
      );
      onProfileUpdated(res.profile, res.completion, res.careerGapSummary);
      setStatusMsg(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to approve profile.');
    } finally {
      setApproving(false);
    }
  }

  function handleAddSkill() {
    const clean = newSkillName.trim();
    if (!clean) return;
    if (draft.skills.some((s) => s.name.toLowerCase() === clean.toLowerCase())) {
      setErrorMsg(`"${clean}" is already in your skill profile.`);
      return;
    }
    setErrorMsg(null);
    const provenance: ProfileSkill['provenance'] =
      newSkillGroup === 'career_break'
        ? 'career_gap'
        : newSkillGroup === 'educational'
          ? 'educational'
          : 'explicit';
    const evidence = newSkillEvidence.trim() || 'Added manually by user';
    const updated: UserProfile = {
      ...draft,
      skills: [
        ...draft.skills,
        {
          id: `skill-manual-${Date.now()}`,
          name: clean,
          category: newSkillCategory,
          provenance,
          skillGroup: newSkillGroup,
          skillType: newSkillGroup === 'educational' ? 'learning_based' : 'demonstrated',
          confidence: 'high',
          description: evidence,
          evidence,
          sources: [
            {
              sourceType:
                newSkillGroup === 'career_break'
                  ? 'career_gap'
                  : newSkillGroup === 'educational'
                    ? 'education'
                    : 'manual',
              label: 'User verified',
              evidence,
            },
          ],
        },
      ],
    };
    setDraft(updated);
    setNewSkillName('');
    setNewSkillEvidence('');
  }

  function handleRemoveSkill(skillId: string) {
    setDraft({
      ...draft,
      skills: draft.skills.filter((s) => s.id !== skillId),
    });
  }

  function handleUpdateSkill(skillId: string, patch: Partial<ProfileSkill>) {
    setDraft({
      ...draft,
      skills: draft.skills.map((s) => (s.id === skillId ? { ...s, ...patch } : s)),
    });
  }

  const categories: SkillCategory[] = [
    'technical',
    'domain',
    'tools',
    'communication',
    'leadership',
    'analytical',
    'transferable',
    'soft',
  ];

  return (
    <div className="space-y-8">
      {/* Unified Profile Ready / Approval Banner */}
      {draft.skills.length > 0 && (
        <section
          className={`rounded-xl border p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between ${
            draft.profileApproved
              ? 'border-green-200 bg-green-50/70'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-start gap-3">
            {draft.profileApproved ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
            ) : (
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" />
            )}
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {draft.profileApproved
                  ? 'Your ReEntry profile is ready! Your professional experience, learning, and skills gained during your career break are now part of your profile.'
                  : 'Review and approve your Unified Skill Profile'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                {draft.profileApproved
                  ? `Unified profile approved (${completion}% complete · ${draft.skills.length} consolidated skills). All future job matches evaluate this unified profile.`
                  : 'Verify your extracted CV skills, add any career-break skills, and confirm your profile so ReEntry AI matches jobs accurately.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!draft.gapAnalysisCompleted && (
              <button
                type="button"
                onClick={onGoToCareerGap}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
              >
                <Clock className="h-3.5 w-3.5 text-teal-700" />
                Explore Career-Break Skills
              </button>
            )}
            {draft.profileApproved ? (
              <button
                type="button"
                onClick={onGoToAnalysis}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap cursor-pointer"
              >
                Match Jobs Now
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={approving}
                onClick={handleApproveUnifiedProfile}
                className="inline-flex items-center gap-1.5 rounded-lg bg-green-700 px-4 py-2 text-xs font-medium text-white hover:bg-green-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                {approving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                Confirm &amp; Approve Unified Profile
              </button>
            )}
          </div>
        </section>
      )}

      {/* Career Break Detected Contextual Prompt */}
      {careerGapSummary && (careerGapSummary.hasCareerBreak || careerGapSummary.needsTimelineVerification) && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">
              {careerGapSummary.hasCareerBreak
                ? `${careerGapSummary.bannerMessage} (${careerGapSummary.totalGapText})`
                : careerGapSummary.timelineMessage}
            </p>
            <p className="text-xs text-slate-600">
              {careerGapSummary.lastEmploymentEndLabel
                ? `Last recorded employment ended ${careerGapSummary.lastEmploymentEndLabel}. `
                : ''}
              Surface transferable skills from learning, caregiving tasks, volunteering, or projects.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToCareerGap}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Career Gap Analysis
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}

      {/* CV Upload & Extraction Section */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Upload CV &amp; Initial Skill Extraction
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              Upload your resume in PDF, DOCX, or TXT format. ReEntry AI extracts employment dates,
              education, internships, certifications, projects, and categorized skills—without inventing
              dates or penalizing career breaks.
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs text-slate-500">Unified profile completeness</p>
            <p className="font-mono text-xl font-semibold text-slate-900 tabular-nums">{completion}%</p>
          </div>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) handleFileSelected(file);
          }}
          className="mt-5 flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-6 py-8 text-center"
        >
          <FileUp className="h-7 w-7 text-teal-700" />
          <p className="mt-3 text-sm font-medium text-slate-900">
            {uploading
              ? 'Reading document and extracting structured skills & timeline with AI...'
              : 'Drop your CV here, or select a PDF / DOCX file'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Supports PDF, DOCX, and TXT up to 5 MB · Personal contact details are excluded automatically
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
            className="hidden"
            onChange={(e) => handleFileSelected(e.target.files?.[0])}
          />

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
              {uploading ? 'Extracting CV...' : 'Choose PDF / DOCX File'}
            </button>

            <button
              type="button"
              disabled={uploading}
              onClick={() => setShowPasteBox((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <FileText className="h-4 w-4" />
              {showPasteBox ? 'Hide Text Input' : 'Paste CV Text'}
            </button>

            <button
              type="button"
              disabled={uploading}
              onClick={() =>
                handleExtractPastedText(SAMPLE_RETURNSHIP_CV_TEXT, 'ananya_sharma_returnship_cv.txt')
              }
              className="text-xs font-medium text-teal-700 underline-offset-4 hover:underline whitespace-nowrap cursor-pointer"
            >
              Try with sample career-return CV
            </button>
          </div>
        </div>

        {showPasteBox && (
          <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
            <label htmlFor="paste-cv-textarea" className="block text-sm font-medium text-slate-900">
              Paste your resume text for AI extraction
            </label>
            <textarea
              id="paste-cv-textarea"
              rows={7}
              value={pastedCv}
              onChange={(e) => setPastedCv(e.target.value)}
              placeholder="Paste your skills, work experience with dates, education, certifications, and projects here..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={uploading || pastedCv.trim().length < 40}
                onClick={() => handleExtractPastedText(pastedCv, 'pasted_cv.txt')}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Extract Skills from Text
              </button>
            </div>
          </div>
        )}

        {draft.cvFilename && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-teal-700 shrink-0" />
              <span>
                Active CV: <strong className="font-medium text-slate-900">{draft.cvFilename}</strong>
                {draft.cvUploadedAt ? ` · Extracted ${new Date(draft.cvUploadedAt).toLocaleString()}` : ''}
              </span>
            </div>
            <span className="text-slate-500">
              Stored locally in SQLite · Verified career-break &amp; project skills preserved across re-uploads
            </span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
      </section>

      {/* Unified User Skill Profile Section */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Unified User Skill Profile</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Consolidated skills from your CV, education, career-break activities, and completed projects.
              Edit, add, or remove any skill before approving.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveChanges}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap cursor-pointer"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Profile Changes
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="profile-name" className="block text-xs font-medium text-slate-700">
              Full Name (optional)
            </label>
            <input
              id="profile-name"
              type="text"
              value={draft.fullName}
              onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
              placeholder="e.g. Ananya Sharma"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="profile-headline" className="block text-xs font-medium text-slate-700">
              Professional Headline
            </label>
            <input
              id="profile-headline"
              type="text"
              value={draft.headline}
              onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
              placeholder="e.g. Data & Business Analyst"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="profile-summary" className="block text-xs font-medium text-slate-700">
            Competency Summary
          </label>
          <textarea
            id="profile-summary"
            rows={3}
            value={draft.summary}
            onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
            placeholder="Concise summary of your core capabilities and target domain..."
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
          />
        </div>

        {/* Add Skill Bar */}
        <div className="border-t border-slate-100 pt-5">
          <h3 className="text-sm font-semibold text-slate-900">Add a skill manually</h3>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12">
            <input
              type="text"
              value={newSkillName}
              onChange={(e) => setNewSkillName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSkill();
                }
              }}
              placeholder="Skill name (e.g. Power BI, Budgeting, SQL)"
              className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            />
            <select
              value={newSkillGroup}
              onChange={(e) => setNewSkillGroup(e.target.value as SkillGroup)}
              aria-label="Skill group"
              className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
            >
              <option value="professional">Professional</option>
              <option value="educational">Educational</option>
              <option value="career_break">Career-Break</option>
              <option value="transferable">Transferable</option>
            </select>
            <select
              value={newSkillCategory}
              onChange={(e) => setNewSkillCategory(e.target.value as SkillCategory)}
              aria-label="Skill category"
              className="md:col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-teal-700 focus:outline-none"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newSkillEvidence}
              onChange={(e) => setNewSkillEvidence(e.target.value)}
              placeholder="Supporting evidence / context"
              className="md:col-span-3 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none"
            />
            <button
              type="button"
              onClick={handleAddSkill}
              className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Skill
            </button>
          </div>
        </div>

        {/* Unified 4-Section Skill Profile */}
        <div className="space-y-6 pt-2">
          {SKILL_GROUPS.map((group) => {
            const items = draft.skills.filter((s) => resolveSkillGroup(s) === group.id);
            return (
              <div key={group.id} className="border-t border-slate-100 pt-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{group.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{group.subtitle}</p>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {items.length} {items.length === 1 ? 'skill' : 'skills'}
                  </span>
                </div>

                {items.length === 0 ? (
                  <div className="mt-2.5 flex items-center justify-between gap-3 text-xs text-slate-500">
                    <span>No skills recorded in this section yet.</span>
                    {group.id === 'career_break' && (
                      <button
                        type="button"
                        onClick={onGoToCareerGap}
                        className="font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                      >
                        Discover career-break skills
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100">
                    {items.map((skill) => {
                      const sources = skill.sources && skill.sources.length > 0 ? skill.sources : null;
                      return (
                        <div
                          key={skill.id}
                          className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <input
                                type="text"
                                value={skill.name}
                                onChange={(e) => handleUpdateSkill(skill.id, { name: e.target.value })}
                                aria-label={`Edit skill ${skill.name}`}
                                className="font-medium text-sm text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-teal-700 focus:outline-none py-0.5"
                              />
                              <span className="text-xs text-slate-500">
                                · {CATEGORY_LABELS[skill.category] ?? skill.category}
                              </span>
                              <span
                                className={`text-xs ${
                                  skill.provenance === 'project_acquired' || skill.provenance === 'career_gap'
                                    ? 'text-teal-700 font-medium'
                                    : skill.provenance === 'inferred'
                                      ? 'text-amber-700'
                                      : 'text-green-700'
                                }`}
                              >
                                · {PROVENANCE_LABELS[skill.provenance] ?? 'Verified'}
                              </span>
                              {skill.skillType && (
                                <span className="text-xs text-slate-500">
                                  · {VERIFICATION_LABELS[skill.skillType]}
                                </span>
                              )}
                            </div>

                            <p className="mt-0.5 text-xs text-slate-600">{skill.evidence}</p>

                            {sources && sources.length > 1 && (
                              <p className="mt-1 text-xs text-teal-800">
                                Consolidated sources ({sources.length}):{' '}
                                {sources.map((src) => src.label).join(' + ')}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveSkill(skill.id)}
                            aria-label={`Remove ${skill.name}`}
                            className="inline-flex items-center gap-1 self-start text-xs text-slate-400 hover:text-red-700 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Education, Experience, Certifications, CV Projects */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Work Experience, Internships &amp; Independent Work
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Dates calculate your timeline transparently — career breaks are never penalized in job
                scoring
              </p>
            </div>
            <button
              type="button"
              onClick={onGoToCareerGap}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap cursor-pointer"
            >
              Edit timeline
            </button>
          </div>
          {draft.experience.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Upload a CV to populate experience items.</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {draft.experience.map((exp, idx) => (
                <div key={`${exp.role}-${idx}`} className="py-3.5 first:pt-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{exp.role}</p>
                    <span className="font-mono text-xs text-slate-500 whitespace-nowrap">
                      {exp.startDate || exp.endDate
                        ? `${exp.startDate || '?'} – ${exp.endDate || 'Present'}`
                        : exp.duration || 'Dates unverified'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {exp.organization} · {exp.type}
                  </p>
                  {exp.highlights.length > 0 && (
                    <ul className="mt-2 space-y-1 text-xs text-slate-600 list-disc pl-4">
                      {exp.highlights.map((h, hIdx) => (
                        <li key={hIdx}>{h}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-semibold text-slate-900">Education</h3>
            {draft.education.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">No education records extracted yet.</p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100">
                {draft.education.map((edu, idx) => (
                  <div key={`${edu.degree}-${idx}`} className="py-2.5 first:pt-0">
                    <p className="text-sm font-medium text-slate-900">
                      {edu.degree} {edu.field ? `in ${edu.field}` : ''}
                    </p>
                    <p className="text-xs text-slate-500">
                      {edu.institution}{' '}
                      {edu.startDate || edu.endDate
                        ? `· ${edu.startDate || ''} – ${edu.endDate || ''}`
                        : edu.year
                          ? `· ${edu.year}`
                          : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-semibold text-slate-900">
              Certifications &amp; Portfolio Projects
            </h3>
            {draft.certifications.length === 0 && draft.projects.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                Certifications and projects from your CV or completed catalog work will appear here.
              </p>
            ) : (
              <div className="mt-3 space-y-4">
                {draft.certifications.length > 0 && (
                  <div>
                    <p className="text-xs font-medium text-slate-500">Certifications</p>
                    <ul className="mt-1.5 divide-y divide-slate-100">
                      {draft.certifications.map((c, idx) => (
                        <li key={`${c.name}-${idx}`} className="py-2 text-sm">
                          <span className="font-medium text-slate-900">{c.name}</span>
                          <span className="ml-2 text-xs text-slate-500">
                            · {c.issuer} {c.year ? `(${c.year})` : ''}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {draft.projects.length > 0 && (
                  <div className="border-t border-slate-100 pt-3">
                    <p className="text-xs font-medium text-slate-500">Portfolio &amp; Completed Projects</p>
                    <div className="mt-1.5 divide-y divide-slate-100">
                      {draft.projects.map((p, idx) => (
                        <div key={`${p.title}-${idx}`} className="py-2">
                          <p className="text-sm font-medium text-slate-900">{p.title}</p>
                          <p className="mt-0.5 text-xs text-slate-600">{p.description}</p>
                          {p.technologies.length > 0 && (
                            <p className="mt-1 text-xs text-slate-500">
                              Tools: {p.technologies.join(' · ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
