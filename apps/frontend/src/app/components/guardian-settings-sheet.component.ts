import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { APP_VERSION } from '@memoryjar/shared-types';
import { AuthService } from '../core/auth.service';
import { ForestStoreService } from '../core/forest-store.service';
import { PushNotificationService } from '../core/push-notification.service';

const SPIRIT_AVATARS = ['🦊', '🦉', '🦌', '🦋', '🐿️', '🦔', '🌿', '🍄'];

@Component({
  selector: 'mj-guardian-settings-sheet',
  standalone: true,
  imports: [FormsModule, MatSlideToggleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="settings-sheet">
      <div class="sheet-handle" aria-hidden="true"></div>

      <header class="sheet-header">
        <div>
          <span class="eyebrow">🦉 Hüter-Profil & Rituale</span>
          <h2>Deine Einstellungen</h2>
        </div>
        <button type="button" class="close-btn" (click)="close()" aria-label="Schließen">
          <span class="material-symbols-rounded">close</span>
        </button>
      </header>

      <div class="scroll-body">
        <!-- 1. Name & Waldgeist-Avatar -->
        <section class="settings-block">
          <h3>Dein Waldgeist & Name</h3>
          <div class="spirit-picker">
            @for (sp of spirits; track sp) {
              <button
                type="button"
                class="spirit-btn"
                [class.selected]="avatarEmoji() === sp"
                (click)="avatarEmoji.set(sp)"
              >
                {{ sp }}
              </button>
            }
          </div>

          <div class="inline-field">
            <input
              type="text"
              class="forest-input"
              maxlength="40"
              placeholder="Dein Anzeigename"
              [ngModel]="displayName()"
              (ngModelChange)="displayName.set($event)"
            />
            <button
              type="button"
              class="forest-ghost-btn"
              [disabled]="!displayName().trim() || isSavingProfile()"
              (click)="saveProfile()"
            >
              Speichern
            </button>
          </div>
        </section>

        <!-- 2. Sanfte tägliche Web-Push Erinnerung -->
        <section class="settings-block">
          <div class="row-between">
            <div>
              <h3>Sanfte Tageserinnerung</h3>
              <p class="hint">Maximal einmal täglich ein leises Leuchten – ganz ohne Spam.</p>
            </div>
            <mat-slide-toggle
              [checked]="reminderEnabled()"
              (change)="toggleReminder($event.checked)"
            ></mat-slide-toggle>
          </div>

          @if (reminderEnabled()) {
            <div class="inline-field mt-8">
              <label class="time-label" for="remTime">Uhrzeit:</label>
              <input
                id="remTime"
                type="time"
                class="forest-input time-input"
                [ngModel]="reminderTime()"
                (ngModelChange)="updateReminderTime($event)"
              />
            </div>
          }
        </section>

        <!-- 3. Optionale Magic-Link E-Mail Absicherung (für Handywechsel) -->
        <section class="settings-block">
          <h3>Konto für Handywechsel absichern</h3>
          @if (auth.user()?.isEmailVerified && auth.user()?.email) {
            <p class="verified-badge">
              ✅ Abgesichert mit <strong>{{ auth.user()!.email }}</strong>
            </p>
          } @else {
            <p class="hint">
              Optional: Hinterlege deine E-Mail, um dich später per Magic-Link oder Login-Code (ohne Passwort) auf anderen Geräten anzumelden.
            </p>
            <div class="inline-field mt-8">
              <input
                type="email"
                class="forest-input"
                placeholder="deine@mail.de"
                [ngModel]="emailInput()"
                (ngModelChange)="emailInput.set($event)"
              />
              <button
                type="button"
                class="forest-ghost-btn"
                [disabled]="!emailInput().trim() || isSendingMagic()"
                (click)="sendMagicBackupLink()"
              >
                Link & Code
              </button>
            </div>
            @if (magicLinkSent()) {
              <div class="inline-field mt-8">
                <input
                  type="text"
                  inputmode="numeric"
                  maxlength="7"
                  class="forest-input code-input-small"
                  placeholder="6-stelliger Code"
                  [ngModel]="magicCodeInput()"
                  (ngModelChange)="magicCodeInput.set($event)"
                  (keyup.enter)="verifyMagicCode()"
                />
                <button
                  type="button"
                  class="golden-glow-btn verify-btn"
                  [disabled]="!magicCodeInput().trim() || isVerifyingMagicCode()"
                  (click)="verifyMagicCode()"
                >
                  Code bestätigen
                </button>
              </div>
            }
            @if (devMagicCodePreview() || devMagicPreview()) {
              <div class="dev-magic-box">
                @if (devMagicCodePreview()) {
                  <div class="dev-code-row">
                    <span>🧪 Test-Code:</span>
                    <button
                      type="button"
                      class="dev-code-badge"
                      (click)="magicCodeInput.set(devMagicCodePreview()!)"
                    >
                      {{ devMagicCodePreview() }} (einfügen)
                    </button>
                  </div>
                }
                @if (devMagicPreview()) {
                  <span>🧪 Lokaler Self-Hosted Magic-Link:</span>
                  <a [href]="devMagicPreview()!">{{ devMagicPreview() }}</a>
                }
              </div>
            }
          }
        </section>

        <!-- 4. Waldwache / Admin- & Moderationsbereich -->
        @if (auth.canAccessAdmin()) {
          <section class="settings-block admin-shortcut-block">
            <div class="row-between">
              <div>
                <h3>🛡️ Waldwache & Moderation</h3>
                <p class="hint">
                  Nutzer verwalten, Moderatoren ernennen, Konten deaktivieren oder löschen.
                </p>
              </div>
            </div>
            <button
              type="button"
              class="golden-glow-btn mt-8 full-width"
              (click)="openAdminConsole()"
            >
              <span class="material-symbols-rounded">admin_panel_settings</span>
              <span>Nutzerverwaltung öffnen</span>
            </button>
          </section>
        }

        <!-- 4. Aktuelles Erinnerungsglas verwalten / restlos auflösen (Option B) -->
        @if (store.activeJar(); as activeJar) {
          <section class="settings-block danger-zone">
            <h3>Aktuelles Glas: „{{ activeJar.title }}“</h3>
            @if (activeJar.status === 'pending') {
              <p class="hint">
                Einladungs-Code: <strong>{{ activeJar.inviteCode }}</strong>
              </p>
              <button type="button" class="forest-ghost-btn mb-10" (click)="copyCurrentInvite(activeJar.inviteCode)">
                🔗 Einladungslink kopieren
              </button>
            }

            @if (!confirmingDelete()) {
              <button
                type="button"
                class="dissolve-btn"
                (click)="confirmingDelete.set(true)"
              >
                🗑️ Dieses Erinnerungsglas auflösen…
              </button>
            } @else {
              <div class="confirm-delete-box">
                <p>
                  <strong>Wirklich restlos löschen?</strong> Das Glas „{{ activeJar.title }}“ und alle darin verschlüsselten Erinnerungen werden für euch beide unwiderruflich aus der Datenbank entfernt.
                </p>
                <div class="confirm-actions">
                  <button type="button" class="forest-ghost-btn" (click)="confirmingDelete.set(false)">
                    Abbrechen
                  </button>
                  <button type="button" class="confirm-danger-btn" (click)="dissolveActiveJar(activeJar.id)">
                    Endgültig löschen
                  </button>
                </div>
              </div>
            }
          </section>
        }

        <div class="sheet-version">MemoryJar v{{ version }}</div>
      </div>
    </div>
  `,
  styles: [
    `
      .settings-sheet {
        display: flex;
        flex-direction: column;
        gap: 12px;
        max-height: 84dvh;
      }

      .sheet-handle {
        width: 42px;
        height: 4px;
        border-radius: 999px;
        background: rgba(255, 224, 130, 0.32);
        margin: 0 auto 2px;
      }

      .sheet-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;

        .eyebrow {
          font-size: 0.76rem;
          font-weight: 600;
          color: var(--firefly-gold);
        }

        h2 {
          margin: 2px 0 0;
          font-family: var(--font-serif);
          font-size: 1.48rem;
          color: var(--firefly-core);
        }
      }

      .close-btn {
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(255, 255, 255, 0.12);
        color: var(--text-secondary);
        width: 34px;
        height: 34px;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }

      .scroll-body {
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding-right: 2px;
      }

      .settings-block {
        padding: 14px;
        border-radius: 18px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 224, 130, 0.16);

        h3 {
          margin: 0 0 8px;
          font-size: 0.94rem;
          color: var(--firefly-core);
        }
      }

      .hint {
        margin: 0;
        font-size: 0.79rem;
        color: var(--text-secondary);
        line-height: 1.45;
      }

      .spirit-picker {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
        margin-bottom: 10px;
      }

      .spirit-btn {
        width: 38px;
        height: 38px;
        border-radius: 12px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(7, 18, 11, 0.55);
        font-size: 1.25rem;
        cursor: pointer;

        &.selected {
          border-color: var(--firefly-gold);
          background: rgba(255, 213, 79, 0.22);
          box-shadow: 0 0 10px rgba(255, 202, 40, 0.25);
        }
      }

      .inline-field {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .mt-8 {
        margin-top: 10px;
      }

      .mb-10 {
        margin-bottom: 10px;
      }

      .row-between {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }

      .forest-input {
        flex: 1;
        min-width: 0;
        padding: 10px 13px;
        border-radius: 12px;
        border: 1px solid var(--glass-border);
        background: rgba(7, 18, 11, 0.72);
        color: var(--text-primary);
        font-family: var(--font-sans);
        font-size: 0.92rem;
        outline: none;
      }

      .time-label {
        font-size: 0.84rem;
        color: var(--text-secondary);
      }

      .time-input {
        max-width: 140px;
      }

      .verified-badge {
        margin: 0;
        font-size: 0.84rem;
        color: #a7f3d0;
      }

      .admin-shortcut-block {
        border-color: rgba(255, 224, 130, 0.4);
        background: rgba(25, 45, 30, 0.5);

        .full-width {
          width: 100%;
          justify-content: center;
          gap: 8px;
        }
      }

      .dev-magic-box {
        margin-top: 10px;
        padding: 10px;
        border-radius: 12px;
        background: rgba(255, 224, 130, 0.1);
        border: 1px dashed var(--firefly-gold);
        font-size: 0.76rem;
        display: flex;
        flex-direction: column;
        gap: 4px;
        word-break: break-all;

        a {
          color: var(--firefly-gold);
        }
      }

      .code-input-small {
        letter-spacing: 0.18em;
        font-family: monospace, var(--font-sans);
        font-weight: 600;
        text-align: center;
      }

      .verify-btn {
        padding: 9px 14px;
        font-size: 0.82rem;
        white-space: nowrap;
      }

      .dev-code-row {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 2px;
      }

      .dev-code-badge {
        background: rgba(255, 202, 40, 0.25);
        border: 1px solid var(--firefly-gold);
        color: var(--firefly-gold);
        border-radius: 6px;
        padding: 2px 7px;
        font-family: monospace;
        font-weight: bold;
        font-size: 0.82rem;
        cursor: pointer;
      }

      .danger-zone {
        border-color: rgba(248, 113, 113, 0.25);
      }

      .dissolve-btn {
        width: 100%;
        padding: 10px 14px;
        border-radius: 12px;
        border: 1px solid rgba(248, 113, 113, 0.4);
        background: rgba(127, 29, 29, 0.25);
        color: #fca5a5;
        font-family: var(--font-sans);
        font-size: 0.84rem;
        font-weight: 600;
        cursor: pointer;
      }

      .confirm-delete-box {
        padding: 12px;
        border-radius: 14px;
        background: rgba(127, 29, 29, 0.35);
        border: 1px solid rgba(248, 113, 113, 0.55);

        p {
          margin: 0 0 10px;
          font-size: 0.8rem;
          color: #fecaca;
          line-height: 1.45;
        }
      }

      .confirm-actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
      }

      .confirm-danger-btn {
        padding: 9px 15px;
        border-radius: 999px;
        border: none;
        background: #ef4444;
        color: #fff;
        font-weight: 700;
        font-size: 0.82rem;
        cursor: pointer;
      }

      .sheet-version {
        text-align: center;
        font-size: 0.72rem;
        letter-spacing: 0.04em;
        color: var(--text-muted);
        opacity: 0.45;
        padding: 8px 0 4px;
        user-select: none;
      }
    `,
  ],
})
export class GuardianSettingsSheetComponent {
  readonly version = APP_VERSION;
  readonly auth = inject(AuthService);
  readonly store = inject(ForestStoreService);
  private readonly router = inject(Router);
  private readonly pushService = inject(PushNotificationService);
  private readonly sheetRef = inject(MatBottomSheetRef<GuardianSettingsSheetComponent>);
  private readonly snackBar = inject(MatSnackBar);

  readonly spirits = SPIRIT_AVATARS;
  readonly displayName = signal<string>(this.auth.user()?.displayName || '');
  readonly avatarEmoji = signal<string>(this.auth.user()?.avatarEmoji || '🦊');
  readonly reminderEnabled = signal<boolean>(
    Boolean(this.auth.user()?.reminderSettings?.enabled),
  );
  readonly reminderTime = signal<string>(
    this.auth.user()?.reminderSettings?.time || '20:30',
  );
  readonly emailInput = signal<string>(this.auth.user()?.email || '');
  readonly devMagicPreview = signal<string | null>(null);
  readonly devMagicCodePreview = signal<string | null>(null);
  readonly magicCodeInput = signal<string>('');
  readonly magicLinkSent = signal<boolean>(false);

  readonly isSavingProfile = signal<boolean>(false);
  readonly isSendingMagic = signal<boolean>(false);
  readonly isVerifyingMagicCode = signal<boolean>(false);
  readonly confirmingDelete = signal<boolean>(false);

  close(): void {
    this.sheetRef.dismiss();
  }

  openAdminConsole(): void {
    this.sheetRef.dismiss();
    this.router.navigate(['/admin']);
  }

  async saveProfile(): Promise<void> {
    this.isSavingProfile.set(true);
    try {
      await this.auth.updateProfile({
        displayName: this.displayName().trim(),
        avatarEmoji: this.avatarEmoji(),
      });
      await this.store.reloadJars(this.store.activeJar()?.id);
      this.snackBar.open('🌿 Dein Hüter-Profil wurde aktualisiert.', undefined, {
        duration: 2600,
      });
    } finally {
      this.isSavingProfile.set(false);
    }
  }

  async toggleReminder(enabled: boolean): Promise<void> {
    this.reminderEnabled.set(enabled);
    const timezone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';

    if (enabled) {
      const pushRes = await this.pushService.enablePushNotifications();
      if (!pushRes.ok && pushRes.reason) {
        this.snackBar.open(pushRes.reason, 'OK', { duration: 4500 });
      }
    }

    await this.auth.updateProfile({
      reminderSettings: {
        enabled,
        time: this.reminderTime(),
        timezone,
      },
    });
  }

  async updateReminderTime(time: string): Promise<void> {
    if (!time) return;
    this.reminderTime.set(time);
    const timezone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
    await this.auth.updateProfile({
      reminderSettings: {
        enabled: this.reminderEnabled(),
        time,
        timezone,
      },
    });
    this.snackBar.open(`🕯️ Erinnerung auf ${time} Uhr gestellt.`, undefined, {
      duration: 2200,
    });
  }

  async sendMagicBackupLink(): Promise<void> {
    const email = this.emailInput().trim();
    if (!email) return;

    this.isSendingMagic.set(true);
    try {
      const res = await this.auth.requestMagicLink(email, this.displayName());
      this.magicLinkSent.set(true);
      if (res.devMagicLinkPreview) {
        this.devMagicPreview.set(res.devMagicLinkPreview);
      }
      if (res.devMagicCodePreview) {
        this.devMagicCodePreview.set(res.devMagicCodePreview);
      }
      this.snackBar.open(res.message, undefined, { duration: 3500 });
    } catch (err: unknown) {
      const msg =
        (err as { error?: { message?: string } })?.error?.message ||
        'Magic-Link konnte nicht gesendet werden.';
      this.snackBar.open(msg, 'OK', { duration: 3800 });
    } finally {
      this.isSendingMagic.set(false);
    }
  }

  async verifyMagicCode(): Promise<void> {
    const email = this.emailInput().trim();
    const code = this.magicCodeInput().trim();
    if (!email || !code || this.isVerifyingMagicCode()) return;

    this.isVerifyingMagicCode.set(true);
    try {
      await this.auth.verifyMagicCode(email, code);
      this.magicLinkSent.set(false);
      this.magicCodeInput.set('');
      this.devMagicPreview.set(null);
      this.devMagicCodePreview.set(null);
      this.snackBar.open('✨ E-Mail-Adresse erfolgreich bestätigt!', undefined, {
        duration: 3000,
      });
    } catch (err: unknown) {
      const msg =
        (err as { error?: { message?: string } })?.error?.message ||
        'Login-Code ist ungültig oder abgelaufen.';
      this.snackBar.open(msg, 'OK', { duration: 3800 });
    } finally {
      this.isVerifyingMagicCode.set(false);
    }
  }

  async copyCurrentInvite(code: string): Promise<void> {
    const url = `${window.location.origin}/invite/${code}`;
    await navigator.clipboard?.writeText(url);
    this.snackBar.open('🔗 Einladungslink kopiert!', undefined, { duration: 2500 });
  }

  async dissolveActiveJar(jarId: string): Promise<void> {
    try {
      await this.store.dissolveJar(jarId);
      this.snackBar.open(
        '🍃 Das Erinnerungsglas und alle Einträge wurden restlos gelöscht.',
        undefined,
        { duration: 3600 },
      );
      this.sheetRef.dismiss();
    } catch {
      this.snackBar.open('Löschen fehlgeschlagen – bist du online?', 'OK', {
        duration: 3500,
      });
    }
  }
}
