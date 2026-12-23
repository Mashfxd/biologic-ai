import { DEFAULT_TIMEZONE } from './constants.mjs';

const ISO_DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Normalizes a calendar date (Date or YYYY-MM-DD / ISO string) to 00:00:00.000Z
 * so date-only comparisons remain consistent across timezones.
 */
export function toCalendarDateUTC(value) {
  if (typeof value === 'string') {
    const match = ISO_DATE_PREFIX.exec(value.trim());
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      return new Date(Date.UTC(year, month - 1, day));
    }
  }

  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('INVALID_DATE');
  }

  return new Date(
    Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate())
  );
}

/**
 * Returns today's calendar date in the farm's local timezone (America/Lima by default)
 * normalized to 00:00:00.000Z.
 */
export function getTodayCalendarDateUTC(
  timeZone = DEFAULT_TIMEZONE,
  now = new Date()
) {
  const isoDay = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  return toCalendarDateUTC(isoDay);
}

/**
 * Returns YYYY-MM-DD for HTML <input type="date"> in the farm's local timezone.
 */
export function getTodayInputValue(
  timeZone = DEFAULT_TIMEZONE,
  now = new Date()
) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Formats a calendar date stored as UTC midnight without shifting a day back
 * in negative UTC offsets such as America/Lima (UTC-5).
 */
export function formatCalendarDate(value, locale = 'es-PE') {
  if (!value) return '—';
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';

  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsed);
}

/**
 * Returns exact calendar day difference (toDate - fromDate) in UTC.
 */
export function diffCalendarDays(fromDate, toDate) {
  const from = toCalendarDateUTC(fromDate);
  const to = toCalendarDateUTC(toDate);
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

/**
 * Computes exact calendar age in months and days (e.g. "3m 12d") plus totalDays.
 */
export function calculateAgeInMonthsAndDays(
  birthDate,
  today = getTodayCalendarDateUTC()
) {
  if (!birthDate) {
    return { months: 0, days: 0, totalDays: 0, label: '—' };
  }

  let birth;
  let reference;
  try {
    birth = toCalendarDateUTC(birthDate);
    reference = toCalendarDateUTC(today);
  } catch {
    return { months: 0, days: 0, totalDays: 0, label: '—' };
  }

  const totalDays = Math.round(
    (reference.getTime() - birth.getTime()) / MS_PER_DAY
  );

  if (totalDays <= 0) {
    return { months: 0, days: 0, totalDays: 0, label: '0m 0d' };
  }

  let months =
    (reference.getUTCFullYear() - birth.getUTCFullYear()) * 12 +
    (reference.getUTCMonth() - birth.getUTCMonth());
  let days = reference.getUTCDate() - birth.getUTCDate();

  if (days < 0) {
    months -= 1;
    const daysInPreviousMonth = new Date(
      Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), 0)
    ).getUTCDate();
    days = Math.max(0, daysInPreviousMonth - birth.getUTCDate()) + reference.getUTCDate();
  }

  months = Math.max(0, months);
  days = Math.max(0, days);

  return {
    months,
    days,
    totalDays,
    label: `${months}m ${days}d`,
  };
}
