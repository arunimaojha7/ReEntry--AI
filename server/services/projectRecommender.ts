import type {
  NotDemonstratedSkillDetail,
  PartialSkillDetail,
  ProjectWithProgress,
  RecommendedProjectMatch,
} from '../../src/types/reentry.ts';

/**
 * Normalize skill labels for accurate deterministic matching against the
 * developer-provided SQLite project database.
 */
const SKILL_SYNONYM_GROUPS: string[][] = [
  ['power bi', 'powerbi', 'microsoft power bi', 'dax', 'power query'],
  ['tableau', 'tableau public', 'tableau desktop'],
  ['advanced sql', 'sql', 'postgresql', 'postgres', 'mysql', 't-sql', 'sqlite', 'window functions'],
  ['data visualization', 'data viz', 'dashboard design', 'dashboarding', 'bi dashboard', 'business intelligence', 'looker studio'],
  ['python', 'python 3', 'pandas', 'numpy', 'exploratory data analysis', 'eda'],
  ['excel', 'advanced excel', 'microsoft excel', 'pivot tables', 'financial modeling', 'spreadsheets'],
  ['react', 'react.js', 'reactjs', 'frontend development', 'frontend'],
  ['typescript', 'ts', 'javascript', 'js', 'es6'],
  ['node.js', 'nodejs', 'express', 'express.js', 'backend development'],
  ['rest apis', 'rest api', 'restful api', 'api design', 'apis'],
  ['fastapi', 'flask', 'python backend', 'pydantic'],
  ['docker', 'containers', 'containerization', 'docker compose'],
  ['ci/cd', 'cicd', 'github actions', 'devops', 'continuous integration'],
  ['aws', 'amazon web services', 'cloud architecture', 'cloud deployment', 'terraform', 'infrastructure as code'],
  ['machine learning', 'ml', 'scikit-learn', 'sklearn', 'predictive modeling', 'statistics', 'statistical analysis'],
  ['test automation', 'playwright', 'selenium', 'cypress', 'qa testing', 'qa automation', 'api testing'],
  ['product management', 'product strategy', 'roadmap planning', 'prd', 'a/b testing'],
  ['agile', 'scrum', 'jira', 'project management', 'program management', 'stakeholder management'],
  ['figma', 'ui/ux design', 'ux design', 'ui design', 'design systems', 'wireframing', 'prototyping', 'usability testing'],
  ['seo', 'google analytics', 'ga4', 'digital marketing', 'campaign analytics', 'content strategy'],
  ['people analytics', 'hr operations', 'talent acquisition', 'workforce planning'],
  ['java', 'spring boot', 'spring', 'microservices', 'junit'],
];

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9+#/\s.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getSynonymGroupIndices(skill: string): number[] {
  const norm = normalize(skill);
  const matches: number[] = [];
  for (let i = 0; i < SKILL_SYNONYM_GROUPS.length; i++) {
    const group = SKILL_SYNONYM_GROUPS[i];
    if (group.some((term) => norm === term || norm.includes(term) || term.includes(norm))) {
      matches.push(i);
    }
  }
  return matches;
}

function skillsOverlap(gapSkill: string, projectSkill: string): boolean {
  const a = normalize(gapSkill);
  const b = normalize(projectSkill);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))) {
    return true;
  }

  // Check curated synonym groups
  const groupsA = getSynonymGroupIndices(a);
  if (groupsA.length > 0) {
    const groupsB = new Set(getSynonymGroupIndices(b));
    if (groupsA.some((g) => groupsB.has(g))) {
      return true;
    }
  }

  // Multi-word meaningful token overlap (>= 2 shared meaningful words)
  const stopWords = new Set(['and', 'the', 'for', 'with', 'data', 'skills', 'basic', 'advanced', 'tools']);
  const tokensA = new Set(a.split(' ').filter((t) => t.length >= 3 && !stopWords.has(t)));
  const tokensB = new Set(b.split(' ').filter((t) => t.length >= 3 && !stopWords.has(t)));
  let shared = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) shared++;
  }
  return shared >= 2;
}

/**
 * Dynamic Project Recommendation Engine:
 * Queries the developer-provided SQLite project database and applies a greedy
 * maximum-coverage ranking algorithm so recommended projects collectively bridge
 * the highest number of missing (Not demonstrated) and partially matching skills.
 * NEVER fabricates or generates projects via AI.
 */
export function recommendProjectsFromDatabase(
  allProjects: ProjectWithProgress[],
  notDemonstratedSkills: NotDemonstratedSkillDetail[],
  partialSkills: PartialSkillDetail[],
  maxRecommendations = 5
): RecommendedProjectMatch[] {
  if (allProjects.length === 0) return [];
  if (notDemonstratedSkills.length === 0 && partialSkills.length === 0) return [];

  interface Candidate {
    project: ProjectWithProgress;
    matchedMissing: string[];
    matchedPartial: string[];
    baseScore: number;
    coveredKeys: Set<string>;
  }

  const candidates: Candidate[] = [];

  for (const project of allProjects) {
    // Prefer projects the user has not already completed
    if (project.status === 'completed') continue;

    const projectSkillsAndTools = [...project.skillsCovered, ...project.tools];
    const matchedMissing: string[] = [];
    const matchedPartial: string[] = [];
    const coveredKeys = new Set<string>();
    let baseScore = 0;

    for (const gap of notDemonstratedSkills) {
      if (projectSkillsAndTools.some((ps) => skillsOverlap(gap.skill, ps))) {
        matchedMissing.push(gap.skill);
        coveredKeys.add(`missing:${normalize(gap.skill)}`);
        baseScore += gap.requirementLevel === 'mandatory' ? 30 : 18;
      }
    }

    for (const partial of partialSkills) {
      if (projectSkillsAndTools.some((ps) => skillsOverlap(partial.skill, ps))) {
        matchedPartial.push(partial.skill);
        coveredKeys.add(`partial:${normalize(partial.skill)}`);
        baseScore += partial.requirementLevel === 'mandatory' ? 14 : 9;
      }
    }

    if (matchedMissing.length > 0 || matchedPartial.length > 0) {
      // Slight boost if already in progress so the user sees continuity
      if (project.status === 'in_progress') {
        baseScore += 5;
      }
      candidates.push({
        project,
        matchedMissing: Array.from(new Set(matchedMissing)),
        matchedPartial: Array.from(new Set(matchedPartial)),
        baseScore,
        coveredKeys,
      });
    }
  }

  if (candidates.length === 0) return [];

  // Greedy set-cover selection: pick projects that maximize newly covered gap skills
  const selected: RecommendedProjectMatch[] = [];
  const alreadyCovered = new Set<string>();
  const remaining = [...candidates];

  while (selected.length < maxRecommendations && remaining.length > 0) {
    let bestIdx = 0;
    let bestCombinedScore = -1;
    let bestNewCount = 0;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      let newMissing = 0;
      let newPartial = 0;
      for (const k of cand.coveredKeys) {
        if (!alreadyCovered.has(k)) {
          if (k.startsWith('missing:')) newMissing++;
          else newPartial++;
        }
      }

      const marginalGain = newMissing * 35 + newPartial * 15;
      const combined = marginalGain > 0 ? marginalGain + cand.baseScore * 0.35 : cand.baseScore * 0.25;

      if (combined > bestCombinedScore) {
        bestCombinedScore = combined;
        bestIdx = i;
        bestNewCount = newMissing + newPartial;
      }
    }

    const chosen = remaining.splice(bestIdx, 1)[0];

    // If we already have >= 3 recommendations and this next project adds 0 new gap coverage, stop
    if (selected.length >= 3 && bestNewCount === 0) {
      break;
    }

    for (const k of chosen.coveredKeys) {
      alreadyCovered.add(k);
    }

    const totalPossibleGaps = Math.max(1, notDemonstratedSkills.length + partialSkills.length);
    const coverageRatio = (chosen.matchedMissing.length + chosen.matchedPartial.length * 0.6) / totalPossibleGaps;
    const relevanceScore = Math.min(99, Math.max(35, Math.round(coverageRatio * 100 + chosen.matchedMissing.length * 8)));

    selected.push({
      project: {
        id: chosen.project.id,
        title: chosen.project.title,
        category: chosen.project.category,
        description: chosen.project.description,
        skillsCovered: chosen.project.skillsCovered,
        tools: chosen.project.tools,
        difficulty: chosen.project.difficulty,
        estimatedTime: chosen.project.estimatedTime,
        instructions: chosen.project.instructions,
        learningResources: chosen.project.learningResources,
        expectedOutcomes: chosen.project.expectedOutcomes,
        source: chosen.project.source,
      },
      matchedMissingSkills: chosen.matchedMissing,
      matchedPartialSkills: chosen.matchedPartial,
      newlyCoveredCount: bestNewCount,
      relevanceScore,
      userStatus: chosen.project.status,
    });
  }

  return selected;
}
