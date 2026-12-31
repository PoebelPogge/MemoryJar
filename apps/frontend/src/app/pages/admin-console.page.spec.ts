import '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { AdminConsolePageComponent } from './admin-console.page';

describe('AdminConsolePageComponent Email Management', () => {
  it('besitzt Methoden und Styles für das Setzen und Editieren von E-Mails nur als Admin', () => {
    const cmp = (AdminConsolePageComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp;
    expect(cmp).toBeDefined();

    // Methoden für E-Mail-Verwaltung auf der Komponente vorhanden
    const proto = AdminConsolePageComponent.prototype as unknown as Record<string, unknown>;
    expect(typeof proto['startEditingEmail']).toBe('function');
    expect(typeof proto['cancelEditingEmail']).toBe('function');
    expect(typeof proto['saveUserEmail']).toBe('function');
    expect(typeof proto['clearUserEmail']).toBe('function');

    // Styles für Email-Editor und Email-Button vorhanden
    expect(cmp.styles.some((s: string) => s.includes('.inline-email-editor'))).toBe(true);
    expect(cmp.styles.some((s: string) => s.includes('.email-btn'))).toBe(true);
    expect(cmp.styles.some((s: string) => s.includes('.icon-edit-btn'))).toBe(true);
  });
});
