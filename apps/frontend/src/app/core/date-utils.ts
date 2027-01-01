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

export function getBackfillDayOptions(
  todayDate: string = getLocalTodayDate(),
  lang: 'de' | 'en' = 'de',
): BackfillDayOption[] {
  const deLabels = ['Heute', 'Gestern', 'Vor 2 Tagen', 'Vor 3 Tagen'];
  const enLabels = ['Today', 'Yesterday', '2 days ago', '3 days ago'];
  const labels = lang === 'en' ? enLabels : deLabels;
  const locale = lang === 'en' ? 'en-US' : 'de-DE';
  const options: BackfillDayOption[] = [];

  for (let offset = 0; offset <= MAX_BACKFILL_DAYS; offset++) {
    const dateStr = shiftLocalDate(todayDate, -offset);
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const shortDate = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(dt);

    const fallbackLabel = lang === 'en' ? `${offset} days ago` : `Vor ${offset} Tagen`;
    options.push({
      localDate: dateStr,
      title: labels[offset] || fallbackLabel,
      shortDate,
    });
  }
  return options;
}

export function formatForestDateHeading(
  localDate: string,
  todayDate: string = getLocalTodayDate(),
  lang: 'de' | 'en' = 'de',
): { badge: string | null; formatted: string; isToday: boolean } {
  const diff = diffDaysLocal(todayDate, localDate);
  const [y, m, d] = localDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const currentYear = Number(todayDate.slice(0, 4));
  const locale = lang === 'en' ? 'en-US' : 'de-DE';

  const formatted = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    ...(y !== currentYear ? { year: 'numeric' } : {}),
  }).format(dt);

  const isToday = diff === 0;
  if (isToday) return { badge: lang === 'en' ? 'Today' : 'Heute', formatted, isToday: true };
  if (diff === 1) return { badge: lang === 'en' ? 'Yesterday' : 'Gestern', formatted, isToday: false };
  if (diff === 2) return { badge: lang === 'en' ? '2 days ago' : 'Vorgestern', formatted, isToday: false };
  return { badge: null, formatted, isToday: false };
}
