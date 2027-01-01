import { Injectable, computed, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';

export type SupportedLanguage = 'de' | 'en';
export type LanguagePreference = 'system' | 'de' | 'en';

export const SUPPORTED_LANGUAGES: { code: SupportedLanguage; labelKey: string }[] = [
  { code: 'de', labelKey: 'settings.lang_de' },
  { code: 'en', labelKey: 'settings.lang_en' },
];

export const FALLBACK_LANGUAGE: SupportedLanguage = 'de';
export const LANGUAGE_STORAGE_KEY = 'mj_language_preference';

export function detectBrowserLanguage(): SupportedLanguage {
  if (typeof navigator === 'undefined') {
    return FALLBACK_LANGUAGE;
  }

  const rawLanguages: readonly string[] =
    navigator.languages && navigator.languages.length > 0
      ? navigator.languages
      : [navigator.language || ''];

  for (const raw of rawLanguages) {
    if (!raw) continue;
    const lower = raw.toLowerCase().trim();
    if (lower.startsWith('de')) {
      return 'de';
    }
    if (lower.startsWith('en')) {
      return 'en';
    }
  }

  return FALLBACK_LANGUAGE;
}

export function getInitialLanguagePreference(): LanguagePreference {
  if (typeof localStorage === 'undefined') {
    return 'system';
  }

  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (stored === 'de' || stored === 'en') {
      return stored;
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }

  return 'system';
}

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly transloco = inject(TranslocoService);

  readonly preference = signal<LanguagePreference>(getInitialLanguagePreference());
  readonly currentLang = signal<SupportedLanguage>(
    this.resolveLanguage(this.preference()),
  );

  readonly isSystem = computed(() => this.preference() === 'system');

  constructor() {
    this.applyLanguage(this.currentLang());
  }

  setPreference(pref: LanguagePreference): void {
    this.preference.set(pref);
    try {
      if (pref === 'system') {
        localStorage.removeItem(LANGUAGE_STORAGE_KEY);
      } else {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, pref);
      }
    } catch {
      // Storage might fail in incognito/restricted mode
    }

    const resolved = this.resolveLanguage(pref);
    this.applyLanguage(resolved);
  }

  private resolveLanguage(pref: LanguagePreference): SupportedLanguage {
    if (pref === 'de' || pref === 'en') {
      return pref;
    }
    return detectBrowserLanguage();
  }

  private applyLanguage(lang: SupportedLanguage): void {
    this.currentLang.set(lang);
    this.transloco.setActiveLang(lang);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }

  translate(key: string, params?: Record<string, any>): string {
    return (this.transloco.translate(key, params) as string) ?? '';
  }
}
