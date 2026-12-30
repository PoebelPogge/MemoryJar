import { MAX_BACKFILL_DAYS } from '@memoryjar/shared-types';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidLocalDateString(value: string): boolean {
  if (!DATE_REGEX.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function parseLocalDateToUtcMidnight(localDate: string): number {
  const [y, m, d] = localDate.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Berechnet (referenceDate - targetDate) in ganzen Kalendertagen.
 * Beispiel: referenceDate = 2026-12-29, targetDate = 2026-12-27 => +2 Tage zurück.
 */
export function diffCalendarDays(referenceDate: string, targetDate: string): number {
  const refMs = parseLocalDateToUtcMidnight(referenceDate);
  const targetMs = parseLocalDateToUtcMidnight(targetDate);
  return Math.round((refMs - targetMs) / 86_400_000);
}

/**
 * Prüft, ob das vom Client übergebene "Heute"-Datum plausibel zur aktuellen Serverzeit passt
 * (+/- 1 Kalendertag Toleranz für alle Zeitzonen von UTC-12 bis UTC+14).
 */
export function resolveSafeTodayDate(clientTodayDate?: string, now: Date = new Date()): string {
  const serverUtcDate = now.toISOString().slice(0, 10);
  if (clientTodayDate && isValidLocalDateString(clientTodayDate)) {
    const drift = Math.abs(diffCalendarDays(serverUtcDate, clientTodayDate));
    if (drift <= 1) {
      return clientTodayDate;
    }
  }
  return serverUtcDate;
}

/**
 * Darf an einem bestimmten Datum `targetDate` relativ zu `todayDate` noch geschrieben/editiert werden?
 * Erlaubt: Heute (diff === 0) bis MAX_BACKFILL_DAYS (3 Tage) in die Vergangenheit.
 */
export function isWithinBackfillWindow(
  todayDate: string,
  targetDate: string,
  maxBackfillDays: number = MAX_BACKFILL_DAYS,
): boolean {
  if (!isValidLocalDateString(todayDate) || !isValidLocalDateString(targetDate)) {
    return false;
  }
  const diff = diffCalendarDays(todayDate, targetDate);
  return diff >= 0 && diff <= maxBackfillDays;
}

export function getLocalDateAndTimeInZone(
  date: Date,
  timezone: string,
): { localDate: string; localTime: string } {
  let safeZone = timezone || 'Europe/Berlin';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: safeZone });
  } catch {
    safeZone = 'Europe/Berlin';
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    localDate: `${map.year}-${map.month}-${map.day}`,
    localTime: `${hour}:${map.minute}`,
  };
}
