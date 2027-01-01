import '@angular/compiler';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runInInjectionContext } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import {
  detectBrowserLanguage,
  FALLBACK_LANGUAGE,
  getInitialLanguagePreference,
  LANGUAGE_STORAGE_KEY,
  LanguageService,
} from './language.service';
import {
  formatForestDateHeading,
  getBackfillDayOptions,
  getLocalTodayDate,
} from './date-utils';

describe('LanguageService & i18n logic', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  describe('detectBrowserLanguage', () => {
    it('sollte Deutsch erkennen, wenn der Browser de oder de-DE meldet', () => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE', 'de', 'en']);
      expect(detectBrowserLanguage()).toBe('de');
    });

    it('sollte Englisch erkennen, wenn der Browser en oder en-US meldet', () => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US', 'en']);
      expect(detectBrowserLanguage()).toBe('en');
    });

    it('sollte Deutsch als Standard-Fallback wählen, wenn eine andere Sprache gemeldet wird (z. B. fr-FR)', () => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR', 'es-ES']);
      expect(detectBrowserLanguage()).toBe('de');
    });

    it('sollte navigator.language prüfen, wenn languages leer ist', () => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue([]);
      vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-GB');
      expect(detectBrowserLanguage()).toBe('en');
    });
  });

  describe('getInitialLanguagePreference', () => {
    it('sollte "system" zurückgeben, wenn nichts im LocalStorage hinterlegt ist', () => {
      expect(getInitialLanguagePreference()).toBe('system');
    });

    it('sollte gespeicherte Präferenz de oder en auslesen', () => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en');
      expect(getInitialLanguagePreference()).toBe('en');

      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'de');
      expect(getInitialLanguagePreference()).toBe('de');
    });

    it('sollte ungültige Werte als "system" behandeln', () => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'invalid');
      expect(getInitialLanguagePreference()).toBe('system');
    });
  });

  describe('LanguageService Instanz', () => {
    it('sollte mit Browser-Sprache initialisieren und bei setPreference umschalten', () => {
      vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-DE']);
      const activeLangSpy = vi.fn();
      const translateSpy = vi.fn().mockImplementation((key: string) => `translated_${key}`);

      const mockInjector = {
        get: (token: unknown) => {
          if (token === TranslocoService) {
            return {
              setActiveLang: activeLangSpy,
              translate: translateSpy,
            };
          }
          return null;
        },
      } as any;

      const service = runInInjectionContext(mockInjector, () => new LanguageService());
      expect(service.currentLang()).toBe('de');
      expect(service.isSystem()).toBe(true);
      expect(activeLangSpy).toHaveBeenCalledWith('de');
      expect(document.documentElement.lang).toBe('de');

      service.setPreference('en');
      expect(service.preference()).toBe('en');
      expect(service.currentLang()).toBe('en');
      expect(service.isSystem()).toBe(false);
      expect(activeLangSpy).toHaveBeenCalledWith('en');
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
      expect(document.documentElement.lang).toBe('en');

      service.setPreference('system');
      expect(service.preference()).toBe('system');
      expect(service.currentLang()).toBe('de');
      expect(service.isSystem()).toBe(true);
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBeNull();

      expect(service.translate('common.save')).toBe('translated_common.save');
    });
  });

  describe('Date Utils Mehrsprachigkeit', () => {
    const today = '2027-01-01';

    it('sollte Datums-Badges auf Deutsch formatieren', () => {
      const h0 = formatForestDateHeading(today, today, 'de');
      expect(h0.badge).toBe('Heute');
      expect(h0.isToday).toBe(true);

      const h1 = formatForestDateHeading('2026-12-31', today, 'de');
      expect(h1.badge).toBe('Gestern');
      expect(h1.isToday).toBe(false);

      const h2 = formatForestDateHeading('2026-12-30', today, 'de');
      expect(h2.badge).toBe('Vorgestern');
      expect(h2.isToday).toBe(false);
    });

    it('sollte Datums-Badges auf Englisch formatieren', () => {
      const h0 = formatForestDateHeading(today, today, 'en');
      expect(h0.badge).toBe('Today');
      expect(h0.isToday).toBe(true);

      const h1 = formatForestDateHeading('2026-12-31', today, 'en');
      expect(h1.badge).toBe('Yesterday');
      expect(h1.isToday).toBe(false);

      const h2 = formatForestDateHeading('2026-12-30', today, 'en');
      expect(h2.badge).toBe('2 days ago');
      expect(h2.isToday).toBe(false);
    });

    it('sollte Backfill-Tage auf Deutsch und Englisch bereitstellen', () => {
      const deOpts = getBackfillDayOptions(today, 'de');
      expect(deOpts[0].title).toBe('Heute');
      expect(deOpts[1].title).toBe('Gestern');
      expect(deOpts[2].title).toBe('Vor 2 Tagen');

      const enOpts = getBackfillDayOptions(today, 'en');
      expect(enOpts[0].title).toBe('Today');
      expect(enOpts[1].title).toBe('Yesterday');
      expect(enOpts[2].title).toBe('2 days ago');
    });
  });
});
