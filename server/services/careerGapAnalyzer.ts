import type {
  CareerGapPeriod,
  CareerGapSummary,
  EducationItem,
  EmploymentPeriod,
  ExperienceItem,
  UserProfile,
} from '../../src/types/reentry.ts';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

interface YearMonth {
  year: number;
  month: number; // 1..12
}

function toMonthIndex(ym: YearMonth): number {
  return ym.year * 12 + (ym.month - 1);
}

function fromMonthIndex(index: number): YearMonth {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return { year, month };
}

function formatYearMonthIso(ym: YearMonth): string {
  return `${ym.year}-${String(ym.month).padStart(2, '0')}`;
}

function formatYearMonthLabel(ym: YearMonth): string {
  return `${MONTH_NAMES[ym.month - 1]} ${ym.year}`;
}

export function formatDurationMonths(totalMonths: number): string {
  if (totalMonths <= 0) return '0 months';
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
  return parts.join(' and ');
}

function parseSingleDate(raw: string | undefined, isEnd: boolean, nowYm: YearMonth): YearMonth | null {
  if (!raw) return null;
  const cleaned = raw.trim();
  if (!cleaned) return null;

  if (/^(present|current|now|ongoing|till date|to date)$/i.test(cleaned)) {
    return nowYm;
  }

  // YYYY-MM or YYYY/MM
  const isoMatch = cleaned.match(/^(\d{4})[-/](\d{1,2})$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    if (year >= 1970 && year <= 2100 && month >= 1 && month <= 12) {
      return { year, month };
    }
  }

  // MM/YYYY or MM-YYYY
  const mmyyyyMatch = cleaned.match(/^(\d{1,2})[-/](\d{4})$/);
  if (mmyyyyMatch) {
    const month = Number(mmyyyyMatch[1]);
    const year = Number(mmyyyyMatch[2]);
    if (year >= 1970 && year <= 2100 && month >= 1 && month <= 12) {
      return { year, month };
    }
  }

  // Month YYYY (e.g., "Jan 2019", "December 2020", "June, 2022")
  const monthYearMatch = cleaned.match(/^([A-Za-z]+)\.?,?\s+(\d{4})$/);
  if (monthYearMatch) {
    const m = MONTH_MAP[monthYearMatch[1].toLowerCase()];
    const year = Number(monthYearMatch[2]);
    if (m && year >= 1970 && year <= 2100) {
      return { year, month: m };
    }
  }

  // YYYY only (use Jan for start, Dec for end — conservative and explicit)
  const yearOnlyMatch = cleaned.match(/^(\d{4})$/);
  if (yearOnlyMatch) {
    const year = Number(yearOnlyMatch[1]);
    if (year >= 1970 && year <= 2100) {
      return { year, month: isEnd ? 12 : 1 };
    }
  }

  return null;
}

function parseDateRangeFromDuration(duration: string, nowYm: YearMonth): { start: YearMonth | null; end: YearMonth | null } {
  const normalized = (duration || '').trim();
  if (!normalized) return { start: null, end: null };

  const parts = normalized.split(/\s*(?:–|—|-|\bto\b)\s*/i).filter(Boolean);
  if (parts.length >= 2) {
    return {
      start: parseSingleDate(parts[0], false, nowYm),
      end: parseSingleDate(parts[parts.length - 1], true, nowYm),
    };
  }

  // Single year fallback
  const single = parseSingleDate(normalized, true, nowYm);
  if (single) {
    return { start: { year: single.year, month: 1 }, end: single };
  }
  return { start: null, end: null };
}

interface ParsedInterval {
  startIdx: number;
  endIdx: number;
  label: string;
  kind: 'employment' | 'productive';
}

function parseEducationIntervals(education: EducationItem[], nowYm: YearMonth): ParsedInterval[] {
  const intervals: ParsedInterval[] = [];
  for (const edu of education) {
    let start = parseSingleDate(edu.startDate, false, nowYm);
    let end = parseSingleDate(edu.endDate, true, nowYm);
    if (!start && !end && edu.year) {
      const range = parseDateRangeFromDuration(edu.year, nowYm);
      start = range.start;
      end = range.end;
    }
    if (start && end && toMonthIndex(end) >= toMonthIndex(start)) {
      intervals.push({
        startIdx: toMonthIndex(start),
        endIdx: toMonthIndex(end),
        label: `Studying (${edu.degree}${edu.institution ? ` at ${edu.institution}` : ''})`,
        kind: 'productive',
      });
    }
  }
  return intervals;
}

function isBreakLikeRole(exp: ExperienceItem): boolean {
  const text = `${exp.role} ${exp.organization}`.toLowerCase();
  return (
    text.includes('career break') ||
    text.includes('sabbatical') ||
    text.includes('maternity') ||
    text.includes('caregiving') ||
    text.includes('family break') ||
    text.includes('parental leave')
  );
}

/**
 * Deterministic Career Gap Calculator:
 * - Extracts structured employment periods from CV work/internship records.
 * - Never invents missing dates; flags `needsTimelineVerification` if dates are absent.
 * - Recognizes studying, freelancing, volunteering, or business ownership so productive
 *   periods are NOT misclassified as unexplained career gaps.
 * - Calculates all employment gaps (including multiple gaps and ongoing gap to today).
 */
export function calculateCareerGaps(profile: UserProfile, referenceDate = new Date()): CareerGapSummary {
  const nowYm: YearMonth = {
    year: referenceDate.getFullYear(),
    month: referenceDate.getMonth() + 1,
  };
  const nowIdx = toMonthIndex(nowYm);

  const productiveIntervals: ParsedInterval[] = parseEducationIntervals(profile.education ?? [], nowYm);
  const employmentPeriodsRaw: Array<EmploymentPeriod & { startIdx: number; endIdx: number }> = [];

  let unparsedEmploymentCount = 0;

  for (const exp of profile.experience ?? []) {
    if (isBreakLikeRole(exp)) {
      continue;
    }

    let start = parseSingleDate(exp.startDate, false, nowYm);
    let end = parseSingleDate(exp.endDate, true, nowYm);
    if (!start || !end) {
      const parsed = parseDateRangeFromDuration(exp.duration, nowYm);
      start = start ?? parsed.start;
      end = end ?? parsed.end;
    }

    if (!start || !end || toMonthIndex(end) < toMonthIndex(start)) {
      if (exp.type === 'work' || exp.type === 'internship') {
        unparsedEmploymentCount += 1;
      }
      continue;
    }

    const startIdx = toMonthIndex(start);
    const endIdx = Math.min(toMonthIndex(end), nowIdx);

    if (exp.type === 'freelance' || exp.type === 'volunteering' || exp.type === 'business') {
      const kindLabel =
        exp.type === 'freelance'
          ? 'Freelancing'
          : exp.type === 'volunteering'
            ? 'Volunteering'
            : 'Running a business';
      productiveIntervals.push({
        startIdx,
        endIdx,
        label: `${kindLabel} (${exp.role || exp.organization})`,
        kind: 'productive',
      });
    }

    employmentPeriodsRaw.push({
      role: exp.role,
      organization: exp.organization,
      startDate: formatYearMonthIso(start),
      endDate: formatYearMonthIso(fromMonthIndex(endIdx)),
      startLabel: formatYearMonthLabel(start),
      endLabel: endIdx === nowIdx && /present|current|now/i.test(`${exp.endDate ?? ''} ${exp.duration}`)
        ? 'Present'
        : formatYearMonthLabel(fromMonthIndex(endIdx)),
      type: exp.type,
      startIdx,
      endIdx,
    });
  }

  employmentPeriodsRaw.sort((a, b) => a.startIdx - b.startIdx);

  const employmentPeriods: EmploymentPeriod[] = employmentPeriodsRaw.map(
    ({ role, organization, startDate, endDate, startLabel, endLabel, type }) => ({
      role,
      organization,
      startDate,
      endDate,
      startLabel,
      endLabel,
      type,
    })
  );

  // If no parseable employment periods exist, do NOT invent dates — ask user to verify timeline
  if (employmentPeriodsRaw.length === 0) {
    return {
      hasSufficientDates: false,
      needsTimelineVerification: true,
      timelineMessage:
        profile.experience.length === 0
          ? 'Upload your CV or add your previous employment dates below so we can calculate your career timeline accurately without inventing dates.'
          : 'Your CV did not include complete start and end dates for your roles. Please verify or enter your employment dates below instead of letting the system guess.',
      employmentPeriods: [],
      lastEmploymentEndDate: null,
      lastEmploymentEndLabel: null,
      gaps: [],
      totalGapMonths: 0,
      totalGapText: '0 months',
      hasCareerBreak: false,
      bannerMessage:
        'Verify your employment timeline to identify any career breaks and surface skills gained during that period.',
    };
  }

  // Merge overlapping employment intervals to find true breaks between employment stretches
  const merged: Array<{ startIdx: number; endIdx: number }> = [];
  for (const period of employmentPeriodsRaw) {
    if (merged.length === 0 || period.startIdx > merged[merged.length - 1].endIdx + 1) {
      merged.push({ startIdx: period.startIdx, endIdx: period.endIdx });
    } else {
      merged[merged.length - 1].endIdx = Math.max(merged[merged.length - 1].endIdx, period.endIdx);
    }
  }

  const gaps: CareerGapPeriod[] = [];
  const MIN_GAP_MONTHS = 3; // Treat interruptions >= 3 months as career breaks (avoiding normal 1-2 month job switches)

  function evaluateGap(gapStartIdx: number, gapEndIdx: number, isOngoing: boolean, index: number) {
    const durationMonths = gapEndIdx - gapStartIdx + 1;
    if (durationMonths < MIN_GAP_MONTHS) return;

    // Check overlap with productive non-employment activities (studying, freelancing, volunteering, business)
    let coveredMonths = 0;
    const overlapLabels = new Set<string>();
    for (let m = gapStartIdx; m <= gapEndIdx; m++) {
      const match = productiveIntervals.find((p) => m >= p.startIdx && m <= p.endIdx);
      if (match) {
        coveredMonths += 1;
        overlapLabels.add(match.label);
      }
    }

    const isMostlyProductive = coveredMonths >= Math.ceil(durationMonths * 0.7);
    const startYm = fromMonthIndex(gapStartIdx);
    const endYm = fromMonthIndex(gapEndIdx);

    gaps.push({
      id: `gap-${index}-${formatYearMonthIso(startYm)}`,
      startDate: formatYearMonthIso(startYm),
      endDate: formatYearMonthIso(endYm),
      startLabel: formatYearMonthLabel(startYm),
      endLabel: formatYearMonthLabel(endYm),
      durationMonths,
      durationText: formatDurationMonths(durationMonths),
      isOngoing,
      classification: isMostlyProductive ? 'productive_overlap' : 'career_break',
      overlapNote:
        overlapLabels.size > 0
          ? `Includes documented activity: ${Array.from(overlapLabels).join('; ')}`
          : undefined,
    });
  }

  // Gaps between consecutive employment stretches
  for (let i = 0; i < merged.length - 1; i++) {
    const gapStartIdx = merged[i].endIdx + 1;
    const gapEndIdx = merged[i + 1].startIdx - 1;
    if (gapEndIdx >= gapStartIdx) {
      evaluateGap(gapStartIdx, gapEndIdx, false, i + 1);
    }
  }

  // Ongoing gap after the last recorded employment end date up to current month
  const lastMerged = merged[merged.length - 1];
  const lastEndYm = fromMonthIndex(lastMerged.endIdx);
  if (nowIdx > lastMerged.endIdx) {
    evaluateGap(lastMerged.endIdx + 1, nowIdx, true, merged.length);
  }

  const careerBreaks = gaps.filter((g) => g.classification === 'career_break');
  const totalGapMonths = careerBreaks.reduce((sum, g) => sum + g.durationMonths, 0);
  const hasCareerBreak = careerBreaks.length > 0;

  return {
    hasSufficientDates: unparsedEmploymentCount === 0,
    needsTimelineVerification: unparsedEmploymentCount > 0,
    timelineMessage:
      unparsedEmploymentCount > 0
        ? `Some roles in your CV (${unparsedEmploymentCount}) were missing exact start/end dates. You can verify or adjust your timeline below.`
        : 'Employment timeline extracted from your CV. You can edit any dates if needed.',
    employmentPeriods,
    lastEmploymentEndDate: formatYearMonthIso(lastEndYm),
    lastEmploymentEndLabel: formatYearMonthLabel(lastEndYm),
    gaps,
    totalGapMonths,
    totalGapText: formatDurationMonths(totalGapMonths),
    hasCareerBreak,
    bannerMessage: hasCareerBreak
      ? "We identified a career break in your professional timeline. Let's explore the skills and experiences you gained during this period."
      : 'No unexplained employment breaks were detected in your timeline. You can still document additional skills or learning experiences at any time.',
  };
}
