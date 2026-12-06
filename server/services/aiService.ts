import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  CareerGapQuestionnaireAnswers,
  DimensionBreakdown,
  ExtractedGapSkillCandidate,
  JobDescriptionExtracted,
  MatchedSkillDetail,
  NotDemonstratedSkillDetail,
  PartialSkillDetail,
  ProfileSkill,
  RelatedSkillDetail,
  ScoringWeights,
  SkillCategory,
  SkillConfidence,
  SkillGroup,
  SkillVerificationType,
  UserProfile,
} from '../../src/types/reentry.ts';

const GEMINI_MODEL = 'gemini-4-hydrogen';

const VALID_CATEGORIES = new Set<SkillCategory>([
  'technical',
  'domain',
  'tools',
  'soft',
  'communication',
  'leadership',
  'analytical',
  'transferable',
]);

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function normalizeCategory(raw: string): SkillCategory {
  const lower = (raw ?? '').trim().toLowerCase() as SkillCategory;
  return VALID_CATEGORIES.has(lower) ? lower : 'technical';
}

function normalizeConfidence(raw: string): SkillConfidence {
  const lower = (raw ?? '').trim().toLowerCase();
  if (lower === 'high' || lower === 'low') return lower;
  return 'medium';
}

function normalizeSkillType(raw: string): SkillVerificationType {
  const lower = (raw ?? '').trim().toLowerCase();
  if (lower === 'learning_based' || lower === 'potential') return lower;
  return 'demonstrated';
}

function normalizeSkillGroup(raw: string, fallback: SkillGroup): SkillGroup {
  const lower = (raw ?? '').trim().toLowerCase();
  if (
    lower === 'professional' ||
    lower === 'educational' ||
    lower === 'career_break' ||
    lower === 'transferable'
  ) {
    return lower;
  }
  return fallback;
}

export async function extractUserProfileFromCv(input: {
  text?: string;
  pdfBase64?: string;
  filename: string;
}): Promise<UserProfile> {
  const ai = getAiClient();

  const systemInstruction = `You are an objective, ethical CV skill-extraction engine for ReEntry AI, a platform supporting women returning to the workforce.

STRICT ETHICAL & EXTRACTION RULES:
1. Extract ONLY what is grounded in the provided CV document.
2. NEVER infer or assume skills solely from a degree title or job title (e.g., do NOT add "Python" or "Java" just because someone has a Computer Science degree unless actually mentioned in the CV).
3. NEVER invent employment or education dates. If a role or degree does not have a clear start or end date in the CV, leave startDate or endDate as an empty string "" so the user can verify the timeline.
4. Format known dates as "YYYY-MM" (e.g. "2019-01", "2022-06") or "Present" if currently ongoing. If only a year is given, use "YYYY" (e.g. "2019").
5. Categorize each skill into: "technical", "domain", "tools", "communication", "leadership", "analytical", "transferable", or "soft".
6. Classify each skill's group ("professional" | "educational" | "transferable"), verification type ("demonstrated" | "learning_based" | "potential"), and confidence ("high" | "medium" | "low").
7. Classify each experience item accurately into type: "work", "internship", "freelance", "volunteering", or "business". Do NOT include a "Career Break" line as a work item — leave actual employment/freelance/volunteering/business items cleanly separated.
8. NEVER penalize, flag negatively, or comment negatively on employment gaps, career breaks, maternity leave, or dates of unemployment.
9. Minimize PII: Do not extract phone numbers, home addresses, dates of birth, marital status, or personal ID numbers.`;

  const promptText = `Analyze the attached CV and convert it into a structured skill profile JSON including employment start/end dates, education dates, internships, certifications, projects, and categorized skills with supporting evidence.`;

  const contents = input.pdfBase64
    ? {
        parts: [
          {
            inlineData: {
              mimeType: 'application/pdf',
              data: input.pdfBase64,
            },
          },
          { text: promptText },
        ],
      }
    : `${promptText}\n\n--- CV DOCUMENT TEXT ---\n${(input.text ?? '').slice(0, 35000)}`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          fullName: { type: Type.STRING },
          headline: { type: Type.STRING },
          summary: { type: Type.STRING },
          skills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                category: {
                  type: Type.STRING,
                  description:
                    'One of: technical, domain, tools, communication, leadership, analytical, transferable, soft',
                },
                skillGroup: {
                  type: Type.STRING,
                  description: 'One of: professional, educational, transferable',
                },
                skillType: {
                  type: Type.STRING,
                  description: 'One of: demonstrated, learning_based, potential',
                },
                confidence: {
                  type: Type.STRING,
                  description: 'One of: high, medium, low',
                },
                provenance: {
                  type: Type.STRING,
                  description: 'One of: explicit, inferred, educational',
                },
                description: { type: Type.STRING },
                evidence: { type: Type.STRING },
              },
              required: [
                'name',
                'category',
                'skillGroup',
                'skillType',
                'confidence',
                'provenance',
                'description',
                'evidence',
              ],
            },
          },
          education: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                degree: { type: Type.STRING },
                institution: { type: Type.STRING },
                field: { type: Type.STRING },
                year: { type: Type.STRING },
                startDate: { type: Type.STRING, description: 'YYYY-MM or YYYY or empty string if absent' },
                endDate: { type: Type.STRING, description: 'YYYY-MM or YYYY or Present or empty string' },
              },
              required: ['degree', 'institution', 'field', 'year', 'startDate', 'endDate'],
            },
          },
          experience: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                role: { type: Type.STRING },
                organization: { type: Type.STRING },
                duration: { type: Type.STRING },
                startDate: { type: Type.STRING, description: 'YYYY-MM or YYYY or empty string if absent' },
                endDate: { type: Type.STRING, description: 'YYYY-MM or YYYY or Present or empty string' },
                type: {
                  type: Type.STRING,
                  description: 'One of: work, internship, freelance, volunteering, business',
                },
                highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['role', 'organization', 'duration', 'startDate', 'endDate', 'type', 'highlights'],
            },
          },
          certifications: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                issuer: { type: Type.STRING },
                year: { type: Type.STRING },
              },
              required: ['name', 'issuer', 'year'],
            },
          },
          projects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                description: { type: Type.STRING },
                technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['title', 'description', 'technologies'],
            },
          },
        },
        required: [
          'fullName',
          'headline',
          'summary',
          'skills',
          'education',
          'experience',
          'certifications',
          'projects',
        ],
      },
    },
  });

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    throw new Error('AI extraction returned an empty response. Please try again.');
  }

  const parsed = JSON.parse(rawJson) as Omit<UserProfile, 'cvFilename' | 'cvUploadedAt' | 'skills'> & {
    skills: Array<{
      name: string;
      category: string;
      skillGroup: string;
      skillType: string;
      confidence: string;
      provenance: string;
      description: string;
      evidence: string;
    }>;
  };

  const seen = new Set<string>();
  const normalizedSkills: ProfileSkill[] = [];
  const validExpTypes = new Set(['work', 'internship', 'freelance', 'volunteering', 'business']);

  for (let i = 0; i < (parsed.skills ?? []).length; i++) {
    const item = parsed.skills[i];
    const cleanName = (item.name ?? '').trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const category = normalizeCategory(item.category);
    const provenance: ProfileSkill['provenance'] =
      item.provenance === 'inferred'
        ? 'inferred'
        : item.provenance === 'educational'
          ? 'educational'
          : 'explicit';
    const fallbackGroup: SkillGroup =
      provenance === 'educational'
        ? 'educational'
        : category === 'communication' ||
            category === 'leadership' ||
            category === 'transferable' ||
            category === 'soft'
          ? 'transferable'
          : 'professional';

    const evidence = (item.evidence ?? 'Listed in CV').trim();
    normalizedSkills.push({
      id: `skill-${Date.now()}-${i}`,
      name: cleanName,
      category,
      provenance,
      skillGroup: normalizeSkillGroup(item.skillGroup, fallbackGroup),
      skillType: normalizeSkillType(item.skillType),
      confidence: normalizeConfidence(item.confidence),
      description: (item.description ?? evidence).trim(),
      evidence,
      sources: [
        {
          sourceType: provenance === 'educational' ? 'education' : 'cv',
          label: provenance === 'educational' ? 'CV Education / Certification' : `CV (${input.filename})`,
          evidence,
        },
      ],
    });
  }

  return {
    fullName: (parsed.fullName ?? '').trim(),
    headline: (parsed.headline ?? '').trim(),
    summary: (parsed.summary ?? '').trim(),
    cvFilename: input.filename,
    cvUploadedAt: new Date().toISOString(),
    skills: normalizedSkills,
    education: Array.isArray(parsed.education)
      ? parsed.education.map((edu) => ({
          degree: String(edu.degree ?? '').trim(),
          institution: String(edu.institution ?? '').trim(),
          field: String(edu.field ?? '').trim(),
          year: String(edu.year ?? '').trim(),
          startDate: String(edu.startDate ?? '').trim(),
          endDate: String(edu.endDate ?? '').trim(),
        }))
      : [],
    experience: Array.isArray(parsed.experience)
      ? parsed.experience.map((e) => ({
          role: String(e.role ?? '').trim(),
          organization: String(e.organization ?? '').trim(),
          duration: String(e.duration ?? '').trim(),
          startDate: String(e.startDate ?? '').trim(),
          endDate: String(e.endDate ?? '').trim(),
          type: (validExpTypes.has(e.type) ? e.type : 'work') as UserProfile['experience'][number]['type'],
          highlights: Array.isArray(e.highlights) ? e.highlights : [],
        }))
      : [],
    certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
    projects: Array.isArray(parsed.projects)
      ? parsed.projects.map((p) => ({
          title: String(p.title ?? '').trim(),
          description: String(p.description ?? '').trim(),
          technologies: Array.isArray(p.technologies) ? p.technologies : [],
        }))
      : [],
  };
}

export async function generateCareerGapFollowUpQuestions(input: {
  selectedActivities: string[];
  activitiesDescription: string;
  toolsAndMethods: string;
  learningAndProjects: string;
  gapDurationText: string;
}): Promise<Array<{ id: string; question: string; rationale: string }>> {
  const ai = getAiClient();

  const systemInstruction = `You are a supportive, respectful career advisor for ReEntry AI helping a woman articulate concrete transferable skills gained during her career break.

STRICT ETHICAL RULES:
1. Generate 2 to 4 brief, specific, adaptive follow-up questions tailored strictly to the activities she selected and described.
2. NEVER assume every woman performed the same tasks (e.g., do not assume caregiving automatically involved financial management unless asking openly).
3. NEVER ask intrusive, personal, or sensitive family/medical questions. Keep every question focused strictly on responsibilities, coordination, tools, learning, or deliverables.
4. Keep each question concise (1–2 sentences) and empowering, never patronizing.`;

  const userPrompt = `Career break duration: ${input.gapDurationText || 'Unspecified'}
Selected activities: ${input.selectedActivities.join(', ') || 'None specified'}
Description of what she did: ${input.activitiesDescription || 'Not provided yet'}
Tools, technologies, or methods used: ${input.toolsAndMethods || 'Not provided yet'}
Courses, certifications, or projects completed: ${input.learningAndProjects || 'Not provided yet'}

Generate 3 adaptive, respectful follow-up questions to uncover verifiable professional competencies.`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: userPrompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                rationale: {
                  type: Type.STRING,
                  description: 'Short 1-line explanation of which transferable competency this helps surface.',
                },
              },
              required: ['question', 'rationale'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{"questions":[]}').trim()) as {
    questions: Array<{ question: string; rationale: string }>;
  };

  return (parsed.questions ?? []).slice(0, 4).map((q, idx) => ({
    id: `followup-${Date.now()}-${idx}`,
    question: String(q.question ?? '').trim(),
    rationale: String(q.rationale ?? '').trim(),
  })).filter((q) => q.question.length > 0);
}

export async function extractSkillsFromCareerGapActivities(input: {
  answers: CareerGapQuestionnaireAnswers;
  gapDurationText: string;
  existingSkillNames: string[];
}): Promise<ExtractedGapSkillCandidate[]> {
  const ai = getAiClient();

  const systemInstruction = `You are the ReEntry AI Career-Break Transferable Skill Extractor.

NON-NEGOTIABLE ETHICAL & EVIDENCE RULES:
1. Evaluate ONLY the actual tasks, responsibilities, tools, courses, and projects described by the user.
2. NEVER assume unpaid caregiving automatically demonstrates professional skills; extract a skill ONLY if specific tasks (e.g., managing monthly budgets, coordinating recurring schedules, handling vendors) were actually described.
3. NEVER falsely classify someone as proficient in a skill merely because an activity might typically involve it.
4. Distinguish accurately between the 3 verification types:
   - "demonstrated": Directly supported by concrete tasks, deliverables, or recurring responsibilities described by the user.
   - "learning_based": Acquired through online courses, certifications, workshops, or structured self-study described by the user.
   - "potential": Plausibly suggested by the context, requiring explicit user confirmation before being treated as proven.
5. For every skill, specify:
   - name: concise professional skill name (e.g. "Budgeting", "Financial Planning", "Excel", "Data Analysis", "Project Coordination", "Client Management", "Digital Marketing", "Communication")
   - category: one of "technical", "domain", "tools", "communication", "leadership", "analytical", "transferable", "soft"
   - skillGroup: "educational" if acquired primarily via courses/certifications/study, "career_break" if gained through break responsibilities/business/freelancing/volunteering, or "transferable" if broadly cross-domain
   - description: concise explanation of how the user demonstrated or practiced it
   - source: "education" (if from courses/certifications/study) or "career_gap" (if from break activities/projects/freelancing/caregiving tasks)
   - skillType: "demonstrated" | "learning_based" | "potential"
   - confidence: "high" | "medium" | "low"
   - evidence: direct grounded reference to what the user wrote`;

  const answeredFollowUps = (input.answers.followUpQuestions ?? [])
    .filter((f) => !f.skipped && f.answer.trim().length > 0)
    .map((f) => `Q: ${f.question}\nA: ${f.answer.trim()}`)
    .join('\n\n');

  const userPrompt = `Analyze the user's career-break activity responses and extract verifiable, professionally relevant skills for her to review and approve.

Career Break Duration: ${input.gapDurationText || 'Not specified'}
Selected Activities: ${input.answers.selectedActivities.join(', ') || 'None'}
Detailed Responsibilities & Tasks: ${input.answers.activitiesDescription || 'None provided'}
Tools, Technologies, or Methods Used: ${input.answers.toolsAndMethods || 'None provided'}
Courses, Certifications, Projects, or Learning: ${input.answers.learningAndProjects || 'None provided'}
Adaptive Follow-Up Responses:
${answeredFollowUps || 'None provided'}

Existing CV Skills (for naming consistency — extract even if overlapping so we can merge supporting evidence cleanly): ${input.existingSkillNames.join(', ') || 'None yet'}`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: userPrompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          skills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                category: { type: Type.STRING },
                skillGroup: { type: Type.STRING },
                description: { type: Type.STRING },
                source: { type: Type.STRING, description: 'career_gap or education' },
                skillType: {
                  type: Type.STRING,
                  description: 'demonstrated, learning_based, or potential',
                },
                confidence: { type: Type.STRING, description: 'high, medium, or low' },
                evidence: { type: Type.STRING },
              },
              required: [
                'name',
                'category',
                'skillGroup',
                'description',
                'source',
                'skillType',
                'confidence',
                'evidence',
              ],
            },
          },
        },
        required: ['skills'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{"skills":[]}').trim()) as {
    skills: Array<{
      name: string;
      category: string;
      skillGroup: string;
      description: string;
      source: string;
      skillType: string;
      confidence: string;
      evidence: string;
    }>;
  };

  const seen = new Set<string>();
  const results: ExtractedGapSkillCandidate[] = [];

  for (let i = 0; i < (parsed.skills ?? []).length; i++) {
    const item = parsed.skills[i];
    const cleanName = (item.name ?? '').trim();
    if (!cleanName) continue;
    const key = cleanName.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const skillType = normalizeSkillType(item.skillType);
    const source: 'career_gap' | 'education' =
      item.source === 'education' || skillType === 'learning_based' ? 'education' : 'career_gap';

    results.push({
      id: `gap-skill-${Date.now()}-${i}`,
      name: cleanName,
      category: normalizeCategory(item.category),
      skillGroup: normalizeSkillGroup(
        item.skillGroup,
        source === 'education' ? 'educational' : 'career_break'
      ),
      description: (item.description ?? '').trim(),
      source,
      skillType,
      confidence: normalizeConfidence(item.confidence),
      evidence: (item.evidence ?? '').trim(),
      // Pre-select demonstrated & learning-based; require explicit user opt-in for "potential"
      approved: skillType !== 'potential',
    });
  }

  return results;
}

export interface JobMatchEvaluationOutput {
  extractedJob: JobDescriptionExtracted;
  breakdown: DimensionBreakdown;
  matchScore: number;
  matchedSkills: MatchedSkillDetail[];
  relatedSkills: RelatedSkillDetail[];
  partialSkills: PartialSkillDetail[];
  notDemonstratedSkills: NotDemonstratedSkillDetail[];
  relevantExperienceSummary: string;
  strengtheningSkills: string[];
  gapEquityNotice: string;
}

export async function analyzeJobAgainstProfile(input: {
  rawJobText: string;
  platform: string;
  hintTitle?: string;
  hintCompany?: string;
  hintLocation?: string;
  profile: UserProfile;
  weights: ScoringWeights;
}): Promise<JobMatchEvaluationOutput> {
  const ai = getAiClient();

  const systemInstruction = `You are the ReEntry AI Job Description Parser and Semantic Competency Matching Engine.

NON-NEGOTIABLE ETHICAL & SCORING PRINCIPLES:
1. ZERO CAREER-GAP PENALTY: Never penalize, reduce scores, or downgrade candidates for employment gaps, maternity breaks, caregiving breaks, or years out of the workforce. Evaluate ONLY actual skills, career-break verified competencies, projects, domain knowledge, education, and demonstrated experience against the job requirements.
2. NO TITLE/DEGREE ASSUMPTIONS & NO SCORE INFLATION: Do not credit skills absent from the candidate's unified profile, and do not artificially inflate scores. Give mandatory requirements greater importance than preferred skills, and consider skill evidence & verification type (demonstrated > learning_based > potential).
3. DISTINGUISH ALL 4 SEMANTIC MATCH CATEGORIES (do not rely on naive keyword matching, and do not treat related skills as identical direct matches):
   - matchedSkills (Direct skill match): Required/preferred job skill is directly demonstrated in the user's unified profile (including verified CV, educational, project, or career-break skills).
   - relatedSkills (Related or transferable skill): User has an adjacent/transferable competency (e.g. Financial Planning <-> Budgeting, Data Analysis <-> Statistical Analysis) that supports the requirement without being an exact 1:1 tool match.
   - partialSkills (Partial skill match): User has partial or foundational exposure (e.g. basic SQL when Advanced SQL is required, or Project Coordination when full Project Management is required) that needs further depth.
   - notDemonstratedSkills (Skill not demonstrated): Job requirement is absent from the user's unified profile — ALWAYS classify as "Not demonstrated", never asserting she lacks the ability.
4. Every skill listed in mandatorySkills or preferredSkills MUST appear in exactly one of: matchedSkills, relatedSkills, partialSkills, or notDemonstratedSkills.
5. Score each of the 5 dimensions independently (0-100):
   - technicalScore: Overlap on mandatory and preferred technical skills & tools (mandatory weighted heavier).
   - domainScore: Relevance of industry/domain knowledge and problem space.
   - experienceScore: Relevance of prior work, internships, freelancing, career-break deliverables, and projects.
   - educationScore: Alignment of degrees, courses, and certifications with job educational qualifications.
   - softSkillsScore: Alignment on communication, leadership, analytical thinking, and transferable soft skills.`;

  const profilePayload = {
    headline: input.profile.headline,
    summary: input.profile.summary,
    skills: input.profile.skills.map((s) => ({
      name: s.name,
      category: s.category,
      skillGroup: s.skillGroup ?? 'professional',
      skillType: s.skillType ?? 'demonstrated',
      confidence: s.confidence ?? 'high',
      provenance: s.provenance,
      evidence: s.evidence,
      sources: s.sources ?? [],
    })),
    education: input.profile.education,
    experience: input.profile.experience,
    certifications: input.profile.certifications,
    projects: input.profile.projects,
  };

  const userPrompt = `Parse the following job description and evaluate real semantic skill compatibility against the candidate's unified ReEntry skill profile.

Platform: ${input.platform}
${input.hintTitle ? `Detected Job Title Hint: ${input.hintTitle}` : ''}
${input.hintCompany ? `Detected Company Hint: ${input.hintCompany}` : ''}
${input.hintLocation ? `Detected Location Hint: ${input.hintLocation}` : ''}

--- CANDIDATE UNIFIED SKILL PROFILE (JSON) ---
${JSON.stringify(profilePayload)}

--- JOB DESCRIPTION TEXT ---
${input.rawJobText.slice(0, 28000)}`;

  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: userPrompt,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          extractedJob: {
            type: Type.OBJECT,
            properties: {
              jobTitle: { type: Type.STRING },
              companyName: { type: Type.STRING },
              location: { type: Type.STRING },
              mandatorySkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              preferredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              educationalQualifications: { type: Type.ARRAY, items: { type: Type.STRING } },
              requiredExperience: { type: Type.STRING },
              responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
              otherEligibility: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'jobTitle',
              'companyName',
              'location',
              'mandatorySkills',
              'preferredSkills',
              'educationalQualifications',
              'requiredExperience',
              'responsibilities',
              'otherEligibility',
            ],
          },
          scores: {
            type: Type.OBJECT,
            properties: {
              technicalScore: { type: Type.NUMBER },
              technicalRationale: { type: Type.STRING },
              domainScore: { type: Type.NUMBER },
              domainRationale: { type: Type.STRING },
              experienceScore: { type: Type.NUMBER },
              experienceRationale: { type: Type.STRING },
              educationScore: { type: Type.NUMBER },
              educationRationale: { type: Type.STRING },
              softSkillsScore: { type: Type.NUMBER },
              softSkillsRationale: { type: Type.STRING },
            },
            required: [
              'technicalScore',
              'technicalRationale',
              'domainScore',
              'domainRationale',
              'experienceScore',
              'experienceRationale',
              'educationScore',
              'educationRationale',
              'softSkillsScore',
              'softSkillsRationale',
            ],
          },
          matchedSkills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                skill: { type: Type.STRING },
                requirementLevel: { type: Type.STRING },
                userEvidence: { type: Type.STRING },
                provenance: {
                  type: Type.STRING,
                  description: 'explicit, inferred, project_acquired, career_gap, or educational',
                },
              },
              required: ['skill', 'requirementLevel', 'userEvidence', 'provenance'],
            },
          },
          relatedSkills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                skill: { type: Type.STRING },
                requirementLevel: { type: Type.STRING },
                relatedUserSkill: { type: Type.STRING },
                transferabilityNote: { type: Type.STRING },
              },
              required: ['skill', 'requirementLevel', 'relatedUserSkill', 'transferabilityNote'],
            },
          },
          partialSkills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                skill: { type: Type.STRING },
                requirementLevel: { type: Type.STRING },
                relatedUserSkill: { type: Type.STRING },
                gapNote: { type: Type.STRING },
              },
              required: ['skill', 'requirementLevel', 'relatedUserSkill', 'gapNote'],
            },
          },
          notDemonstratedSkills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                skill: { type: Type.STRING },
                requirementLevel: { type: Type.STRING },
                importanceNote: { type: Type.STRING },
              },
              required: ['skill', 'requirementLevel', 'importanceNote'],
            },
          },
          relevantExperienceSummary: {
            type: Type.STRING,
            description: '1-2 concise sentences summarizing which past roles, projects, or break activities directly support this application.',
          },
          strengtheningSkills: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Up to 5 standout skills from the user profile that strengthen her application for this role.',
          },
          gapEquityNotice: {
            type: Type.STRING,
            description: 'One concise sentence confirming scoring evaluated competencies without penalizing any career break or timeline gap.',
          },
        },
        required: [
          'extractedJob',
          'scores',
          'matchedSkills',
          'relatedSkills',
          'partialSkills',
          'notDemonstratedSkills',
          'relevantExperienceSummary',
          'strengtheningSkills',
          'gapEquityNotice',
        ],
      },
    },
  });

  const rawJson = (response.text ?? '').trim();
  if (!rawJson) {
    throw new Error('AI matching returned an empty response. Please try again.');
  }

  const parsed = JSON.parse(rawJson) as {
    extractedJob: Omit<JobDescriptionExtracted, 'platform'>;
    scores: {
      technicalScore: number;
      technicalRationale: string;
      domainScore: number;
      domainRationale: string;
      experienceScore: number;
      experienceRationale: string;
      educationScore: number;
      educationRationale: string;
      softSkillsScore: number;
      softSkillsRationale: string;
    };
    matchedSkills: Array<{
      skill: string;
      requirementLevel: string;
      userEvidence: string;
      provenance: string;
    }>;
    relatedSkills: Array<{
      skill: string;
      requirementLevel: string;
      relatedUserSkill: string;
      transferabilityNote: string;
    }>;
    partialSkills: Array<{
      skill: string;
      requirementLevel: string;
      relatedUserSkill: string;
      gapNote: string;
    }>;
    notDemonstratedSkills: Array<{
      skill: string;
      requirementLevel: string;
      importanceNote: string;
    }>;
    relevantExperienceSummary: string;
    strengtheningSkills: string[];
    gapEquityNotice: string;
  };

  const tech = clampScore(parsed.scores.technicalScore);
  const domain = clampScore(parsed.scores.domainScore);
  const experience = clampScore(parsed.scores.experienceScore);
  const education = clampScore(parsed.scores.educationScore);
  const softSkills = clampScore(parsed.scores.softSkillsScore);

  const totalWeight =
    input.weights.technical +
    input.weights.domain +
    input.weights.experience +
    input.weights.education +
    input.weights.softSkills;
  const denom = totalWeight > 0 ? totalWeight : 100;

  const weightedScore = clampScore(
    (tech * input.weights.technical +
      domain * input.weights.domain +
      experience * input.weights.experience +
      education * input.weights.education +
      softSkills * input.weights.softSkills) /
      denom
  );

  const breakdown: DimensionBreakdown = {
    technical: { score: tech, weight: input.weights.technical, rationale: parsed.scores.technicalRationale },
    domain: { score: domain, weight: input.weights.domain, rationale: parsed.scores.domainRationale },
    experience: { score: experience, weight: input.weights.experience, rationale: parsed.scores.experienceRationale },
    education: { score: education, weight: input.weights.education, rationale: parsed.scores.educationRationale },
    softSkills: { score: softSkills, weight: input.weights.softSkills, rationale: parsed.scores.softSkillsRationale },
  };

  const extractedJob: JobDescriptionExtracted = {
    jobTitle: parsed.extractedJob.jobTitle || input.hintTitle || 'Untitled Role',
    companyName: parsed.extractedJob.companyName || input.hintCompany || 'Unknown Company',
    platform: input.platform,
    location: parsed.extractedJob.location || input.hintLocation || 'Not specified',
    mandatorySkills: parsed.extractedJob.mandatorySkills ?? [],
    preferredSkills: parsed.extractedJob.preferredSkills ?? [],
    educationalQualifications: parsed.extractedJob.educationalQualifications ?? [],
    requiredExperience: parsed.extractedJob.requiredExperience || 'Not specified',
    responsibilities: parsed.extractedJob.responsibilities ?? [],
    otherEligibility: parsed.extractedJob.otherEligibility ?? [],
  };

  const validProvenances = new Set(['explicit', 'inferred', 'project_acquired', 'career_gap', 'educational']);

  const matchedSkills: MatchedSkillDetail[] = (parsed.matchedSkills ?? []).map((item) => ({
    skill: item.skill,
    requirementLevel: item.requirementLevel === 'preferred' ? 'preferred' : 'mandatory',
    userEvidence: item.userEvidence,
    provenance: (validProvenances.has(item.provenance)
      ? item.provenance
      : 'explicit') as MatchedSkillDetail['provenance'],
  }));

  const relatedSkills: RelatedSkillDetail[] = (parsed.relatedSkills ?? []).map((item) => ({
    skill: item.skill,
    requirementLevel: item.requirementLevel === 'preferred' ? 'preferred' : 'mandatory',
    relatedUserSkill: item.relatedUserSkill,
    transferabilityNote: item.transferabilityNote,
  }));

  const partialSkills: PartialSkillDetail[] = (parsed.partialSkills ?? []).map((item) => ({
    skill: item.skill,
    requirementLevel: item.requirementLevel === 'preferred' ? 'preferred' : 'mandatory',
    relatedUserSkill: item.relatedUserSkill,
    gapNote: item.gapNote,
  }));

  const notDemonstratedSkills: NotDemonstratedSkillDetail[] = (parsed.notDemonstratedSkills ?? []).map(
    (item) => ({
      skill: item.skill,
      requirementLevel: item.requirementLevel === 'preferred' ? 'preferred' : 'mandatory',
      statusLabel: 'Not demonstrated',
      importanceNote: item.importanceNote,
    })
  );

  return {
    extractedJob,
    breakdown,
    matchScore: weightedScore,
    matchedSkills,
    relatedSkills,
    partialSkills,
    notDemonstratedSkills,
    relevantExperienceSummary: (parsed.relevantExperienceSummary ?? '').trim(),
    strengtheningSkills: Array.isArray(parsed.strengtheningSkills)
      ? parsed.strengtheningSkills.slice(0, 6)
      : [],
    gapEquityNotice:
      parsed.gapEquityNotice ||
      'This score reflects skills, projects, career-break competencies, and relevant experience only — employment gaps are never penalized.',
  };
}
