import { MAX_BACKFILL_DAYS } from '@memoryjar/shared-types';

export function getLocalTodayDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftLocalDate(baseLocalDate: string, deltaDays: number): string {
  const [y, m, d] = baseLocalDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return getLocalTodayDate(dt);
}

export function diffDaysLocal(todayDate: string, targetDate: string): number {
  const [ty, tm, td] = todayDate.split('-').map(Number);
  const [ay, am, ad] = targetDate.split('-').map(Number);
  const utcToday = Date.UTC(ty, tm - 1, td);
  const utcTarget = Date.UTC(ay, am - 1, ad);
  return Math.round((utcToday - utcTarget) / 86_400_000);
}

export interface BackfillDayOption {
  localDate: string;
  title: string;
  shortDate: string;
}

export function getBackfillDayOptions(todayDate: string = getLocalTodayDate()): BackfillDayOption[] {
  const labels = ['Heute', 'Gestern', 'Vor 2 Tagen', 'Vor 3 Tagen'];
  const options: BackfillDayOption[] = [];

  for (let offset = 0; offset <= MAX_BACKFILL_DAYS; offset++) {
    const dateStr = shiftLocalDate(todayDate, -offset);
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const shortDate = new Intl.DateTimeFormat('de-DE', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(dt);

    options.push({
      localDate: dateStr,
      title: labels[offset] || `Vor ${offset} Tagen`,
      shortDate,
    });
  }
  return options;
}

export function formatForestDateHeading(
  localDate: string,
  todayDate: string = getLocalTodayDate(),
): { badge: string | null; formatted: string } {
  const diff = diffDaysLocal(todayDate, localDate);
  const [y, m, d] = localDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const currentYear = Number(todayDate.slice(0, 4));

  const formatted = new Intl.DateTimeFormat('de-DE', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    ...(y !== currentYear ? { year: 'numeric' } : {}),
  }).format(dt);

  if (diff === 0) return { badge: 'Heute', formatted };
  if (diff === 1) return { badge: 'Gestern', formatted };
  if (diff === 2) return { badge: 'Vorgestern', formatted };
  return { badge: null, formatted };
}
