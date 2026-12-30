import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatRippleModule } from '@angular/material/core';
import { JarSummary } from '@memoryjar/shared-types';
import { ForestStoreService } from '../core/forest-store.service';

type DashboardTab = 'list' | 'create' | 'join';

@Component({
  selector: 'mj-jar-dashboard-sheet',
  standalone: true,
  imports: [FormsModule, MatRippleModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="dashboard-sheet">
      <div class="sheet-handle" aria-hidden="true"></div>

      <header class="dash-header">
        <div>
          <span class="eyebrow">🌲 Deine Waldlichtungen</span>
          <h2>Erinnerungsgläser</h2>
        </div>
        <button type="button" class="close-btn" (click)="close()" aria-label="Schließen">
          <span class="material-symbols-rounded">close</span>
        </button>
      </header>

      <!-- Tab-Umschalter: Übersicht / Neues Glas / Code einlösen -->
      <div class="mode-switcher">
        <button
          type="button"
          class="mode-btn"
          [class.active]="mode() === 'list'"
          (click)="mode.set('list')"
        >
          Alle Gläser ({{ store.jars().length }})
        </button>
        <button
          type="button"
          class="mode-btn"
          [class.active]="mode() === 'create'"
          (click)="openCreateTab()"
        >
          + Neues Glas
        </button>
        <button
          type="button"
          class="mode-btn"
          [class.active]="mode() === 'join'"
          (click)="mode.set('join')"
        >
          Code einlösen
        </button>
      </div>

      @if (mode() === 'list') {
        <div class="jars-grid">
          @for (jar of store.jars(); track jar.id) {
            <button
              type="button"
              matRipple
              class="jar-tile"
              [class.active-jar]="store.activeJar()?.id === jar.id"
              (click)="selectAndClose(jar.id)"
            >
              <div class="jar-mini-icon" [class.both-glow]="jar.myTodayFilled && jar.partnerTodayFilled">
                <span class="partner-spirit">{{ jar.partner?.avatarEmoji || '🕯️' }}</span>
                @if (jar.pendingNudge) {
                  <span class="firefly-badge" title="Glühwürmchen erhalten!">✨</span>
                }
              </div>

              <div class="jar-tile-info">
                <div class="jar-title-row">
                  <span class="jar-name">{{ jar.title }}</span>
                  @if (store.activeJar()?.id === jar.id) {
                    <span class="active-tag">Aktiv</span>
                  }
                </div>
                <span class="partner-sub">
                  @if (jar.partner) {
                    Mit {{ jar.partner.displayName }} · {{ jar.totalEntriesCount }} Momente
                  } @else {
                    Wartet auf Bestie · Code: <strong>{{ jar.inviteCode }}</strong>
                  }
                </span>

                <div class="today-status-row">
                  @if (jar.pendingNudge) {
                    <span class="status-nudge">✨ {{ jar.pendingNudge.fromDisplayName }} hat dich angestupst</span>
                  } @else if (jar.myTodayFilled && jar.partnerTodayFilled) {
                    <span class="status-complete">🌟 Beide Momente leuchten heute</span>
                  } @else if (jar.myTodayFilled) {
                    <span class="status-half">💛 Dein Moment leuchtet bereits</span>
                  } @else if (jar.partnerTodayFilled) {
                    <span class="status-half">🌿 {{ jar.partner?.displayName }} hat heute geteilt</span>
                  } @else {
                    <span class="status-idle">🌙 Heute noch still</span>
                  }
                </div>
              </div>

              <span class="material-symbols-rounded chevron">chevron_right</span>
            </button>
          } @empty {
            <div class="empty-clearing">
              <p>Noch steht kein Erinnerungsglas auf deiner Lichtung.</p>
              <div class="empty-actions">
                <button type="button" class="golden-glow-btn" (click)="openCreateTab()">
                  + Erstes Glas aufstellen
                </button>
              </div>
            </div>
          }
        </div>
        @if (store.jars().length > 1) {
          <p class="swipe-tip">
            💡 Tipp: Auf der Hauptansicht kannst du durch horizontales Wischen direkt zwischen deinen Gläsern wechseln.
          </p>
        }
      }

      @if (mode() === 'create') {
        <div class="sub-panel">
          @if (!newlyCreatedJar()) {
            <p class="panel-desc">
              Stelle ein neues Erinnerungsglas für dich und genau einen Lieblingsmenschen auf.
            </p>
            <label class="field-label" for="jarTitleInput">Name eurer Lichtung / eures Glases</label>
            <input
              id="jarTitleInput"
              type="text"
              class="forest-input"
              maxlength="50"
              placeholder="z. B. Abendlicht mit Clara"
              [ngModel]="newJarTitle()"
              (ngModelChange)="newJarTitle.set($event)"
            />
            <button
              type="button"
              class="golden-glow-btn full-w"
              [disabled]="isBusy() || !store.isOnline()"
              (click)="createNewJar()"
            >
              <span class="material-symbols-rounded">local_florist</span>
              <span>{{ isBusy() ? 'Glas wird geformt…' : 'Glas aufstellen & Link erhalten' }}</span>
            </button>
          } @else {
            <div class="invite-ready-card">
              <div class="sparkle-head">✨ Euer Glas steht bereit!</div>
              <p>Teile diesen Code oder Link mit deinem Bestie (keine Registrierung nötig):</p>
              <div class="code-box">{{ newlyCreatedJar()!.inviteCode }}</div>
              <div class="share-actions">
                <button type="button" class="golden-glow-btn" (click)="shareInvite(newlyCreatedJar()!)">
                  <span class="material-symbols-rounded">share</span>
                  <span>Einladungslink teilen</span>
                </button>
                <button type="button" class="forest-ghost-btn" (click)="selectAndClose(newlyCreatedJar()!.id)">
                  Zum Glas öffnen
                </button>
              </div>
            </div>
          }
        </div>
      }

      @if (mode() === 'join') {
        <div class="sub-panel">
          <p class="panel-desc">
            Hat dir jemand einen Bestie-Code geschickt? Gib ihn hier ein, um euer gemeinsames Glas zu verbinden.
          </p>
          <label class="field-label" for="inviteCodeInput">Bestie-Code</label>
          <input
            id="inviteCodeInput"
            type="text"
            class="forest-input code-input"
            maxlength="16"
            placeholder="WALD-XXXXX"
            [ngModel]="joinCodeInput()"
            (ngModelChange)="joinCodeInput.set($event.toUpperCase())"
          />
          <button
            type="button"
            class="golden-glow-btn full-w"
            [disabled]="!joinCodeInput().trim() || isBusy() || !store.isOnline()"
            (click)="redeemCode()"
          >
            <span class="material-symbols-rounded">diversity_1</span>
            <span>{{ isBusy() ? 'Verbinde…' : 'Mit Bestie verbinden' }}</span>
          </button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .dashboard-sheet {
        display: flex;
        flex-direction: column;
        gap: 14px;
        max-height: 82dvh;
      }

      .sheet-handle {
        width: 42px;
        height: 4px;
        border-radius: 999px;
        background: rgba(255, 224, 130, 0.32);
        margin: 0 auto 2px;
      }

      .dash-header {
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
          font-size: 1.5rem;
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

      .mode-switcher {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 6px;
        padding: 4px;
        background: rgba(7, 18, 11, 0.65);
        border-radius: 14px;
        border: 1px solid rgba(255, 224, 130, 0.18);
      }

      .mode-btn {
        padding: 8px 6px;
        border: none;
        border-radius: 10px;
        background: transparent;
        color: var(--text-secondary);
        font-family: var(--font-sans);
        font-size: 0.79rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.16s ease;

        &.active {
          background: rgba(255, 213, 79, 0.2);
          color: var(--firefly-core);
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3);
        }
      }

      .jars-grid {
        display: flex;
        flex-direction: column;
        gap: 10px;
        overflow-y: auto;
        padding-right: 2px;
        max-height: 52dvh;
      }

      .jar-tile {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 12px;
        text-align: left;
        padding: 13px 14px;
        border-radius: 18px;
        border: 1px solid rgba(255, 224, 130, 0.18);
        background: rgba(255, 255, 255, 0.045);
        color: var(--text-primary);
        font-family: var(--font-sans);
        cursor: pointer;
        transition: all 0.18s ease;

        &.active-jar {
          border-color: var(--firefly-gold);
          background: linear-gradient(
            135deg,
            rgba(255, 224, 130, 0.14) 0%,
            rgba(35, 71, 47, 0.5) 100%
          );
          box-shadow: 0 0 18px rgba(255, 202, 40, 0.15);
        }
      }

      .jar-mini-icon {
        position: relative;
        width: 46px;
        height: 46px;
        border-radius: 15px;
        background: rgba(255, 224, 130, 0.1);
        border: 1px solid rgba(255, 224, 130, 0.34);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.45rem;
        flex-shrink: 0;

        &.both-glow {
          background: radial-gradient(circle, rgba(255, 224, 130, 0.36), rgba(255, 179, 0, 0.12));
          box-shadow: 0 0 14px rgba(255, 213, 79, 0.35);
        }
      }

      .firefly-badge {
        position: absolute;
        top: -5px;
        right: -5px;
        font-size: 0.9rem;
        animation: pulseBadge 1.4s infinite alternate;
      }

      .jar-tile-info {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }

      .jar-title-row {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .jar-name {
        font-weight: 700;
        font-size: 0.96rem;
        color: var(--firefly-core);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .active-tag {
        font-size: 0.66rem;
        font-weight: 700;
        text-transform: uppercase;
        color: #241709;
        background: var(--firefly-gold);
        padding: 1px 7px;
        border-radius: 999px;
      }

      .partner-sub {
        font-size: 0.78rem;
        color: var(--text-secondary);
      }

      .today-status-row {
        font-size: 0.74rem;
        margin-top: 2px;
      }

      .status-nudge {
        color: #ffd54f;
        font-weight: 600;
      }
      .status-complete {
        color: #a7f3d0;
      }
      .status-half {
        color: #fde68a;
      }
      .status-idle {
        color: var(--text-muted);
      }

      .chevron {
        color: var(--text-muted);
      }

      .swipe-tip {
        margin: 0;
        font-size: 0.75rem;
        color: var(--text-muted);
        text-align: center;
      }

      .sub-panel {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 6px 0;
      }

      .panel-desc {
        margin: 0;
        font-size: 0.88rem;
        color: var(--text-secondary);
        line-height: 1.48;
      }

      .field-label {
        font-size: 0.78rem;
        font-weight: 600;
        color: var(--firefly-gold);
      }

      .forest-input {
        width: 100%;
        padding: 13px 15px;
        border-radius: 14px;
        border: 1px solid var(--glass-border-strong);
        background: rgba(7, 18, 11, 0.72);
        color: var(--text-primary);
        font-family: var(--font-sans);
        font-size: 0.98rem;
        outline: none;

        &:focus {
          border-color: var(--firefly-amber);
          box-shadow: 0 0 0 3px rgba(255, 202, 40, 0.18);
        }
      }

      .code-input {
        text-transform: uppercase;
        letter-spacing: 0.12em;
        font-weight: 700;
        text-align: center;
      }

      .full-w {
        width: 100%;
      }

      .invite-ready-card {
        text-align: center;
        padding: 16px;
        border-radius: 18px;
        background: rgba(255, 224, 130, 0.08);
        border: 1px solid var(--glass-border-strong);

        .sparkle-head {
          font-family: var(--font-serif);
          font-size: 1.35rem;
          font-weight: 700;
          color: var(--firefly-core);
          margin-bottom: 6px;
        }

        p {
          margin: 0 0 12px;
          font-size: 0.85rem;
          color: var(--text-secondary);
        }
      }

      .code-box {
        font-family: monospace;
        font-size: 1.35rem;
        font-weight: 700;
        letter-spacing: 0.14em;
        color: var(--firefly-gold);
        padding: 11px;
        border-radius: 12px;
        background: rgba(7, 18, 11, 0.85);
        border: 1px dashed var(--firefly-gold);
        margin-bottom: 14px;
      }

      .share-actions {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .empty-clearing {
        text-align: center;
        padding: 20px 10px;
        color: var(--text-secondary);
      }

      @keyframes pulseBadge {
        from {
          transform: scale(0.92);
        }
        to {
          transform: scale(1.18);
        }
      }
    `,
  ],
})
export class JarDashboardSheetComponent {
  readonly store = inject(ForestStoreService);
  private readonly sheetRef = inject(MatBottomSheetRef<JarDashboardSheetComponent>);
  private readonly snackBar = inject(MatSnackBar);

  readonly mode = signal<DashboardTab>('list');
  readonly newJarTitle = signal<string>('');
  readonly joinCodeInput = signal<string>('');
  readonly isBusy = signal<boolean>(false);
  readonly newlyCreatedJar = signal<JarSummary | null>(null);

  openCreateTab(): void {
    this.newlyCreatedJar.set(null);
    this.newJarTitle.set('');
    this.mode.set('create');
  }

  close(): void {
    this.sheetRef.dismiss();
  }

  async selectAndClose(jarId: string): Promise<void> {
    await this.store.selectJar(jarId);
    this.sheetRef.dismiss();
  }

  async createNewJar(): Promise<void> {
    if (this.isBusy()) return;
    this.isBusy.set(true);
    try {
      const created = await this.store.createJar(
        this.newJarTitle().trim() || 'Unsere Waldlichtung',
      );
      this.newlyCreatedJar.set(created);
    } catch (err: unknown) {
      const msg =
        (err as { error?: { message?: string } })?.error?.message ||
        'Glas konnte nicht erstellt werden.';
      this.snackBar.open(msg, 'OK', { duration: 3500 });
    } finally {
      this.isBusy.set(false);
    }
  }

  async shareInvite(jar: JarSummary): Promise<void> {
    const url = `${window.location.origin}/invite/${jar.inviteCode}`;
    const shareText = `✨ Komm mit mir auf unsere eigene kleine Waldlichtung in MemoryJar ("${jar.title}")! Code: ${jar.inviteCode}`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'MemoryJar Einladung',
          text: shareText,
          url,
        });
        return;
      } catch {
        // Nutzer hat Share-Sheet geschlossen -> Fallback auf Zwischenablage
      }
    }

    await navigator.clipboard?.writeText(url);
    this.snackBar.open('🔗 Einladungslink in die Zwischenablage kopiert!', undefined, {
      duration: 3000,
    });
  }

  async redeemCode(): Promise<void> {
    const code = this.joinCodeInput().trim();
    if (!code || this.isBusy()) return;

    this.isBusy.set(true);
    try {
      const joined = await this.store.joinJarByCode(code);
      this.snackBar.open(
        `🌿 Verbunden! Ihr teilt jetzt "${joined.title}".`,
        undefined,
        { duration: 3500 },
      );
      this.sheetRef.dismiss();
    } catch (err: unknown) {
      const errBody = (err as { error?: { message?: string; existingJarId?: string } })?.error;
      if (errBody?.existingJarId) {
        this.snackBar.open(
          errBody.message || 'Ihr teilt bereits ein gemeinsames MemoryJar – wir öffnen es für dich!',
          undefined,
          { duration: 4200 },
        );
        await this.selectAndClose(errBody.existingJarId);
        return;
      }
      this.snackBar.open(
        errBody?.message || 'Code konnte nicht eingelöst werden.',
        'OK',
        { duration: 4000 },
      );
    } finally {
      this.isBusy.set(false);
    }
  }
}
