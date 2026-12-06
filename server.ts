import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import JSZip from 'jszip';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_WEIGHTS,
  deleteJobAnalysis,
  getAllJobAnalyses,
  getAllProjectsWithProgress,
  getDb,
  getJobAnalysisById,
  getJobAnalysisWithRaw,
  getScoringWeights,
  getUserProfile,
  saveJobAnalysis,
  saveScoringWeights,
  saveUserProfile,
  updateJobAnalysisRecord,
  updateJobTracker,
  updateProjectProgress,
  upsertCustomProjects,
} from './server/db/database.ts';
import { parseCvBuffer } from './server/services/documentParser.ts';
import {
  analyzeJobAgainstProfile,
  extractSkillsFromCareerGapActivities,
  extractUserProfileFromCv,
  generateCareerGapFollowUpQuestions,
} from './server/services/aiService.ts';
import { calculateCareerGaps } from './server/services/careerGapAnalyzer.ts';
import { recommendProjectsFromDatabase } from './server/services/projectRecommender.ts';
import type {
  ApplicationStatus,
  CareerGapQuestionnaireAnswers,
  DashboardSummary,
  ExtractedGapSkillCandidate,
  JobAnalysisRecord,
  NotDemonstratedSkillDetail,
  PartialSkillDetail,
  ProfileSkill,
  ProjectCatalogItem,
  ProjectProgressStatus,
  ScoringWeights,
  SkillCategory,
  SkillConfidence,
  SkillGroup,
  SkillProvenance,
  SkillSourceEntry,
  SkillVerificationType,
  UserProfile,
} from './src/types/reentry.ts';

const portArgIndex = process.argv.indexOf('--port');
const cliPort = portArgIndex !== -1 ? Number(process.argv[portArgIndex + 1]) : NaN;
const PORT = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const EXTENSION_DIR = path.resolve(process.cwd(), 'chrome-extension');
const ALLOWED_EXTENSION_FILES = [
  'manifest.json',
  'background.js',
  'bridge.js',
  'content.js',
  'content.css',
  'popup.html',
  'popup.css',
  'popup.js',
  'README.md',
];

const VALID_SKILL_CATEGORIES = new Set<SkillCategory>([
  'technical',
  'domain',
  'tools',
  'soft',
  'communication',
  'leadership',
  'analytical',
  'transferable',
]);

const VALID_PROVENANCES = new Set<SkillProvenance>([
  'explicit',
  'inferred',
  'project_acquired',
  'career_gap',
  'educational',
]);

const VALID_SKILL_GROUPS = new Set<SkillGroup>([
  'professional',
  'educational',
  'career_break',
  'transferable',
]);

const VALID_SKILL_TYPES = new Set<SkillVerificationType>([
  'demonstrated',
  'learning_based',
  'potential',
]);

const VALID_CONFIDENCES = new Set<SkillConfidence>(['high', 'medium', 'low']);
const VALID_EXP_TYPES = new Set(['work', 'internship', 'freelance', 'volunteering', 'business']);

function sanitizeUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function defaultSkillGroup(category: SkillCategory, provenance: SkillProvenance): SkillGroup {
  if (provenance === 'career_gap') return 'career_break';
  if (provenance === 'educational') return 'educational';
  if (
    category === 'communication' ||
    category === 'leadership' ||
    category === 'transferable' ||
    category === 'soft'
  ) {
    return 'transferable';
  }
  return 'professional';
}

function sanitizeProfileSkill(raw: Partial<ProfileSkill>, idx: number): ProfileSkill | null {
  const name = String(raw?.name ?? '').trim().slice(0, 80);
  if (!name) return null;

  const category: SkillCategory = VALID_SKILL_CATEGORIES.has(raw?.category as SkillCategory)
    ? (raw.category as SkillCategory)
    : 'technical';
  const provenance: SkillProvenance = VALID_PROVENANCES.has(raw?.provenance as SkillProvenance)
    ? (raw.provenance as SkillProvenance)
    : 'explicit';
  const skillGroup: SkillGroup = VALID_SKILL_GROUPS.has(raw?.skillGroup as SkillGroup)
    ? (raw.skillGroup as SkillGroup)
    : defaultSkillGroup(category, provenance);
  const skillType: SkillVerificationType = VALID_SKILL_TYPES.has(raw?.skillType as SkillVerificationType)
    ? (raw.skillType as SkillVerificationType)
    : provenance === 'educational'
      ? 'learning_based'
      : 'demonstrated';
  const confidence: SkillConfidence = VALID_CONFIDENCES.has(raw?.confidence as SkillConfidence)
    ? (raw.confidence as SkillConfidence)
    : 'high';
  const evidence = String(raw?.evidence ?? 'Verified by user').trim().slice(0, 320);
  const description = String(raw?.description ?? evidence).trim().slice(0, 320);

  const validSourceTypes = new Set(['cv', 'education', 'career_gap', 'project', 'manual']);
  const sources: SkillSourceEntry[] = Array.isArray(raw?.sources)
    ? raw.sources
        .slice(0, 10)
        .map((src) => ({
          sourceType: (validSourceTypes.has(src?.sourceType)
            ? src.sourceType
            : 'cv') as SkillSourceEntry['sourceType'],
          label: String(src?.label ?? 'Profile').trim().slice(0, 120),
          evidence: String(src?.evidence ?? '').trim().slice(0, 320),
        }))
        .filter((src) => src.label.length > 0)
    : [
        {
          sourceType:
            provenance === 'career_gap'
              ? 'career_gap'
              : provenance === 'educational'
                ? 'education'
                : provenance === 'project_acquired'
                  ? 'project'
                  : 'cv',
          label:
            provenance === 'career_gap'
              ? 'Career-Break Activity'
              : provenance === 'educational'
                ? 'Education / Coursework'
                : provenance === 'project_acquired'
                  ? 'Completed Project'
                  : 'CV Profile',
          evidence,
        },
      ];

  return {
    id: String(raw?.id || `skill-${Date.now()}-${idx}`),
    name,
    category,
    provenance,
    skillGroup,
    skillType,
    confidence,
    description,
    evidence,
    sources,
  };
}

function sanitizeQuestionnaire(raw: unknown): CareerGapQuestionnaireAnswers | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<CareerGapQuestionnaireAnswers>;
  return {
    selectedActivities: Array.isArray(obj.selectedActivities)
      ? obj.selectedActivities.map((a) => String(a).trim().slice(0, 120)).filter(Boolean).slice(0, 20)
      : [],
    activitiesDescription: String(obj.activitiesDescription ?? '').trim().slice(0, 3000),
    toolsAndMethods: String(obj.toolsAndMethods ?? '').trim().slice(0, 1500),
    learningAndProjects: String(obj.learningAndProjects ?? '').trim().slice(0, 2000),
    followUpQuestions: Array.isArray(obj.followUpQuestions)
      ? obj.followUpQuestions.slice(0, 8).map((q, idx) => ({
          id: String(q?.id || `followup-${idx}`),
          question: String(q?.question ?? '').trim().slice(0, 400),
          rationale: String(q?.rationale ?? '').trim().slice(0, 260),
          answer: String(q?.answer ?? '').trim().slice(0, 1500),
          skipped: Boolean(q?.skipped),
        }))
      : [],
    updatedAt: obj.updatedAt ? String(obj.updatedAt) : new Date().toISOString(),
  };
}

function calculateProfileCompletion(profile: UserProfile): number {
  let score = 0;
  if (profile.cvFilename) score += 20;
  if (profile.fullName.trim() || profile.headline.trim()) score += 10;
  if (profile.skills.length >= 3) score += 20;
  else if (profile.skills.length > 0) score += 10;
  if (profile.experience.length > 0) score += 15;
  if (profile.education.length > 0) score += 10;
  if (profile.projects.length > 0 || profile.certifications.length > 0) score += 10;
  if (profile.gapAnalysisCompleted) score += 10;
  if (profile.profileApproved) score += 5;
  return Math.min(100, score);
}

function buildDashboardSummary(): DashboardSummary {
  const { profile } = getUserProfile();
  const analyses = getAllJobAnalyses();
  const allProjects = getAllProjectsWithProgress();
  const careerGapSummary = calculateCareerGaps(profile);

  const explicitSkillsCount = profile.skills.filter((s) => s.provenance === 'explicit').length;
  const inferredSkillsCount = profile.skills.filter((s) => s.provenance === 'inferred').length;
  const acquiredSkillsCount = profile.skills.filter((s) => s.provenance === 'project_acquired').length;
  const careerBreakSkillsCount = profile.skills.filter(
    (s) => s.provenance === 'career_gap' || s.skillGroup === 'career_break'
  ).length;

  const highMatchCount = analyses.filter((a) => a.matchScore > 75).length;

  const gapFrequency = new Map<string, { skill: string; count: number; mandatoryCount: number }>();
  const aggregatedMissing: NotDemonstratedSkillDetail[] = [];
  const aggregatedPartial: PartialSkillDetail[] = [];

  for (const job of analyses) {
    for (const gap of job.notDemonstratedSkills) {
      const key = gap.skill.trim().toLowerCase();
      const existing = gapFrequency.get(key);
      if (existing) {
        existing.count += 1;
        if (gap.requirementLevel === 'mandatory') existing.mandatoryCount += 1;
      } else {
        gapFrequency.set(key, {
          skill: gap.skill,
          count: 1,
          mandatoryCount: gap.requirementLevel === 'mandatory' ? 1 : 0,
        });
      }
      aggregatedMissing.push(gap);
    }
    for (const part of job.partialSkills) {
      aggregatedPartial.push(part);
    }
  }

  const topSkillGaps = Array.from(gapFrequency.values())
    .sort((a, b) => b.mandatoryCount - a.mandatoryCount || b.count - a.count)
    .slice(0, 8);

  const recommendedProjects = recommendProjectsFromDatabase(
    allProjects,
    aggregatedMissing,
    aggregatedPartial,
    4
  );

  return {
    profileCompletion: calculateProfileCompletion(profile),
    profileApproved: Boolean(profile.profileApproved),
    hasCv: Boolean(profile.cvFilename || profile.skills.length > 0),
    careerGapSummary,
    gapAnalysisCompleted: Boolean(profile.gapAnalysisCompleted),
    totalExtractedSkills: profile.skills.length,
    explicitSkillsCount,
    inferredSkillsCount,
    acquiredSkillsCount,
    careerBreakSkillsCount,
    jobsAnalyzedCount: analyses.length,
    highMatchCount,
    uniqueSkillGapsCount: gapFrequency.size,
    topSkillGaps,
    projectsInProgressCount: allProjects.filter((p) => p.status === 'in_progress').length,
    projectsCompletedCount: allProjects.filter((p) => p.status === 'completed').length,
    recommendedProjects,
    recentAnalyses: analyses.slice(0, 6),
  };
}

function mergeSkillsIntoProfile(
  existingSkills: ProfileSkill[],
  incomingSkills: ProfileSkill[]
): { skills: ProfileSkill[]; addedCount: number; updatedCount: number } {
  const merged: ProfileSkill[] = existingSkills.map((s) => ({
    ...s,
    sources: s.sources ? [...s.sources] : undefined,
  }));
  const indexByName = new Map<string, number>();
  merged.forEach((s, idx) => indexByName.set(s.name.trim().toLowerCase(), idx));

  let addedCount = 0;
  let updatedCount = 0;

  for (const incoming of incomingSkills) {
    const key = incoming.name.trim().toLowerCase();
    if (!key) continue;
    const existingIdx = indexByName.get(key);
    if (existingIdx !== undefined) {
      const target = merged[existingIdx];
      const existingSources: SkillSourceEntry[] = target.sources ?? [
        {
          sourceType:
            target.provenance === 'career_gap'
              ? 'career_gap'
              : target.provenance === 'educational'
                ? 'education'
                : target.provenance === 'project_acquired'
                  ? 'project'
                  : 'cv',
          label: target.provenance === 'career_gap' ? 'Career-Break Activity' : 'CV Profile',
          evidence: target.evidence,
        },
      ];
      const incomingSources = incoming.sources ?? [
        {
          sourceType: incoming.provenance === 'career_gap' ? 'career_gap' : 'education',
          label: incoming.provenance === 'career_gap' ? 'Career-Break Activity' : 'Education / Coursework',
          evidence: incoming.evidence,
        },
      ];
      for (const src of incomingSources) {
        if (!existingSources.some((e) => e.label === src.label && e.evidence === src.evidence)) {
          existingSources.push(src);
        }
      }
      target.sources = existingSources;
      // Upgrade verification type if newly demonstrated
      if (incoming.skillType === 'demonstrated') {
        target.skillType = 'demonstrated';
      }
      if (incoming.confidence === 'high') {
        target.confidence = 'high';
      }
      updatedCount += 1;
    } else {
      merged.push(incoming);
      indexByName.set(key, merged.length - 1);
      addedCount += 1;
    }
  }

  return { skills: merged, addedCount, updatedCount };
}

async function startServer() {
  getDb();

  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use(express.text({ type: 'text/plain', limit: '2mb' }));
  app.use((req, _res, next) => {
    if (typeof req.body === 'string' && req.body.trim().startsWith('{')) {
      try {
        req.body = JSON.parse(req.body);
      } catch {
        // leave body as string so route validation rejects invalid payloads cleanly
      }
    }
    next();
  });

  // Allow requests from same origin and Chrome Extension contexts only
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const appOrigin = sanitizeUrl(process.env.APP_URL)?.replace(/\/+$/, '');
    if (
      origin &&
      (origin.startsWith('chrome-extension://') ||
        origin === `http://localhost:${PORT}` ||
        origin === `http://127.0.0.1:${PORT}` ||
        (appOrigin && origin === appOrigin))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'reentry-ai-backend' });
  });

  app.get('/api/dashboard', (_req, res) => {
    try {
      const summary = buildDashboardSummary();
      const weights = getScoringWeights();
      res.json({ summary, weights });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load dashboard.' });
    }
  });

  app.get('/api/profile', (_req, res) => {
    try {
      const { profile } = getUserProfile();
      res.json({
        profile,
        completion: calculateProfileCompletion(profile),
        careerGapSummary: calculateCareerGaps(profile),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load profile.' });
    }
  });

  app.put('/api/profile', (req, res) => {
    try {
      const incoming = req.body?.profile as UserProfile | undefined;
      if (!incoming || typeof incoming !== 'object' || !Array.isArray(incoming.skills)) {
        res.status(400).json({ error: 'Valid profile object with skills array is required.' });
        return;
      }

      const { profile: existing } = getUserProfile();

      const sanitizedSkills = incoming.skills
        .slice(0, 250)
        .map((s, idx) => sanitizeProfileSkill(s, idx))
        .filter((s): s is ProfileSkill => s !== null);

      const sanitized: UserProfile = {
        fullName: String(incoming.fullName ?? '').slice(0, 120),
        headline: String(incoming.headline ?? '').slice(0, 180),
        summary: String(incoming.summary ?? '').slice(0, 2000),
        cvFilename: incoming.cvFilename ? String(incoming.cvFilename).slice(0, 140) : null,
        cvUploadedAt: incoming.cvUploadedAt ? String(incoming.cvUploadedAt) : null,
        skills: sanitizedSkills,
        education: Array.isArray(incoming.education)
          ? incoming.education.slice(0, 20).map((edu) => ({
              degree: String(edu?.degree ?? '').trim().slice(0, 140),
              institution: String(edu?.institution ?? '').trim().slice(0, 160),
              field: String(edu?.field ?? '').trim().slice(0, 120),
              year: String(edu?.year ?? '').trim().slice(0, 40),
              startDate: String(edu?.startDate ?? '').trim().slice(0, 30),
              endDate: String(edu?.endDate ?? '').trim().slice(0, 30),
            }))
          : [],
        experience: Array.isArray(incoming.experience)
          ? incoming.experience.slice(0, 30).map((exp) => ({
              role: String(exp?.role ?? '').trim().slice(0, 140),
              organization: String(exp?.organization ?? '').trim().slice(0, 160),
              duration: String(exp?.duration ?? '').trim().slice(0, 80),
              startDate: String(exp?.startDate ?? '').trim().slice(0, 30),
              endDate: String(exp?.endDate ?? '').trim().slice(0, 30),
              type: (VALID_EXP_TYPES.has(exp?.type)
                ? exp.type
                : 'work') as UserProfile['experience'][number]['type'],
              highlights: Array.isArray(exp?.highlights)
                ? exp.highlights.map((h) => String(h).trim().slice(0, 300)).filter(Boolean).slice(0, 12)
                : [],
            }))
          : [],
        certifications: Array.isArray(incoming.certifications) ? incoming.certifications.slice(0, 30) : [],
        projects: Array.isArray(incoming.projects) ? incoming.projects.slice(0, 30) : [],
        profileApproved:
          incoming.profileApproved !== undefined
            ? Boolean(incoming.profileApproved)
            : Boolean(existing.profileApproved),
        profileApprovedAt:
          incoming.profileApprovedAt !== undefined
            ? incoming.profileApprovedAt
              ? String(incoming.profileApprovedAt)
              : null
            : existing.profileApprovedAt ?? null,
        gapQuestionnaire:
          incoming.gapQuestionnaire !== undefined
            ? sanitizeQuestionnaire(incoming.gapQuestionnaire)
            : existing.gapQuestionnaire ?? null,
        gapAnalysisCompleted:
          incoming.gapAnalysisCompleted !== undefined
            ? Boolean(incoming.gapAnalysisCompleted)
            : Boolean(existing.gapAnalysisCompleted),
      };

      const saved = saveUserProfile(sanitized);
      res.json({
        profile: saved,
        completion: calculateProfileCompletion(saved),
        careerGapSummary: calculateCareerGaps(saved),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to save profile.' });
    }
  });

  app.post('/api/profile/approve', (_req, res) => {
    try {
      const { profile } = getUserProfile();
      if (profile.skills.length === 0) {
        res.status(400).json({ error: 'Add or extract at least one skill before approving your unified profile.' });
        return;
      }

      const updated: UserProfile = {
        ...profile,
        profileApproved: true,
        profileApprovedAt: new Date().toISOString(),
      };
      const saved = saveUserProfile(updated);
      res.json({
        profile: saved,
        completion: calculateProfileCompletion(saved),
        careerGapSummary: calculateCareerGaps(saved),
        message:
          'Your ReEntry profile is ready! Your professional experience, learning, and skills gained during your career break are now part of your profile.',
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to approve profile.' });
    }
  });

  app.post('/api/profile/upload-cv', upload.single('cv'), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please attach a PDF, DOCX, or TXT CV file.' });
        return;
      }

      const parsedDoc = await parseCvBuffer(req.file.buffer, req.file.originalname, req.file.mimetype);
      const extractedProfile = await extractUserProfileFromCv({
        text: parsedDoc.extractedText,
        pdfBase64: parsedDoc.pdfBase64,
        filename: parsedDoc.filename,
      });

      // Preserve any previously project-acquired and verified career-gap skills
      const { profile: previous } = getUserProfile();
      const preservedSkills = previous.skills.filter(
        (s) => s.provenance === 'project_acquired' || s.provenance === 'career_gap'
      );
      const { skills: consolidatedSkills } = mergeSkillsIntoProfile(extractedProfile.skills, preservedSkills);
      extractedProfile.skills = consolidatedSkills;
      extractedProfile.gapQuestionnaire = previous.gapQuestionnaire ?? null;
      extractedProfile.gapAnalysisCompleted = Boolean(previous.gapAnalysisCompleted);
      extractedProfile.profileApproved = false;
      extractedProfile.profileApprovedAt = null;

      const saved = saveUserProfile(extractedProfile, parsedDoc.extractedText);
      res.json({
        profile: saved,
        completion: calculateProfileCompletion(saved),
        careerGapSummary: calculateCareerGaps(saved),
        extractedCharacters: parsedDoc.extractedText.length,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'CV extraction failed.';
      const status = msg.includes('Unsupported') || msg.includes('Invalid') || msg.includes('limit') ? 400 : 500;
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/profile/extract-text', async (req, res) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const filename = typeof req.body?.filename === 'string' ? req.body.filename.trim() : 'pasted_cv.txt';
      if (text.length < 40) {
        res.status(400).json({ error: 'Please provide at least 40 characters of CV content to extract skills.' });
        return;
      }

      const extractedProfile = await extractUserProfileFromCv({
        text,
        filename: filename.slice(0, 120) || 'pasted_cv.txt',
      });

      const { profile: previous } = getUserProfile();
      const preservedSkills = previous.skills.filter(
        (s) => s.provenance === 'project_acquired' || s.provenance === 'career_gap'
      );
      const { skills: consolidatedSkills } = mergeSkillsIntoProfile(extractedProfile.skills, preservedSkills);
      extractedProfile.skills = consolidatedSkills;
      extractedProfile.gapQuestionnaire = previous.gapQuestionnaire ?? null;
      extractedProfile.gapAnalysisCompleted = Boolean(previous.gapAnalysisCompleted);
      extractedProfile.profileApproved = false;
      extractedProfile.profileApprovedAt = null;

      const saved = saveUserProfile(extractedProfile, text);
      res.json({
        profile: saved,
        completion: calculateProfileCompletion(saved),
        careerGapSummary: calculateCareerGaps(saved),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'CV text extraction failed.' });
    }
  });

  // =========================================================================
  // Career Gap Calculation & Adaptive Activity Questionnaire APIs
  // =========================================================================
  app.get('/api/career-gap/summary', (_req, res) => {
    try {
      const { profile } = getUserProfile();
      res.json({
        careerGapSummary: calculateCareerGaps(profile),
        profile,
        completion: calculateProfileCompletion(profile),
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to calculate career gaps.' });
    }
  });

  app.post('/api/career-gap/follow-up', async (req, res) => {
    try {
      const answers = sanitizeQuestionnaire(req.body?.answers);
      if (!answers) {
        res.status(400).json({ error: 'Questionnaire answers are required.' });
        return;
      }

      if (
        answers.selectedActivities.length === 0 &&
        answers.activitiesDescription.length < 10 &&
        answers.learningAndProjects.length < 10
      ) {
        res.status(400).json({
          error: 'Select at least one activity or describe what you worked on during your career break first.',
        });
        return;
      }

      const { profile } = getUserProfile();
      const summary = calculateCareerGaps(profile);

      const generated = await generateCareerGapFollowUpQuestions({
        selectedActivities: answers.selectedActivities,
        activitiesDescription: answers.activitiesDescription,
        toolsAndMethods: answers.toolsAndMethods,
        learningAndProjects: answers.learningAndProjects,
        gapDurationText: summary.totalGapText,
      });

      const followUpQuestions = generated.map((q) => ({
        ...q,
        answer: '',
        skipped: false,
      }));

      const updatedQuestionnaire: CareerGapQuestionnaireAnswers = {
        ...answers,
        followUpQuestions,
        updatedAt: new Date().toISOString(),
      };

      saveUserProfile({
        ...profile,
        gapQuestionnaire: updatedQuestionnaire,
      });

      res.json({ followUpQuestions });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to generate adaptive follow-up questions.',
      });
    }
  });

  app.post('/api/career-gap/extract-skills', async (req, res) => {
    try {
      const answers = sanitizeQuestionnaire(req.body?.answers);
      if (!answers) {
        res.status(400).json({ error: 'Questionnaire answers are required.' });
        return;
      }

      const combinedLength =
        answers.activitiesDescription.length +
        answers.toolsAndMethods.length +
        answers.learningAndProjects.length +
        answers.followUpQuestions
          .filter((f) => !f.skipped)
          .reduce((acc, f) => acc + f.answer.length, 0);

      if (combinedLength < 15) {
        res.status(400).json({
          error:
            'Please briefly describe the tasks, tools, courses, or projects you handled so ReEntry AI can extract accurate, evidence-based skills without assuming.',
        });
        return;
      }

      const { profile } = getUserProfile();
      const summary = calculateCareerGaps(profile);

      const candidates = await extractSkillsFromCareerGapActivities({
        answers,
        gapDurationText: summary.totalGapText,
        existingSkillNames: profile.skills.map((s) => s.name),
      });

      saveUserProfile({
        ...profile,
        gapQuestionnaire: answers,
      });

      res.json({ candidates });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to extract skills from career-break activities.',
      });
    }
  });

  app.post('/api/career-gap/merge-skills', (req, res) => {
    try {
      const rawCandidates = req.body?.approvedSkills as ExtractedGapSkillCandidate[] | undefined;
      const answers = sanitizeQuestionnaire(req.body?.answers);

      if (!Array.isArray(rawCandidates)) {
        res.status(400).json({ error: 'approvedSkills array is required.' });
        return;
      }

      const { profile } = getUserProfile();
      const incomingSkills: ProfileSkill[] = [];

      for (let i = 0; i < rawCandidates.length; i++) {
        const item = rawCandidates[i];
        if (!item || !item.approved) continue;
        const provenance: SkillProvenance = item.source === 'education' ? 'educational' : 'career_gap';
        const sanitized = sanitizeProfileSkill(
          {
            id: `skill-gap-${Date.now()}-${i}`,
            name: item.name,
            category: item.category,
            provenance,
            skillGroup: item.skillGroup,
            skillType: item.skillType,
            confidence: item.confidence,
            description: item.description,
            evidence: item.evidence || item.description,
            sources: [
              {
                sourceType: item.source === 'education' ? 'education' : 'career_gap',
                label:
                  item.source === 'education'
                    ? 'Career-Break Learning / Certification'
                    : 'Career-Break Experience',
                evidence: item.evidence || item.description,
              },
            ],
          },
          i
        );
        if (sanitized) incomingSkills.push(sanitized);
      }

      const { skills, addedCount, updatedCount } = mergeSkillsIntoProfile(profile.skills, incomingSkills);

      const updatedProfile: UserProfile = {
        ...profile,
        skills,
        gapQuestionnaire: answers ?? profile.gapQuestionnaire ?? null,
        gapAnalysisCompleted: true,
      };

      const saved = saveUserProfile(updatedProfile);
      res.json({
        profile: saved,
        completion: calculateProfileCompletion(saved),
        careerGapSummary: calculateCareerGaps(saved),
        addedCount,
        updatedCount,
        mergedCount: addedCount + updatedCount,
      });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to merge career-gap skills into profile.',
      });
    }
  });

  app.get('/api/settings/weights', (_req, res) => {
    res.json({ weights: getScoringWeights(), defaults: DEFAULT_WEIGHTS });
  });

  app.put('/api/settings/weights', (req, res) => {
    try {
      const w = req.body?.weights as Partial<ScoringWeights> | undefined;
      if (!w) {
        res.status(400).json({ error: 'Weights object is required.' });
        return;
      }

      const candidate: ScoringWeights = {
        technical: Math.round(Number(w.technical ?? 0)),
        domain: Math.round(Number(w.domain ?? 0)),
        experience: Math.round(Number(w.experience ?? 0)),
        education: Math.round(Number(w.education ?? 0)),
        softSkills: Math.round(Number(w.softSkills ?? 0)),
      };

      const values = Object.values(candidate);
      if (values.some((v) => !Number.isFinite(v) || v < 0 || v > 100)) {
        res.status(400).json({ error: 'Each weight must be an integer between 0 and 100.' });
        return;
      }

      const sum = values.reduce((acc, v) => acc + v, 0);
      if (sum !== 100) {
        res.status(400).json({ error: `Scoring weights must total 100% (currently ${sum}%).` });
        return;
      }

      const saved = saveScoringWeights(candidate);
      res.json({ weights: saved });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to update weights.' });
    }
  });

  function buildJobAnalysisRecord(params: {
    id: string;
    platform: string;
    applicationUrl: string;
    evaluation: Awaited<ReturnType<typeof analyzeJobAgainstProfile>>;
    weights: ScoringWeights;
    previousMatchScore?: number | null;
    reanalyzedAt?: string | null;
    savedToTracker?: boolean;
    applicationStatus?: ApplicationStatus | null;
  }): JobAnalysisRecord {
    const { evaluation } = params;
    const isHighMatch = evaluation.matchScore > 75;
    const allProjects = getAllProjectsWithProgress();

    const recommendedProjects = recommendProjectsFromDatabase(
      allProjects,
      evaluation.notDemonstratedSkills,
      evaluation.partialSkills,
      4
    );

    const statusLabel: JobAnalysisRecord['statusLabel'] = isHighMatch
      ? 'HIGH COMPATIBILITY'
      : evaluation.matchScore >= 50
        ? 'MODERATE COMPATIBILITY'
        : 'BUILDING READINESS';

    return {
      id: params.id,
      platform: params.platform,
      jobTitle: evaluation.extractedJob.jobTitle,
      companyName: evaluation.extractedJob.companyName,
      applicationUrl: params.applicationUrl,
      analyzedAt: new Date().toISOString(),
      matchScore: evaluation.matchScore,
      previousMatchScore: params.previousMatchScore ?? null,
      reanalyzedAt: params.reanalyzedAt ?? null,
      statusLabel,
      recommendationCase: isHighMatch ? 'APPLY_NOW' : 'UPSKILL_PROJECTS',
      recommendedAction: isHighMatch ? 'APPLY NOW' : 'BRIDGE SKILL GAPS WITH PROJECTS',
      headlineMessage: isHighMatch
        ? "You're a strong match for this opportunity!"
        : "You're not far from being job-ready for this opportunity. Let's bridge the gap!",
      gapEquityNotice: evaluation.gapEquityNotice,
      relevantExperienceSummary: evaluation.relevantExperienceSummary,
      strengtheningSkills: evaluation.strengtheningSkills,
      extractedJob: evaluation.extractedJob,
      breakdown: evaluation.breakdown,
      matchedSkills: evaluation.matchedSkills,
      relatedSkills: evaluation.relatedSkills,
      partialSkills: evaluation.partialSkills,
      notDemonstratedSkills: evaluation.notDemonstratedSkills,
      recommendedProjects: isHighMatch ? [] : recommendedProjects,
      savedToTracker: params.savedToTracker ?? false,
      applicationStatus: params.applicationStatus ?? null,
      weightsUsed: params.weights,
    };
  }

  app.post('/api/jobs/analyze', async (req, res) => {
    try {
      const rawJobText = typeof req.body?.rawJobText === 'string' ? req.body.rawJobText.trim() : '';
      const platform = typeof req.body?.platform === 'string' ? req.body.platform.trim().slice(0, 60) : 'Direct Portal';
      const hintTitle = typeof req.body?.jobTitle === 'string' ? req.body.jobTitle.trim().slice(0, 140) : undefined;
      const hintCompany = typeof req.body?.companyName === 'string' ? req.body.companyName.trim().slice(0, 120) : undefined;
      const hintLocation = typeof req.body?.location === 'string' ? req.body.location.trim().slice(0, 120) : undefined;
      const applicationUrl = sanitizeUrl(req.body?.applicationUrl);

      if (rawJobText.length < 50) {
        res.status(400).json({
          error: 'Job description is too short. Please provide the full job posting text (at least 50 characters).',
        });
        return;
      }

      const { profile } = getUserProfile();
      if (profile.skills.length === 0 && profile.experience.length === 0) {
        res.status(400).json({
          error: 'Please upload your CV or add skills in My Profile before running a job match analysis.',
        });
        return;
      }

      const weights = getScoringWeights();
      const evaluation = await analyzeJobAgainstProfile({
        rawJobText,
        platform,
        hintTitle,
        hintCompany,
        hintLocation,
        profile,
        weights,
      });

      const record = buildJobAnalysisRecord({
        id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        platform,
        applicationUrl,
        evaluation,
        weights,
      });

      const saved = saveJobAnalysis(record, rawJobText);
      res.json({ analysis: saved });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Job analysis failed.' });
    }
  });

  app.post('/api/jobs/:id/reanalyze', async (req, res) => {
    try {
      const existingData = getJobAnalysisWithRaw(req.params.id);
      if (!existingData) {
        res.status(404).json({ error: 'Job analysis not found.' });
        return;
      }

      const { profile } = getUserProfile();
      if (profile.skills.length === 0 && profile.experience.length === 0) {
        res.status(400).json({
          error: 'Your skill profile is empty. Add skills before re-analyzing this job.',
        });
        return;
      }

      const weights = getScoringWeights();
      const { analysis: prev, rawDescription } = existingData;
      const evaluation = await analyzeJobAgainstProfile({
        rawJobText: rawDescription,
        platform: prev.platform,
        hintTitle: prev.jobTitle,
        hintCompany: prev.companyName,
        hintLocation: prev.extractedJob.location,
        profile,
        weights,
      });

      const updatedRecord = buildJobAnalysisRecord({
        id: prev.id,
        platform: prev.platform,
        applicationUrl: prev.applicationUrl,
        evaluation,
        weights,
        previousMatchScore: prev.matchScore,
        reanalyzedAt: new Date().toISOString(),
        savedToTracker: prev.savedToTracker,
        applicationStatus: prev.applicationStatus,
      });

      const saved = updateJobAnalysisRecord(updatedRecord);
      res.json({ analysis: saved });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Job re-analysis failed.' });
    }
  });

  app.get('/api/jobs', (_req, res) => {
    try {
      res.json({ analyses: getAllJobAnalyses() });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to list job analyses.' });
    }
  });

  app.get('/api/jobs/:id', (req, res) => {
    const analysis = getJobAnalysisById(req.params.id);
    if (!analysis) {
      res.status(404).json({ error: 'Job analysis not found.' });
      return;
    }
    res.json({ analysis });
  });

  app.patch('/api/jobs/:id/tracker', (req, res) => {
    const savedToTracker = Boolean(req.body?.savedToTracker);
    const rawStatus = req.body?.applicationStatus;
    const validStatuses: ApplicationStatus[] = ['saved', 'applying', 'applied', 'interviewing'];
    const applicationStatus = validStatuses.includes(rawStatus) ? (rawStatus as ApplicationStatus) : null;

    const updated = updateJobTracker(req.params.id, savedToTracker, applicationStatus);
    if (!updated) {
      res.status(404).json({ error: 'Job analysis not found.' });
      return;
    }
    res.json({ analysis: updated });
  });

  app.delete('/api/jobs/:id', (req, res) => {
    const deleted = deleteJobAnalysis(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Job analysis not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.get('/api/projects', (_req, res) => {
    try {
      const projects = getAllProjectsWithProgress();
      const analyses = getAllJobAnalyses();

      const missing: NotDemonstratedSkillDetail[] = [];
      const partial: PartialSkillDetail[] = [];
      for (const a of analyses) {
        missing.push(...a.notDemonstratedSkills);
        partial.push(...a.partialSkills);
      }

      const recommended = recommendProjectsFromDatabase(projects, missing, partial, 6);
      res.json({ projects, recommended });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to load projects.' });
    }
  });

  app.post('/api/projects/import', (req, res) => {
    try {
      const items = req.body?.projects;
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Provide a non-empty JSON array of projects to import.' });
        return;
      }
      if (items.length > 100) {
        res.status(400).json({ error: 'Maximum 100 projects per import batch.' });
        return;
      }

      const sanitized: ProjectCatalogItem[] = [];
      for (let i = 0; i < items.length; i++) {
        const raw = items[i];
        if (!raw || typeof raw !== 'object') continue;
        const title = String(raw.title ?? '').trim().slice(0, 140);
        const description = String(raw.description ?? '').trim().slice(0, 1000);
        const skillsCovered = Array.isArray(raw.skillsCovered)
          ? raw.skillsCovered.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 20)
          : [];

        if (!title || !description || skillsCovered.length === 0) {
          res.status(400).json({
            error: `Project at index ${i} must include title, description, and non-empty skillsCovered array.`,
          });
          return;
        }

        const safeId = String(raw.id || `custom-${Date.now()}-${i}`)
          .replace(/[^a-zA-Z0-9_-]/g, '-')
          .slice(0, 80);

        const difficulty =
          raw.difficulty === 'Beginner' || raw.difficulty === 'Advanced'
            ? raw.difficulty
            : 'Intermediate';

        const resources = Array.isArray(raw.learningResources)
          ? raw.learningResources
              .map((r: { title?: unknown; url?: unknown; type?: unknown }) => ({
                title: String(r?.title ?? 'Resource').slice(0, 120),
                url: sanitizeUrl(r?.url),
                type:
                  r?.type === 'Documentation' || r?.type === 'Dataset' || r?.type === 'Tutorial'
                    ? r.type
                    : 'Guide',
              }))
              .filter((r: { url: string }) => r.url.length > 0)
          : [];

        sanitized.push({
          id: safeId,
          title,
          category: String(raw.category ?? 'Custom Catalog').trim().slice(0, 80),
          description,
          skillsCovered,
          tools: Array.isArray(raw.tools)
            ? raw.tools.map((t: unknown) => String(t).trim()).filter(Boolean).slice(0, 15)
            : [],
          difficulty,
          estimatedTime: String(raw.estimatedTime ?? '4–6 hours').trim().slice(0, 40),
          instructions: Array.isArray(raw.instructions)
            ? raw.instructions.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 15)
            : ['Complete the project deliverables and document outcomes in your portfolio.'],
          learningResources: resources,
          expectedOutcomes: Array.isArray(raw.expectedOutcomes)
            ? raw.expectedOutcomes.map((s: unknown) => String(s).trim()).filter(Boolean).slice(0, 10)
            : ['Portfolio artifact demonstrating the target skills.'],
          source: 'custom',
        });
      }

      const count = upsertCustomProjects(sanitized);
      res.json({ importedCount: count, projects: getAllProjectsWithProgress() });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to import projects.' });
    }
  });

  app.patch('/api/projects/:id/progress', (req, res) => {
    const rawStatus = req.body?.status;
    const validStatuses: ProjectProgressStatus[] = ['not_started', 'in_progress', 'completed'];
    if (!validStatuses.includes(rawStatus)) {
      res.status(400).json({ error: 'Invalid project status. Use not_started, in_progress, or completed.' });
      return;
    }

    const notes = typeof req.body?.notes === 'string' ? req.body.notes.slice(0, 1000) : undefined;
    const evidence = typeof req.body?.evidence === 'string' ? req.body.evidence.trim().slice(0, 500) : undefined;
    const addToProfile = Boolean(req.body?.addToProfile);
    const confirmedSkills = Array.isArray(req.body?.confirmedSkills)
      ? req.body.confirmedSkills
          .map((s: unknown) => String(s).trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 20)
      : undefined;

    if (rawStatus === 'completed' && addToProfile && (!evidence || evidence.length < 6)) {
      res.status(400).json({
        error: 'Please provide brief evidence or a portfolio link describing what you built before adding project skills to your profile.',
      });
      return;
    }

    const updated = updateProjectProgress(req.params.id, rawStatus as ProjectProgressStatus, notes, {
      confirmedSkills,
      evidence,
      addToProfile,
    });
    if (!updated) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    const { profile } = getUserProfile();
    res.json({ project: updated, profile });
  });

  function resolvePublicApiBaseUrl(req: express.Request): string {
    const envUrl = sanitizeUrl(process.env.APP_URL);
    if (envUrl && !envUrl.includes('MY_APP_URL')) {
      return envUrl.replace(/\/+$/, '');
    }
    const proto =
      (typeof req.headers['x-forwarded-proto'] === 'string'
        ? req.headers['x-forwarded-proto'].split(',')[0].trim()
        : '') ||
      req.protocol ||
      'http';
    const host =
      (typeof req.headers['x-forwarded-host'] === 'string'
        ? req.headers['x-forwarded-host'].split(',')[0].trim()
        : '') ||
      req.headers.host ||
      `localhost:${PORT}`;
    return `${proto}://${host}`.replace(/\/+$/, '');
  }

  // Expose Chrome Extension Manifest V3 files for inspection & ZIP download
  app.get('/api/extension/files', (req, res) => {
    try {
      const apiBaseUrl = resolvePublicApiBaseUrl(req);
      const files = ALLOWED_EXTENSION_FILES.map((filename) => {
        const resolved = path.resolve(EXTENSION_DIR, filename);
        if (!resolved.startsWith(EXTENSION_DIR + path.sep) || !fs.existsSync(resolved)) {
          return null;
        }
        let content = fs.readFileSync(resolved, 'utf8');
        if (filename === 'background.js' || filename === 'popup.js') {
          content = content.replaceAll('__DEFAULT_API_BASE_URL__', apiBaseUrl);
        }
        return {
          name: filename,
          content,
        };
      }).filter(Boolean);

      res.json({ files, apiBaseUrl });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to read extension files.' });
    }
  });

  app.get('/api/extension/download', async (req, res) => {
    try {
      const zip = new JSZip();
      const apiBaseUrl = resolvePublicApiBaseUrl(req);

      for (const filename of ALLOWED_EXTENSION_FILES) {
        const resolved = path.resolve(EXTENSION_DIR, filename);
        if (!resolved.startsWith(EXTENSION_DIR + path.sep) || !fs.existsSync(resolved)) {
          continue;
        }
        let content = fs.readFileSync(resolved, 'utf8');
        if (filename === 'background.js' || filename === 'popup.js') {
          content = content.replaceAll('__DEFAULT_API_BASE_URL__', apiBaseUrl);
        }
        zip.file(filename, content);
      }

      const buffer = await zip.generateAsync({ type: 'nodebuffer' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="reentry-ai-chrome-extension.zip"');
      res.send(buffer);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : 'Failed to package extension.' });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ReEntry AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ReEntry AI server:', err);
  process.exit(1);
});
