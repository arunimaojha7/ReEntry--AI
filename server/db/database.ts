import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ApplicationStatus,
  JobAnalysisRecord,
  ProjectCatalogItem,
  ProjectProgressStatus,
  ProjectWithProgress,
  ScoringWeights,
  UserProfile,
} from '../../src/types/reentry.ts';
import { DEVELOPER_PROJECT_CATALOG } from './projectCatalog.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'reentry.db');

let dbInstance: Database.Database | null = null;

export const DEFAULT_WEIGHTS: ScoringWeights = {
  technical: 40,
  domain: 20,
  experience: 20,
  education: 10,
  softSkills: 10,
};

export const EMPTY_PROFILE: UserProfile = {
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

export function getDb(): Database.Database {
  if (dbInstance) {
    return dbInstance;
  }

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS user_profile (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      full_name TEXT NOT NULL DEFAULT '',
      headline TEXT NOT NULL DEFAULT '',
      cv_filename TEXT,
      cv_raw_text TEXT NOT NULL DEFAULT '',
      profile_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scoring_weights (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      technical INTEGER NOT NULL DEFAULT 40,
      domain INTEGER NOT NULL DEFAULT 20,
      experience INTEGER NOT NULL DEFAULT 20,
      education INTEGER NOT NULL DEFAULT 10,
      soft_skills INTEGER NOT NULL DEFAULT 10,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      skills_covered_json TEXT NOT NULL,
      tools_json TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      estimated_time TEXT NOT NULL,
      instructions_json TEXT NOT NULL,
      resources_json TEXT NOT NULL,
      expected_outcomes_json TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'curated',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_project_progress (
      project_id TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'not_started',
      started_at TEXT,
      completed_at TEXT,
      notes TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS job_analyses (
      id TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      job_title TEXT NOT NULL,
      company_name TEXT NOT NULL,
      application_url TEXT NOT NULL DEFAULT '',
      raw_description TEXT NOT NULL,
      analysis_json TEXT NOT NULL,
      match_score INTEGER NOT NULL,
      recommendation_case TEXT NOT NULL,
      saved_to_tracker INTEGER NOT NULL DEFAULT 0,
      application_status TEXT,
      analyzed_at TEXT NOT NULL
    );
  `);

  const now = new Date().toISOString();

  // Initialize default profile row if absent
  const existingProfile = db.prepare('SELECT id FROM user_profile WHERE id = 1').get();
  if (!existingProfile) {
    db.prepare(
      `INSERT INTO user_profile (id, full_name, headline, cv_filename, cv_raw_text, profile_json, updated_at)
       VALUES (1, ?, ?, NULL, '', ?, ?)`
    ).run('', '', JSON.stringify(EMPTY_PROFILE), now);
  }

  // Initialize default scoring weights if absent
  const existingWeights = db.prepare('SELECT id FROM scoring_weights WHERE id = 1').get();
  if (!existingWeights) {
    db.prepare(
      `INSERT INTO scoring_weights (id, technical, domain, experience, education, soft_skills, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?)`
    ).run(
      DEFAULT_WEIGHTS.technical,
      DEFAULT_WEIGHTS.domain,
      DEFAULT_WEIGHTS.experience,
      DEFAULT_WEIGHTS.education,
      DEFAULT_WEIGHTS.softSkills,
      now
    );
  }

  // Seed developer-provided project database if empty
  const projectCountRow = db.prepare('SELECT COUNT(*) as count FROM projects').get() as { count: number };
  if (projectCountRow.count === 0) {
    const insertProject = db.prepare(`
      INSERT OR IGNORE INTO projects (
        id, title, category, description, skills_covered_json, tools_json,
        difficulty, estimated_time, instructions_json, resources_json,
        expected_outcomes_json, source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedAll = db.transaction((items: ProjectCatalogItem[]) => {
      for (const item of items) {
        insertProject.run(
          item.id,
          item.title,
          item.category,
          item.description,
          JSON.stringify(item.skillsCovered),
          JSON.stringify(item.tools),
          item.difficulty,
          item.estimatedTime,
          JSON.stringify(item.instructions),
          JSON.stringify(item.learningResources),
          JSON.stringify(item.expectedOutcomes),
          item.source,
          now
        );
      }
    });

    seedAll(DEVELOPER_PROJECT_CATALOG);
  }

  dbInstance = db;
  return db;
}

export function getUserProfile(): { profile: UserProfile; cvRawText: string } {
  const db = getDb();
  const row = db
    .prepare('SELECT profile_json, cv_raw_text FROM user_profile WHERE id = 1')
    .get() as { profile_json: string; cv_raw_text: string } | undefined;

  if (!row) {
    return { profile: { ...EMPTY_PROFILE }, cvRawText: '' };
  }

  try {
    return {
      profile: JSON.parse(row.profile_json) as UserProfile,
      cvRawText: row.cv_raw_text ?? '',
    };
  } catch {
    return { profile: { ...EMPTY_PROFILE }, cvRawText: '' };
  }
}

export function saveUserProfile(profile: UserProfile, cvRawText?: string): UserProfile {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = getUserProfile();
  const rawText = cvRawText !== undefined ? cvRawText : existing.cvRawText;

  db.prepare(
    `UPDATE user_profile
     SET full_name = ?, headline = ?, cv_filename = ?, cv_raw_text = ?, profile_json = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    profile.fullName,
    profile.headline,
    profile.cvFilename,
    rawText,
    JSON.stringify(profile),
    now
  );

  return profile;
}

export function getScoringWeights(): ScoringWeights {
  const db = getDb();
  const row = db
    .prepare('SELECT technical, domain, experience, education, soft_skills FROM scoring_weights WHERE id = 1')
    .get() as
    | {
        technical: number;
        domain: number;
        experience: number;
        education: number;
        soft_skills: number;
      }
    | undefined;

  if (!row) {
    return { ...DEFAULT_WEIGHTS };
  }

  return {
    technical: row.technical,
    domain: row.domain,
    experience: row.experience,
    education: row.education,
    softSkills: row.soft_skills,
  };
}

export function saveScoringWeights(weights: ScoringWeights): ScoringWeights {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE scoring_weights
     SET technical = ?, domain = ?, experience = ?, education = ?, soft_skills = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    weights.technical,
    weights.domain,
    weights.experience,
    weights.education,
    weights.softSkills,
    now
  );
  return weights;
}

export function getAllProjectsWithProgress(): ProjectWithProgress[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT p.*, up.status, up.started_at, up.completed_at, up.notes
       FROM projects p
       LEFT JOIN user_project_progress up ON p.id = up.project_id
       ORDER BY p.category ASC, p.title ASC`
    )
    .all() as Array<{
    id: string;
    title: string;
    category: string;
    description: string;
    skills_covered_json: string;
    tools_json: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    estimated_time: string;
    instructions_json: string;
    resources_json: string;
    expected_outcomes_json: string;
    source: 'curated' | 'custom';
    status: ProjectProgressStatus | null;
    started_at: string | null;
    completed_at: string | null;
    notes: string | null;
  }>;

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    description: row.description,
    skillsCovered: JSON.parse(row.skills_covered_json) as string[],
    tools: JSON.parse(row.tools_json) as string[],
    difficulty: row.difficulty,
    estimatedTime: row.estimated_time,
    instructions: JSON.parse(row.instructions_json) as string[],
    learningResources: JSON.parse(row.resources_json),
    expectedOutcomes: JSON.parse(row.expected_outcomes_json) as string[],
    source: row.source,
    status: row.status ?? 'not_started',
    startedAt: row.started_at ?? null,
    completedAt: row.completed_at ?? null,
    notes: row.notes ?? '',
  }));
}

export function upsertCustomProjects(projects: ProjectCatalogItem[]): number {
  const db = getDb();
  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO projects (
      id, title, category, description, skills_covered_json, tools_json,
      difficulty, estimated_time, instructions_json, resources_json,
      expected_outcomes_json, source, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'custom', ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      category = excluded.category,
      description = excluded.description,
      skills_covered_json = excluded.skills_covered_json,
      tools_json = excluded.tools_json,
      difficulty = excluded.difficulty,
      estimated_time = excluded.estimated_time,
      instructions_json = excluded.instructions_json,
      resources_json = excluded.resources_json,
      expected_outcomes_json = excluded.expected_outcomes_json
  `);

  const insertMany = db.transaction((items: ProjectCatalogItem[]) => {
    for (const item of items) {
      stmt.run(
        item.id,
        item.title,
        item.category,
        item.description,
        JSON.stringify(item.skillsCovered),
        JSON.stringify(item.tools),
        item.difficulty,
        item.estimatedTime,
        JSON.stringify(item.instructions),
        JSON.stringify(item.learningResources),
        JSON.stringify(item.expectedOutcomes),
        now
      );
    }
  });

  insertMany(projects);
  return projects.length;
}

export function updateProjectProgress(
  projectId: string,
  status: ProjectProgressStatus,
  notes?: string,
  options?: {
    confirmedSkills?: string[];
    evidence?: string;
    addToProfile?: boolean;
  }
): ProjectWithProgress | null {
  const db = getDb();
  const projectExists = db.prepare('SELECT id FROM projects WHERE id = ?').get(projectId);
  if (!projectExists) {
    return null;
  }

  const existing = db
    .prepare('SELECT status, started_at, completed_at, notes FROM user_project_progress WHERE project_id = ?')
    .get(projectId) as
    | { status: string; started_at: string | null; completed_at: string | null; notes: string }
    | undefined;

  const now = new Date().toISOString();
  const startedAt =
    status === 'in_progress' || status === 'completed'
      ? existing?.started_at ?? now
      : null;
  const completedAt = status === 'completed' ? existing?.completed_at ?? now : null;
  const finalNotes = notes !== undefined ? notes : existing?.notes ?? '';

  db.prepare(
    `INSERT INTO user_project_progress (project_id, status, started_at, completed_at, notes)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(project_id) DO UPDATE SET
       status = excluded.status,
       started_at = excluded.started_at,
       completed_at = excluded.completed_at,
       notes = excluded.notes`
  ).run(projectId, status, startedAt, completedAt, finalNotes);

  const allProjects = getAllProjectsWithProgress();
  const updated = allProjects.find((p) => p.id === projectId) ?? null;

  // Update the user's unified skill profile ONLY after user explicitly confirms skills and provides evidence
  if (
    updated &&
    status === 'completed' &&
    options?.addToProfile &&
    Array.isArray(options.confirmedSkills) &&
    options.confirmedSkills.length > 0
  ) {
    const { profile } = getUserProfile();
    const evidenceText =
      (options.evidence ?? finalNotes).trim() ||
      `Completed practical project: ${updated.title}`;

    const skillIndexByName = new Map<string, number>();
    profile.skills.forEach((s, idx) => {
      skillIndexByName.set(s.name.trim().toLowerCase(), idx);
    });

    for (const rawSkill of options.confirmedSkills) {
      const skillName = rawSkill.trim();
      if (!skillName) continue;
      const key = skillName.toLowerCase();
      const newSource = {
        sourceType: 'project' as const,
        label: `Completed Project: ${updated.title}`,
        evidence: evidenceText,
      };

      const existingIdx = skillIndexByName.get(key);
      if (existingIdx !== undefined) {
        const existingSkill = profile.skills[existingIdx];
        const prevSources = existingSkill.sources ?? [
          {
            sourceType: 'cv' as const,
            label: existingSkill.provenance === 'career_gap' ? 'Career-Break Activity' : 'CV',
            evidence: existingSkill.evidence,
          },
        ];
        if (!prevSources.some((src) => src.label === newSource.label)) {
          existingSkill.sources = [...prevSources, newSource];
        }
        existingSkill.skillType = 'demonstrated';
        existingSkill.confidence = 'high';
      } else {
        profile.skills.push({
          id: `skill-proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: skillName,
          category: 'technical',
          provenance: 'project_acquired',
          skillGroup: 'professional',
          skillType: 'demonstrated',
          confidence: 'high',
          evidence: evidenceText,
          description: `Demonstrated by completing ${updated.title}`,
          sources: [newSource],
        });
        skillIndexByName.set(key, profile.skills.length - 1);
      }
    }

    // Also add project entry to profile.projects if not already present
    const alreadyInProfileProjects = profile.projects.some(
      (p) => p.title.trim().toLowerCase() === updated.title.trim().toLowerCase()
    );
    if (!alreadyInProfileProjects) {
      profile.projects.push({
        title: updated.title,
        description: evidenceText,
        technologies: updated.tools,
      });
    }

    saveUserProfile(profile);
  }

  return updated;
}

export function saveJobAnalysis(record: JobAnalysisRecord, rawDescription: string): JobAnalysisRecord {
  const db = getDb();
  db.prepare(
    `INSERT INTO job_analyses (
      id, platform, job_title, company_name, application_url, raw_description,
      analysis_json, match_score, recommendation_case, saved_to_tracker,
      application_status, analyzed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    record.id,
    record.platform,
    record.jobTitle,
    record.companyName,
    record.applicationUrl,
    rawDescription,
    JSON.stringify(record),
    record.matchScore,
    record.recommendationCase,
    record.savedToTracker ? 1 : 0,
    record.applicationStatus,
    record.analyzedAt
  );
  return record;
}

export function getAllJobAnalyses(): JobAnalysisRecord[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT analysis_json, saved_to_tracker, application_status
       FROM job_analyses
       ORDER BY analyzed_at DESC`
    )
    .all() as Array<{
    analysis_json: string;
    saved_to_tracker: number;
    application_status: ApplicationStatus | null;
  }>;

  return rows.map((row) => {
    const parsed = JSON.parse(row.analysis_json) as JobAnalysisRecord;
    return {
      ...parsed,
      savedToTracker: row.saved_to_tracker === 1,
      applicationStatus: row.application_status,
    };
  });
}

export function getJobAnalysisById(id: string): JobAnalysisRecord | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT analysis_json, saved_to_tracker, application_status
       FROM job_analyses
       WHERE id = ?`
    )
    .get(id) as
    | {
        analysis_json: string;
        saved_to_tracker: number;
        application_status: ApplicationStatus | null;
      }
    | undefined;

  if (!row) return null;
  const parsed = JSON.parse(row.analysis_json) as JobAnalysisRecord;
  return {
    ...parsed,
    savedToTracker: row.saved_to_tracker === 1,
    applicationStatus: row.application_status,
  };
}

export function getJobAnalysisWithRaw(
  id: string
): { analysis: JobAnalysisRecord; rawDescription: string } | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT analysis_json, raw_description, saved_to_tracker, application_status
       FROM job_analyses
       WHERE id = ?`
    )
    .get(id) as
    | {
        analysis_json: string;
        raw_description: string;
        saved_to_tracker: number;
        application_status: ApplicationStatus | null;
      }
    | undefined;

  if (!row) return null;
  const parsed = JSON.parse(row.analysis_json) as JobAnalysisRecord;
  return {
    analysis: {
      ...parsed,
      savedToTracker: row.saved_to_tracker === 1,
      applicationStatus: row.application_status,
    },
    rawDescription: row.raw_description,
  };
}

export function updateJobAnalysisRecord(record: JobAnalysisRecord): JobAnalysisRecord {
  const db = getDb();
  db.prepare(
    `UPDATE job_analyses
     SET analysis_json = ?, match_score = ?, recommendation_case = ?, analyzed_at = ?
     WHERE id = ?`
  ).run(
    JSON.stringify(record),
    record.matchScore,
    record.recommendationCase,
    record.analyzedAt,
    record.id
  );
  return record;
}

export function updateJobTracker(
  id: string,
  savedToTracker: boolean,
  applicationStatus: ApplicationStatus | null
): JobAnalysisRecord | null {
  const db = getDb();
  const existing = getJobAnalysisById(id);
  if (!existing) return null;

  const nextStatus = savedToTracker ? applicationStatus ?? 'saved' : null;
  const updated: JobAnalysisRecord = {
    ...existing,
    savedToTracker,
    applicationStatus: nextStatus,
  };

  db.prepare(
    `UPDATE job_analyses
     SET saved_to_tracker = ?, application_status = ?, analysis_json = ?
     WHERE id = ?`
  ).run(savedToTracker ? 1 : 0, nextStatus, JSON.stringify(updated), id);

  return updated;
}

export function deleteJobAnalysis(id: string): boolean {
  const db = getDb();
  const res = db.prepare('DELETE FROM job_analyses WHERE id = ?').run(id);
  return res.changes > 0;
}
