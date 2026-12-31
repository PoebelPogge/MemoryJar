import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { AppComponent } from './app.component';
import { APP_VERSION } from '@memoryjar/shared-types';

describe('AppComponent', () => {
  it('sollte die aktuelle Versionsnummer definieren', () => {
    const comp = new AppComponent();
    expect(comp.version).toBe(APP_VERSION);
    expect(comp.version).toBe('1.1.0');
  });

  it('sollte die CSS-Klasse und das Styling für das Versions-Badge unten rechts besitzen', () => {
    const cmp = (AppComponent as any).ɵcmp;
    expect(cmp).toBeDefined();
    expect(cmp.styles.some((s: string) => s.includes('.app-version-badge'))).toBe(true);
    expect(cmp.styles.some((s: string) => s.includes('position: fixed'))).toBe(true);
    expect(cmp.styles.some((s: string) => s.includes('right:') && s.includes('bottom:'))).toBe(true);
  });
});
