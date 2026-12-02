/**
 * Native Bikram Sambat (वि.सं.) Calendar Utility (BS 2080 - 2090)
 * National Vigilance Centre (राष्ट्रिय सतर्कता केन्द्र)
 */

export const BS_MIN_YEAR = 2080;
export const BS_MAX_YEAR = 2090;

export const BS_MONTH_DAYS: Record<number, readonly number[]> = {
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2086: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2087: [31, 31, 32, 31, 31, 31, 30, 30, 30, 30, 30, 30],
  2088: [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30],
  2089: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2090: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30],
};

/**
 * Exact AD start dates (YYYY-MM-DD) for BS Baisakh 1 of each year.
 * Anchored directly to the verified reference points:
 *   2024-04-13 = 2081-01-01
 *   2025-04-14 = 2082-01-01
 *   2026-04-14 = 2083-01-01
 *   2027-04-14 = 2084-01-01
 *   2028-04-13 = 2085-01-01
 */
export const BS_YEAR_START_AD: Record<number, string> = {
  2080: '2023-04-14',
  2081: '2024-04-13',
  2082: '2025-04-14',
  2083: '2026-04-14',
  2084: '2027-04-14',
  2085: '2028-04-13',
  2086: '2029-04-13',
  2087: '2030-04-13',
  2088: '2031-04-14',
  2089: '2032-04-13',
  2090: '2033-04-13',
};

export const NEPALI_MONTHS = [
  'बैशाख',
  'जेठ',
  'असार',
  'श्रावण',
  'भदौ',
  'असोज',
  'कार्तिक',
  'मंसिर',
  'पुष',
  'माघ',
  'फाल्गुन',
  'चैत',
] as const;

export const NEPALI_WEEKDAYS = [
  'आइत',
  'सोम',
  'मंगल',
  'बुध',
  'बिही',
  'शुक्र',
  'शनि',
] as const;

export const NEPALI_WEEKDAYS_FULL = [
  'आइतबार',
  'सोमबार',
  'मंगलबार',
  'बुधबार',
  'बिहीबार',
  'शुक्रबार',
  'शनिबार',
] as const;

const NEPALI_DIGIT_MAP: Record<string, string> = {
  '0': '०',
  '1': '१',
  '2': '२',
  '3': '३',
  '4': '४',
  '5': '५',
  '6': '६',
  '7': '७',
  '8': '८',
  '9': '९',
};

export interface BsDateParts {
  year: number;
  month: number; // 1 - 12
  day: number; // 1 - 32
}

export function toNepaliDigits(value: string | number): string {
  return String(value).replace(/[0-9]/g, (d) => NEPALI_DIGIT_MAP[d] ?? d);
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatBsIso(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function parseBsDate(bsDate: string): BsDateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(bsDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < BS_MIN_YEAR || year > BS_MAX_YEAR || month < 1 || month > 12) {
    return null;
  }
  const maxDay = BS_MONTH_DAYS[year]?.[month - 1];
  if (!maxDay || day < 1 || day > maxDay) {
    return null;
  }
  return { year, month, day };
}

function parseAdIsoUtcMs(adIso: string): number {
  const [y, m, d] = adIso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function utcMsToAdIso(utcMs: number): string {
  const dt = new Date(utcMs);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

export function getDaysInBsMonth(year: number, month: number): number {
  return BS_MONTH_DAYS[year]?.[month - 1] ?? 30;
}

/**
 * Convert BS date (YYYY-MM-DD) to AD date (YYYY-MM-DD).
 */
export function bsToAd(bsDate: string): string {
  const parsed = parseBsDate(bsDate);
  if (!parsed) {
    throw new Error(`Invalid BS date outside 2080-2090 range: ${bsDate}`);
  }
  const yearStartAd = BS_YEAR_START_AD[parsed.year];
  const startMs = parseAdIsoUtcMs(yearStartAd);
  const monthDays = BS_MONTH_DAYS[parsed.year];

  let offsetDays = 0;
  for (let m = 0; m < parsed.month - 1; m++) {
    offsetDays += monthDays[m];
  }
  offsetDays += parsed.day - 1;

  return utcMsToAdIso(startMs + offsetDays * 86_400_000);
}

/**
 * Convert AD Date or YYYY-MM-DD string to BS date string (YYYY-MM-DD).
 */
export function adToBs(adInput: Date | string): string {
  let adIso: string;
  if (adInput instanceof Date) {
    adIso = `${adInput.getFullYear()}-${pad2(adInput.getMonth() + 1)}-${pad2(adInput.getDate())}`;
  } else {
    adIso = adInput.slice(0, 10);
  }

  const targetMs = parseAdIsoUtcMs(adIso);

  let matchedYear = BS_MIN_YEAR;
  for (let y = BS_MAX_YEAR; y >= BS_MIN_YEAR; y--) {
    const startMs = parseAdIsoUtcMs(BS_YEAR_START_AD[y]);
    if (targetMs >= startMs) {
      matchedYear = y;
      break;
    }
  }

  const yearStartMs = parseAdIsoUtcMs(BS_YEAR_START_AD[matchedYear]);
  let remainingDays = Math.floor((targetMs - yearStartMs) / 86_400_000);

  if (remainingDays < 0) {
    return `${BS_MIN_YEAR}-01-01`;
  }

  const monthDays = BS_MONTH_DAYS[matchedYear];
  for (let m = 0; m < 12; m++) {
    if (remainingDays < monthDays[m]) {
      return formatBsIso(matchedYear, m + 1, remainingDays + 1);
    }
    remainingDays -= monthDays[m];
  }

  // Fallback to last day of matched year if clamped
  return formatBsIso(matchedYear, 12, monthDays[11]);
}

/**
 * Returns today's BS date in Nepal Standard Time (Asia/Kathmandu, UTC+05:45).
 */
export function getTodayBs(): string {
  const now = new Date();
  const nptMs = now.getTime() + (5 * 60 + 45) * 60_000;
  const nptDate = new Date(nptMs);
  const adIso = `${nptDate.getUTCFullYear()}-${pad2(nptDate.getUTCMonth() + 1)}-${pad2(nptDate.getUTCDate())}`;
  return adToBs(adIso);
}

/**
 * Returns 0 (Sunday / आइत) to 6 (Saturday / शनि) for a given BS date.
 */
export function getBsWeekdayIndex(bsDate: string): number {
  const adIso = bsToAd(bsDate);
  const utcMs = parseAdIsoUtcMs(adIso);
  return new Date(utcMs).getUTCDay();
}

export function addDaysBs(bsDate: string, deltaDays: number): string {
  const adIso = bsToAd(bsDate);
  const targetMs = parseAdIsoUtcMs(adIso) + deltaDays * 86_400_000;
  return adToBs(utcMsToAdIso(targetMs));
}

/**
 * Formats a BS date (YYYY-MM-DD) as Nepali human-readable string:
 * e.g., "१५ मंसिर २०८३" (DD MMMM YYYY) or with weekday.
 */
export function formatBsDisplay(
  bsDate: string,
  options: { includeWeekday?: boolean; nepaliDigits?: boolean } = {}
): string {
  const { includeWeekday = false, nepaliDigits = true } = options;
  const parsed = parseBsDate(bsDate);
  if (!parsed) return bsDate;

  const monthName = NEPALI_MONTHS[parsed.month - 1];
  const dayStr = nepaliDigits ? toNepaliDigits(parsed.day) : String(parsed.day);
  const yearStr = nepaliDigits ? toNepaliDigits(parsed.year) : String(parsed.year);
  const base = `${dayStr} ${monthName} ${yearStr}`;

  if (!includeWeekday) return base;
  const weekday = NEPALI_WEEKDAYS_FULL[getBsWeekdayIndex(bsDate)];
  return `${base}, ${weekday}`;
}

export function formatBsYearMonth(bsYearMonth: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(bsYearMonth);
  if (!match) return bsYearMonth;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const monthName = NEPALI_MONTHS[month - 1] ?? '';
  return `${monthName} ${toNepaliDigits(year)}`;
}

/**
 * Returns all 7 BS dates (Sunday to Saturday) of the Nepali week containing `bsDate`.
 */
export function getBsWeekDates(bsDate: string): string[] {
  const weekdayIdx = getBsWeekdayIndex(bsDate);
  const sundayBs = addDaysBs(bsDate, -weekdayIdx);
  return Array.from({ length: 7 }, (_, i) => addDaysBs(sundayBs, i));
}

export function getBsWeekRange(bsDate: string): { start: string; end: string; dates: string[] } {
  const dates = getBsWeekDates(bsDate);
  return {
    start: dates[0],
    end: dates[6],
    dates,
  };
}

export function getBsMonthRange(bsDate: string): { start: string; end: string; yearMonth: string } {
  const parsed = parseBsDate(bsDate);
  if (!parsed) {
    const today = getTodayBs();
    return getBsMonthRange(today);
  }
  const days = getDaysInBsMonth(parsed.year, parsed.month);
  return {
    start: formatBsIso(parsed.year, parsed.month, 1),
    end: formatBsIso(parsed.year, parsed.month, days),
    yearMonth: `${parsed.year}-${pad2(parsed.month)}`,
  };
}

export function formatDurationNepali(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${toNepaliDigits(m)} मिनेट`;
  if (m === 0) return `${toNepaliDigits(h)} घण्टा`;
  return `${toNepaliDigits(h)} घण्टा ${toNepaliDigits(m)} मिनेट`;
}
