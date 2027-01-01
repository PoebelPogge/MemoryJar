import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatBottomSheet, MatBottomSheetModule } from '@angular/material/bottom-sheet';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatRippleModule } from '@angular/material/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { InvitePreviewResponse, JarSummary } from '@memoryjar/shared-types';
import { AuthService } from '../core/auth.service';
import { ForestStoreService } from '../core/forest-store.service';
import { LanguageService } from '../core/language.service';
import { EnchantedJarSvgComponent } from '../components/enchanted-jar-svg.component';
import { DayCardComponent } from '../components/day-card.component';
import {
  MomentComposerData,
  MomentComposerSheetComponent,
} from '../components/moment-composer-sheet.component';
import { JarDashboardSheetComponent } from '../components/jar-dashboard-sheet.component';
import { GuardianSettingsSheetComponent } from '../components/guardian-settings-sheet.component';

const ONBOARDING_SPIRITS = ['🦊', '🦉', '🦌', '🦋', '🐿️', '🦔', '🌿', '🍄'];

@Component({
  selector: 'mj-forest-sanctuary',
  standalone: true,
  imports: [
    FormsModule,
    MatBottomSheetModule,
    MatSnackBarModule,
    MatRippleModule,
    TranslocoPipe,
    EnchantedJarSvgComponent,
    DayCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main
      class="sanctuary-shell"
      (touchstart)="onTouchStart($event)"
      (touchmove)="onTouchMove($event)"
      (touchend)="onTouchEnd()"
    >
      <!-- ================= 1. ONBOARDING / EINLADUNGS-LICHTUNG (ohne Registrierungs-Hürde) ================= -->
      @if (!auth.isAuthenticated()) {
        <section class="onboarding-container">
          <div class="brand-badge">{{ 'brand.badge' | transloco }}</div>

          <mj-enchanted-jar-svg
            [plaqueTitle]="invitePreview()?.title || 'MemoryJar'"
            [entriesCount]="5"
            [myTodayFilled]="true"
            [partnerTodayFilled]="true"
          />

          @if (invitePreview(); as inv) {
            <div class="invite-banner enchanted-glass-card">
              <span class="inv-avatar">{{ inv.creatorAvatarEmoji }}</span>
              <div [innerHTML]="'onboarding.invite_banner' | transloco: { creator: inv.creatorDisplayName, title: inv.title }"></div>
            </div>
          } @else {
            <h1 class="hero-headline">{{ 'onboarding.hero_headline' | transloco }}</h1>
            <p class="hero-sub">
              {{ 'onboarding.hero_sub' | transloco }}
            </p>
          }

          @if (!showMagicRecovery()) {
            <div class="onboarding-card enchanted-glass-card">
              <label class="onb-label">{{ 'onboarding.spirit_label' | transloco }}</label>
              <div class="spirit-row">
                @for (sp of spirits; track sp) {
                  <button
                    type="button"
                    class="spirit-choice"
                    [class.active]="selectedSpirit() === sp"
                    (click)="selectedSpirit.set(sp)"
                  >
                    {{ sp }}
                  </button>
                }
              </div>

              <label class="onb-label" for="nicknameInput">{{ 'onboarding.nickname_label' | transloco }}</label>
              <input
                id="nicknameInput"
                type="text"
                class="onb-input"
                maxlength="40"
                [placeholder]="'onboarding.nickname_placeholder' | transloco"
                [ngModel]="nicknameInput()"
                (ngModelChange)="nicknameInput.set($event)"
                (keyup.enter)="startJourney()"
              />

              <button
                type="button"
                class="golden-glow-btn start-btn"
                [disabled]="!nicknameInput().trim() || isStarting()"
                (click)="startJourney()"
              >
                <span class="material-symbols-rounded">auto_awesome</span>
                <span>
                  {{
                    invitePreview()
                      ? ('onboarding.btn_start_invite' | transloco)
                      : ('onboarding.btn_start_fresh' | transloco)
                  }}
                </span>
              </button>

              <button
                type="button"
                class="link-btn"
                (click)="showMagicRecovery.set(true)"
              >
                {{ 'onboarding.magic_login_link' | transloco }}
              </button>
            </div>
          } @else {
            <div class="onboarding-card enchanted-glass-card">
              @if (!recoveryCodeRequested()) {
                <label class="onb-label" for="recoveryEmail">{{ 'onboarding.recovery_email_label' | transloco }}</label>
                <input
                  id="recoveryEmail"
                  type="email"
                  class="onb-input"
                  [placeholder]="'onboarding.recovery_email_placeholder' | transloco"
                  [ngModel]="recoveryEmail()"
                  (ngModelChange)="recoveryEmail.set($event)"
                  (keyup.enter)="sendRecoveryLink()"
                />
                <button
                  type="button"
                  class="golden-glow-btn start-btn"
                  [disabled]="!recoveryEmail().trim() || isStarting()"
                  (click)="sendRecoveryLink()"
                >
                  <span>{{ 'onboarding.recovery_btn_send' | transloco }}</span>
                </button>

                <button
                  type="button"
                  class="link-btn"
                  (click)="recoveryCodeRequested.set(true)"
                >
                  {{ 'onboarding.recovery_have_code' | transloco }}
                </button>
              } @else {
                <div class="code-sent-hint">
                  <span>{{ 'onboarding.recovery_code_sent_hint' | transloco }}</span>
                </div>

                <label class="onb-label" for="recoveryEmailConfirm">{{ 'onboarding.recovery_email_confirm_label' | transloco }}</label>
                <input
                  id="recoveryEmailConfirm"
                  type="email"
                  class="onb-input"
                  [placeholder]="'onboarding.recovery_email_placeholder' | transloco"
                  [ngModel]="recoveryEmail()"
                  (ngModelChange)="recoveryEmail.set($event)"
                />

                <label class="onb-label" for="recoveryCodeInput">{{ 'onboarding.recovery_code_label' | transloco }}</label>
                <input
                  id="recoveryCodeInput"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  maxlength="7"
                  class="onb-input code-input"
                  [placeholder]="'onboarding.recovery_code_placeholder' | transloco"
                  [ngModel]="recoveryCodeInput()"
                  (ngModelChange)="recoveryCodeInput.set($event)"
                  (keyup.enter)="verifyRecoveryCode()"
                />

                <button
                  type="button"
                  class="golden-glow-btn start-btn"
                  [disabled]="!recoveryEmail().trim() || !recoveryCodeInput().trim() || isVerifyingCode()"
                  (click)="verifyRecoveryCode()"
                >
                  <span>{{ 'onboarding.recovery_btn_verify' | transloco }}</span>
                </button>

                @if (devMagicCode() || devMagicUrl()) {
                  <div class="dev-preview-link">
                    @if (devMagicCode()) {
                      <div class="dev-code-row">
                        <span>🧪 Test-Code:</span>
                        <button
                          type="button"
                          class="dev-code-badge"
                          (click)="recoveryCodeInput.set(devMagicCode()!)"
                        >
                          {{ devMagicCode() }} (einfügen)
                        </button>
                      </div>
                    }
                    @if (devMagicUrl()) {
                      <span>Lokaler Magic-Link:</span>
                      <a [href]="devMagicUrl()!">{{ devMagicUrl() }}</a>
                    }
                  </div>
                }

                <div class="recovery-actions">
                  <button
                    type="button"
                    class="link-btn"
                    [disabled]="!recoveryEmail().trim() || isStarting()"
                    (click)="sendRecoveryLink()"
                  >
                    {{ 'onboarding.recovery_btn_resend' | transloco }}
                  </button>
                </div>
              }

              <button
                type="button"
                class="link-btn"
                (click)="cancelMagicRecovery()"
              >
                {{ 'onboarding.recovery_btn_back' | transloco }}
              </button>
            </div>
          }
        </section>
      } @else {
        <!-- ================= 2. EINGELOGGTE ZAUBERWALD-HAUPTANSICHT ================= -->

        <!-- Obere Leiste: Aktive Waldlichtung + Offline-Status + Swipe-Punkte -->
        <header class="top-bar">
          <button
            type="button"
            matRipple
            class="clearing-selector-pill"
            (click)="openJarDashboard()"
          >
            @if (store.activeJar(); as jar) {
              <span class="pill-emoji">{{ jar.partner?.avatarEmoji || '🕯️' }}</span>
              <span class="pill-text">
                <span class="pill-title">{{ jar.title }}</span>
                <span class="pill-partner">
                  {{ jar.partner ? ('sanctuary.with_partner' | transloco: { name: jar.partner.displayName }) : ('sanctuary.waiting_for_bestie' | transloco) }}
                </span>
              </span>
            } @else {
              <span class="pill-emoji">🌲</span>
              <span class="pill-text">
                <span class="pill-title">{{ 'sanctuary.select_clearing' | transloco }}</span>
              </span>
            }
            <span class="material-symbols-rounded expand-icon">expand_more</span>
          </button>

          @if (!store.isOnline() || store.pendingSyncCount() > 0) {
            <button
              type="button"
              class="sync-status-chip"
              (click)="store.flushSyncQueue()"
              [title]="'common.saved_in_moss_tooltip' | transloco"
            >
              @if (!store.isOnline()) {
                🌙 {{ 'common.offline' | transloco }} ({{ store.pendingSyncCount() }})
              } @else if (store.isSyncing()) {
                {{ 'common.syncing' | transloco }}
              } @else {
                {{ 'common.in_moss' | transloco: { count: store.pendingSyncCount() } }}
              }
            </button>
          }
        </header>

        <!-- Horizontale Jar-Dots (bei mehreren Gläsern) -->
        @if (store.jars().length > 1) {
          <div class="jar-carousel-dots" role="tablist" [attr.aria-label]="'sanctuary.switch_jars' | transloco">
            <button
              type="button"
              class="arrow-nav-btn"
              (click)="store.selectRelativeJar(-1)"
              [attr.aria-label]="'sanctuary.prev_jar' | transloco"
            >
              ‹
            </button>
            @for (j of store.jars(); track j.id) {
              <button
                type="button"
                class="jar-dot"
                [class.active]="store.activeJar()?.id === j.id"
                [class.has-nudge]="!!j.pendingNudge"
                (click)="store.selectJar(j.id)"
                [attr.aria-label]="j.title"
              ></button>
            }
            <button
              type="button"
              class="arrow-nav-btn"
              (click)="store.selectRelativeJar(1)"
              [attr.aria-label]="'sanctuary.next_jar' | transloco"
            >
              ›
            </button>
          </div>
        }

        <!-- Falls Nutzer eingeloggt einen fremden Invite-Link geöffnet hat -->
        @if (invitePreview(); as inv) {
          <div class="pending-join-banner enchanted-glass-card">
            <div class="pj-text">
              <span>{{ inv.creatorAvatarEmoji }}</span>
              <div [innerHTML]="'sanctuary.pending_join' | transloco: { creator: inv.creatorDisplayName, title: inv.title }"></div>
            </div>
            <div class="pj-actions">
              <button type="button" class="forest-ghost-btn" (click)="dismissInvitePreview()">
                {{ 'common.later' | transloco }}
              </button>
              <button type="button" class="golden-glow-btn" (click)="acceptPendingInvite()">
                {{ 'sanctuary.join_btn' | transloco }}
              </button>
            </div>
          </div>
        }

        <!-- Bewegliche Lichtungs-Bühne (reagiert auf horizontales Wischen!) -->
        <div
          class="swipe-stage"
          [style.transform]="'translate3d(' + swipeOffsetX() + 'px, 0, 0)'"
          [class.swiping]="isSwipingHorizontally()"
        >
          @if (store.activeJar(); as activeJar) {
            <!-- Das leuchtende MemoryJar auf dem bemoosten Baumstumpf -->
            <section class="jar-hero-section">
              <mj-enchanted-jar-svg
                [plaqueTitle]="activeJar.title"
                [entriesCount]="activeJar.totalEntriesCount"
                [myTodayFilled]="activeJar.myTodayFilled"
                [partnerTodayFilled]="activeJar.partnerTodayFilled"
                [hasIncomingFirefly]="!!activeJar.pendingNudge"
                [scrollDropTrigger]="store.scrollDropTrigger()"
                [fireflyFlightTrigger]="store.fireflyFlightTrigger()"
                (jarTapped)="openComposer()"
              />

              <div class="jar-stats-whisper">
                <span>{{ 'sanctuary.encrypted_memories_count' | transloco: { count: activeJar.totalEntriesCount } }}</span>
              </div>

              <!-- Empfangenes Glühwürmchen (Anstupser vom Bestie) -->
              @if (activeJar.pendingNudge; as nudge) {
                <div class="firefly-nudge-banner enchanted-glass-card">
                  <div class="nudge-msg">
                    <span class="nudge-spark">✨</span>
                    <div [innerHTML]="'sanctuary.firefly_nudge_received' | transloco: { name: nudge.fromDisplayName }"></div>
                  </div>
                  <div class="nudge-btns">
                    <button
                      type="button"
                      class="golden-glow-btn compact-btn"
                      (click)="openComposer()"
                    >
                      {{ 'sanctuary.share_moment' | transloco }}
                    </button>
                    <button
                      type="button"
                      class="forest-ghost-btn compact-btn"
                      (click)="store.acknowledgeFireflyNudge(activeJar.id)"
                    >
                      {{ 'sanctuary.nudge_acknowledged' | transloco }}
                    </button>
                  </div>
                </div>
              }

              <!-- Einladungs-Karte solange Bestie noch nicht beigetreten ist -->
              @if (activeJar.status === 'pending') {
                <div class="waiting-bestie-card enchanted-glass-card">
                  <div class="wb-head">{{ 'sanctuary.waiting_card_title' | transloco }}</div>
                  <p>
                    {{ 'sanctuary.waiting_card_text' | transloco }}
                  </p>
                  <div class="wb-code-row">
                    <span class="wb-code">{{ activeJar.inviteCode }}</span>
                    <button
                      type="button"
                      class="golden-glow-btn compact-btn"
                      (click)="shareJarInvite(activeJar)"
                    >
                      <span class="material-symbols-rounded">share</span>
                      <span>{{ 'common.share' | transloco }}</span>
                    </button>
                  </div>
                </div>
              }
            </section>

            <!-- Chronologisch scrollbare Timeline aller Tages-Karten -->
            <section class="timeline-section" [attr.aria-label]="'sanctuary.timeline_aria' | transloco">
              @if (store.activeTimeline(); as tl) {
                @for (day of tl.days; track day.localDate) {
                  <mj-day-card
                    [day]="day"
                    [me]="activeJar.me"
                    [partner]="activeJar.partner"
                    (writeOrEditRequested)="openComposer($event)"
                    (reactionToggled)="onToggleReaction(activeJar.id, $event)"
                  />
                }

                @if (tl.nextCursorDate && store.isOnline()) {
                  <div class="load-more-wrap">
                    <button
                      type="button"
                      class="forest-ghost-btn"
                      (click)="store.loadMoreTimelineDays(activeJar.id)"
                    >
                      {{ 'sanctuary.load_more_days' | transloco }}
                    </button>
                  </div>
                }
              }
            </section>
          } @else {
            <!-- Noch gar kein Glas erstellt -->
            <section class="first-jar-invitation enchanted-glass-card">
              <mj-enchanted-jar-svg
                plaqueTitle="MemoryJar"
                [entriesCount]="3"
                [myTodayFilled]="true"
              />
              <h2>{{ 'sanctuary.welcome_title' | transloco: { emoji: auth.user()?.avatarEmoji, name: auth.user()?.displayName } }}</h2>
              <p>
                {{ 'sanctuary.welcome_text' | transloco }}
              </p>
              <div class="first-jar-btns">
                <button type="button" class="golden-glow-btn" (click)="openJarDashboard('create')">
                  {{ 'sanctuary.btn_create_first_jar' | transloco }}
                </button>
                <button type="button" class="forest-ghost-btn" (click)="openJarDashboard('join')">
                  {{ 'sanctuary.btn_redeem_code' | transloco }}
                </button>
              </div>
            </section>
          }
        </div>

        <!-- ================= DAUMEN-FREUNDLICHES SCHWEBENDES WALD-DOCK ================= -->
        <nav class="thumb-forest-dock enchanted-glass-card" aria-label="Hauptaktionen">
          <button
            type="button"
            matRipple
            class="dock-icon-btn"
            (click)="openJarDashboard()"
          >
            <span class="icon-wrap">
              <span class="material-symbols-rounded">forest</span>
              @if (store.totalUnreadFireflies() > 0) {
                <span class="unread-dot"></span>
              }
            </span>
            <span class="dock-label">{{ 'sanctuary.dock_jars' | transloco: { count: store.jars().length } }}</span>
          </button>

          <button
            type="button"
            matRipple
            class="golden-glow-btn dock-hero-cta"
            [disabled]="!store.activeJar()"
            (click)="openComposer()"
          >
            <span class="material-symbols-rounded">add</span>
            <span>{{ store.activeJar()?.myTodayFilled ? ('sanctuary.dock_edit_today' | transloco) : ('sanctuary.dock_create_moment' | transloco) }}</span>
          </button>

          <button
            type="button"
            matRipple
            class="dock-icon-btn"
            [disabled]="!canSendFirefly()"
            (click)="nudgePartner()"
            [title]="'sanctuary.dock_nudge_tooltip' | transloco"
          >
            <span class="material-symbols-rounded">flare</span>
            <span class="dock-label">{{ 'sanctuary.dock_nudge' | transloco }}</span>
          </button>

          <button
            type="button"
            matRipple
            class="dock-icon-btn"
            (click)="openGuardianSettings()"
          >
            <span class="spirit-dock-avatar">{{ auth.user()?.avatarEmoji || '🦊' }}</span>
            <span class="dock-label">{{ 'sanctuary.dock_guardian' | transloco }}</span>
          </button>
        </nav>
      }
    </main>
  `,
  styles: [
    `
      .sanctuary-shell {
        position: relative;
        z-index: 1;
        max-width: 480px;
        min-height: 100dvh;
        margin: 0 auto;
        padding: calc(12px + env(safe-area-inset-top)) 16px
          calc(108px + env(safe-area-inset-bottom));
        display: flex;
        flex-direction: column;
      }

      /* Onboarding */
      .onboarding-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        padding-top: 10px;
        gap: 12px;
      }

      .brand-badge {
        font-size: 0.75rem;
        font-weight: 600;
        color: var(--firefly-gold);
        background: rgba(20, 44, 29, 0.7);
        border: 1px solid var(--glass-border);
        padding: 5px 13px;
        border-radius: 999px;
        backdrop-filter: blur(8px);
      }

      .hero-headline {
        margin: 0;
        font-family: var(--font-serif);
        font-size: 1.95rem;
        line-height: 1.15;
        color: var(--firefly-core);
      }

      .hero-sub {
        margin: 0;
        font-size: 0.9rem;
        line-height: 1.5;
        color: var(--text-secondary);
        max-width: 380px;
      }

      .invite-banner {
        display: flex;
        align-items: center;
        gap: 12px;
        text-align: left;
        padding: 13px 16px;
        width: 100%;
        border-color: var(--firefly-gold);
        font-size: 0.9rem;
        line-height: 1.45;

        .inv-avatar {
          font-size: 1.8rem;
        }
      }

      .onboarding-card {
        width: 100%;
        padding: 18px;
        display: flex;
        flex-direction: column;
        gap: 11px;
        text-align: left;
        margin-top: 4px;
      }

      .onb-label {
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--firefly-gold);
      }

      .spirit-row {
        display: grid;
        grid-template-columns: repeat(8, 1fr);
        gap: 5px;
      }

      .spirit-choice {
        aspect-ratio: 1;
        border-radius: 11px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(7, 18, 11, 0.55);
        font-size: 1.2rem;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;

        &.active {
          border-color: var(--firefly-gold);
          background: rgba(255, 213, 79, 0.24);
          transform: scale(1.08);
          box-shadow: 0 0 12px rgba(255, 202, 40, 0.28);
        }
      }

      .onb-input {
        width: 100%;
        padding: 13px 15px;
        border-radius: 14px;
        border: 1px solid var(--glass-border-strong);
        background: rgba(7, 18, 11, 0.78);
        color: var(--text-primary);
        font-family: var(--font-sans);
        font-size: 1rem;
        outline: none;

        &:focus {
          border-color: var(--firefly-amber);
          box-shadow: 0 0 0 3px rgba(255, 202, 40, 0.2);
        }
      }

      .start-btn {
        width: 100%;
        margin-top: 4px;
      }

      .link-btn {
        background: transparent;
        border: none;
        color: var(--text-secondary);
        font-family: var(--font-sans);
        font-size: 0.79rem;
        text-decoration: underline;
        cursor: pointer;
        text-align: center;
        padding: 4px;
      }

      .dev-preview-link {
        padding: 10px;
        border-radius: 12px;
        background: rgba(255, 224, 130, 0.12);
        border: 1px dashed var(--firefly-gold);
        font-size: 0.75rem;
        word-break: break-all;
        display: flex;
        flex-direction: column;
        gap: 4px;

        a {
          color: var(--firefly-gold);
        }
      }

      .code-input {
        letter-spacing: 0.25em;
        font-family: monospace, var(--font-sans);
        font-size: 1.25rem;
        font-weight: 700;
        text-align: center;
      }

      .code-sent-hint {
        font-size: 0.82rem;
        color: var(--text-secondary);
        line-height: 1.4;
        background: rgba(255, 213, 79, 0.08);
        border: 1px solid rgba(255, 213, 79, 0.2);
        border-radius: 10px;
        padding: 8px 11px;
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
        font-size: 0.85rem;
        cursor: pointer;
      }

      .recovery-actions {
        display: flex;
        justify-content: center;
        gap: 12px;
      }

      /* Top Bar */
      .top-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 8px;
      }

      .clearing-selector-pill {
        display: inline-flex;
        align-items: center;
        gap: 9px;
        padding: 7px 13px;
        border-radius: 999px;
        border: 1px solid var(--glass-border-strong);
        background: rgba(15, 34, 22, 0.78);
        backdrop-filter: blur(12px);
        color: var(--text-primary);
        font-family: var(--font-sans);
        cursor: pointer;
        max-width: 72%;

        .pill-emoji {
          font-size: 1.25rem;
        }

        .pill-text {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          min-width: 0;
        }

        .pill-title {
          font-size: 0.86rem;
          font-weight: 700;
          color: var(--firefly-core);
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          max-width: 185px;
        }

        .pill-partner {
          font-size: 0.7rem;
          color: var(--text-secondary);
        }

        .expand-icon {
          font-size: 18px;
          color: var(--firefly-gold);
        }
      }

      .sync-status-chip {
        padding: 6px 11px;
        border-radius: 999px;
        border: 1px dashed rgba(255, 224, 130, 0.5);
        background: rgba(91, 61, 36, 0.65);
        color: var(--firefly-gold);
        font-size: 0.73rem;
        font-weight: 600;
        cursor: pointer;
        white-space: nowrap;
      }

      /* Jar Carousel Dots */
      .jar-carousel-dots {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        margin-bottom: 4px;
      }

      .arrow-nav-btn {
        background: transparent;
        border: none;
        color: var(--firefly-gold);
        font-size: 1.2rem;
        padding: 0 6px;
        cursor: pointer;
        opacity: 0.75;
      }

      .jar-dot {
        width: 8px;
        height: 8px;
        padding: 0;
        border-radius: 999px;
        border: none;
        background: rgba(255, 224, 130, 0.28);
        cursor: pointer;
        transition: all 0.22s ease;

        &.active {
          width: 24px;
          background: var(--firefly-gold);
          box-shadow: 0 0 10px rgba(255, 213, 79, 0.7);
        }

        &.has-nudge {
          box-shadow: 0 0 8px 2px #ffb300;
        }
      }

      .pending-join-banner {
        padding: 13px 15px;
        margin-bottom: 12px;
        border-color: var(--firefly-gold);
        display: flex;
        flex-direction: column;
        gap: 10px;

        .pj-text {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 0.88rem;
        }

        .pj-actions {
          display: flex;
          justify-content: flex-end;
          gap: 8px;
        }
      }

      .swipe-stage {
        transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1);
        will-change: transform;

        &.swiping {
          transition: none;
        }
      }

      .jar-hero-section {
        display: flex;
        flex-direction: column;
        align-items: center;
        margin-bottom: 16px;
      }

      .jar-stats-whisper {
        margin-top: -4px;
        font-size: 0.77rem;
        color: var(--text-secondary);
        opacity: 0.85;
      }

      .firefly-nudge-banner {
        width: 100%;
        margin-top: 12px;
        padding: 13px 15px;
        border-color: var(--firefly-gold);
        background: linear-gradient(
          135deg,
          rgba(255, 213, 79, 0.18) 0%,
          rgba(23, 52, 34, 0.82) 100%
        );
        display: flex;
        flex-direction: column;
        gap: 10px;

        .nudge-msg {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 0.88rem;
        }

        .nudge-spark {
          font-size: 1.4rem;
        }

        .nudge-btns {
          display: flex;
          gap: 8px;
        }
      }

      .waiting-bestie-card {
        width: 100%;
        margin-top: 12px;
        padding: 14px 16px;
        border-color: rgba(255, 224, 130, 0.45);

        .wb-head {
          font-family: var(--font-serif);
          font-size: 1.18rem;
          font-weight: 700;
          color: var(--firefly-core);
          margin-bottom: 4px;
        }

        p {
          margin: 0 0 10px;
          font-size: 0.82rem;
          color: var(--text-secondary);
          line-height: 1.45;
        }

        .wb-code-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
        }

        .wb-code {
          font-family: monospace;
          font-size: 1.12rem;
          font-weight: 700;
          letter-spacing: 0.1em;
          color: var(--firefly-gold);
          padding: 7px 12px;
          border-radius: 10px;
          background: rgba(7, 18, 11, 0.72);
          border: 1px dashed rgba(255, 224, 130, 0.5);
        }
      }

      .compact-btn {
        padding: 8px 14px;
        font-size: 0.82rem;
      }

      .timeline-section {
        display: flex;
        flex-direction: column;
      }

      .load-more-wrap {
        display: flex;
        justify-content: center;
        margin: 8px 0 16px;
      }

      .first-jar-invitation {
        padding: 22px 18px;
        text-align: center;
        margin-top: 12px;

        h2 {
          margin: 6px 0 8px;
          font-family: var(--font-serif);
          font-size: 1.55rem;
          color: var(--firefly-core);
        }

        p {
          margin: 0 0 16px;
          font-size: 0.88rem;
          color: var(--text-secondary);
          line-height: 1.5;
        }

        .first-jar-btns {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
      }

      /* Thumb-Zone Bottom Forest Dock */
      .thumb-forest-dock {
        position: fixed;
        left: 50%;
        bottom: calc(12px + env(safe-area-inset-bottom));
        transform: translateX(-50%);
        width: calc(100% - 24px);
        max-width: 456px;
        padding: 8px 12px;
        border-radius: 999px;
        background: rgba(11, 25, 16, 0.88);
        border: 1px solid var(--glass-border-strong);
        box-shadow:
          0 14px 36px rgba(0, 0, 0, 0.72),
          0 0 20px rgba(255, 202, 40, 0.12);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        z-index: 20;
      }

      .dock-icon-btn {
        background: transparent;
        border: none;
        color: var(--text-secondary);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        padding: 6px 10px;
        border-radius: 16px;
        font-family: var(--font-sans);
        cursor: pointer;
        transition: color 0.15s ease;

        &:hover:not(:disabled) {
          color: var(--firefly-gold);
        }

        &:disabled {
          opacity: 0.38;
          cursor: not-allowed;
        }

        .dock-label {
          font-size: 0.67rem;
          font-weight: 600;
        }
      }

      .icon-wrap {
        position: relative;
        display: inline-flex;
      }

      .unread-dot {
        position: absolute;
        top: -2px;
        right: -4px;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #ffca28;
        box-shadow: 0 0 8px #ffca28;
      }

      .spirit-dock-avatar {
        font-size: 1.25rem;
        line-height: 22px;
      }

      .dock-hero-cta {
        padding: 11px 18px;
        font-size: 0.9rem;
        flex-shrink: 0;
      }
    `,
  ],
})
export class ForestSanctuaryPageComponent implements OnInit {
  readonly auth = inject(AuthService);
  readonly store = inject(ForestStoreService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly bottomSheet = inject(MatBottomSheet);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly langService = inject(LanguageService);

  readonly spirits = ONBOARDING_SPIRITS;
  readonly selectedSpirit = signal<string>('🦊');
  readonly nicknameInput = signal<string>('');
  readonly isStarting = signal<boolean>(false);

  readonly showMagicRecovery = signal<boolean>(false);
  readonly recoveryEmail = signal<string>('');
  readonly recoveryCodeInput = signal<string>('');
  readonly recoveryCodeRequested = signal<boolean>(false);
  readonly devMagicUrl = signal<string | null>(null);
  readonly devMagicCode = signal<string | null>(null);
  readonly isVerifyingCode = signal<boolean>(false);

  readonly inviteCodeFromRoute = signal<string | null>(null);
  readonly invitePreview = signal<InvitePreviewResponse | null>(null);

  /* Horizontales Wischen zwischen Jars */
  readonly swipeOffsetX = signal<number>(0);
  readonly isSwipingHorizontally = signal<boolean>(false);
  private touchStartX = 0;
  private touchStartY = 0;
  private swipeAxisLocked: 'none' | 'x' | 'y' = 'none';

  readonly canSendFirefly = computed(() => {
    const jar = this.store.activeJar();
    return Boolean(jar && jar.status === 'active' && jar.partner);
  });

  async ngOnInit(): Promise<void> {
    // 1. Prüfen, ob ein Magic-Link eingelöst wird (/magic-login?token=...)
    const magicToken = this.route.snapshot.queryParamMap.get('token');
    if (magicToken) {
      try {
        const user = await this.auth.verifyMagicLink(magicToken);
        this.snackBar.open(this.langService.translate('onboarding.welcome_back', { name: user.displayName }), undefined, {
          duration: 3400,
        });
        await this.router.navigate(['/'], { replaceUrl: true });
      } catch {
        this.snackBar.open(this.langService.translate('onboarding.magic_link_expired'), this.langService.translate('common.ok'), {
          duration: 4200,
        });
      }
    }

    // 2. Prüfen, ob ein Bestie-Einladungslink geöffnet wurde (/invite/:code)
    const inviteCode = this.route.snapshot.paramMap.get('code');
    if (inviteCode) {
      this.inviteCodeFromRoute.set(inviteCode);
      try {
        const preview = await this.store.previewInvite(inviteCode);
        this.invitePreview.set(preview);
      } catch {
        this.snackBar.open(this.langService.translate('onboarding.invite_not_found'), this.langService.translate('common.ok'), {
          duration: 4000,
        });
      }
    }

    // 3. Falls bereits angemeldet: Waldlichtungen laden
    if (this.auth.isAuthenticated()) {
      const preferredJar = this.route.snapshot.queryParamMap.get('jar');
      await this.store.initializeForest(preferredJar);
      void this.auth.refreshMe();
    }
  }

  async startJourney(): Promise<void> {
    const name = this.nicknameInput().trim();
    if (!name || this.isStarting()) return;

    this.isStarting.set(true);
    try {
      await this.auth.quickStart(name, this.selectedSpirit());
      const pendingCode = this.inviteCodeFromRoute();

      if (pendingCode) {
        try {
          const joined = await this.store.joinJarByCode(pendingCode);
          this.invitePreview.set(null);
          this.inviteCodeFromRoute.set(null);
          await this.router.navigate(['/'], { replaceUrl: true });
          this.snackBar.open(
            this.langService.translate('sanctuary.joined_with_partner', {
              title: joined.title,
              partner: joined.partner?.displayName || 'Bestie',
            }),
            undefined,
            { duration: 4000 },
          );
          return;
        } catch (joinErr: unknown) {
          const msg =
            (joinErr as { error?: { message?: string } })?.error?.message ||
            this.langService.translate('sanctuary.invite_expired');
          this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 4000 });
        }
      }

      await this.store.initializeForest();
    } finally {
      this.isStarting.set(false);
    }
  }

  async sendRecoveryLink(): Promise<void> {
    const email = this.recoveryEmail().trim();
    if (!email || this.isStarting()) return;

    this.isStarting.set(true);
    try {
      const res = await this.auth.requestMagicLink(email);
      this.recoveryCodeRequested.set(true);
      if (res.devMagicLinkPreview) {
        this.devMagicUrl.set(res.devMagicLinkPreview);
      }
      if (res.devMagicCodePreview) {
        this.devMagicCode.set(res.devMagicCodePreview);
      }
      this.snackBar.open(res.message, undefined, { duration: 4000 });
    } catch (err: unknown) {
      const msg =
        (err as { error?: { message?: string } })?.error?.message ||
        this.langService.translate('sanctuary.send_magic_error');
      this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 3800 });
    } finally {
      this.isStarting.set(false);
    }
  }

  async verifyRecoveryCode(): Promise<void> {
    const email = this.recoveryEmail().trim();
    const code = this.recoveryCodeInput().trim();
    if (!email || !code || this.isVerifyingCode()) return;

    this.isVerifyingCode.set(true);
    try {
      const user = await this.auth.verifyMagicCode(email, code);
      this.snackBar.open(this.langService.translate('onboarding.welcome_back', { name: user.displayName }), undefined, {
        duration: 3500,
      });

      const pendingCode = this.inviteCodeFromRoute();
      if (pendingCode) {
        try {
          const joined = await this.store.joinJarByCode(pendingCode);
          this.invitePreview.set(null);
          this.inviteCodeFromRoute.set(null);
          await this.router.navigate(['/'], { replaceUrl: true });
          this.snackBar.open(
            this.langService.translate('sanctuary.joined_with_partner', {
              title: joined.title,
              partner: joined.partner?.displayName || 'Bestie',
            }),
            undefined,
            { duration: 4000 },
          );
          this.cancelMagicRecovery();
          return;
        } catch (joinErr: unknown) {
          const msg =
            (joinErr as { error?: { message?: string } })?.error?.message ||
            this.langService.translate('sanctuary.invite_expired');
          this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 4000 });
        }
      }

      this.cancelMagicRecovery();
      await this.store.initializeForest();
    } catch (err: unknown) {
      const msg =
        (err as { error?: { message?: string } })?.error?.message ||
        this.langService.translate('sanctuary.code_invalid');
      this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 4000 });
    } finally {
      this.isVerifyingCode.set(false);
    }
  }

  cancelMagicRecovery(): void {
    this.showMagicRecovery.set(false);
    this.recoveryCodeRequested.set(false);
    this.recoveryCodeInput.set('');
    this.devMagicCode.set(null);
    this.devMagicUrl.set(null);
  }

  async acceptPendingInvite(): Promise<void> {
    const code = this.inviteCodeFromRoute();
    if (!code) return;

    try {
      const joined = await this.store.joinJarByCode(code);
      this.dismissInvitePreview();
      this.snackBar.open(this.langService.translate('sanctuary.joined_success', { title: joined.title }), undefined, {
        duration: 3500,
      });
    } catch (err: unknown) {
      const errBody = (err as { error?: { message?: string; existingJarId?: string } })?.error;
      this.dismissInvitePreview();
      if (errBody?.existingJarId) {
        await this.store.selectJar(errBody.existingJarId);
      }
      this.snackBar.open(
        errBody?.message || this.langService.translate('sanctuary.join_error'),
        this.langService.translate('common.ok'),
        { duration: 4200 },
      );
    }
  }

  dismissInvitePreview(): void {
    this.invitePreview.set(null);
    this.inviteCodeFromRoute.set(null);
    void this.router.navigate(['/'], { replaceUrl: true });
  }

  openComposer(initialDate?: string): void {
    const jar = this.store.activeJar();
    if (!jar) {
      this.openJarDashboard('create');
      return;
    }

    const data: MomentComposerData = {
      jarId: jar.id,
      jarTitle: jar.title,
      partnerName: jar.partner?.displayName || null,
      initialDate,
      existingDays: this.store.activeTimeline()?.days || [],
    };

    this.bottomSheet.open(MomentComposerSheetComponent, {
      data,
      autoFocus: false,
    });
  }

  openJarDashboard(initialMode?: 'list' | 'create' | 'join'): void {
    const ref = this.bottomSheet.open(JarDashboardSheetComponent, {
      autoFocus: false,
    });
    if (initialMode && initialMode !== 'list') {
      if (initialMode === 'create') {
        ref.instance.openCreateTab();
      } else {
        ref.instance.mode.set('join');
      }
    }
  }

  openGuardianSettings(): void {
    this.bottomSheet.open(GuardianSettingsSheetComponent, {
      autoFocus: false,
    });
  }

  async onToggleReaction(
    jarId: string,
    event: { entryId: string; localDate: string; emoji: string },
  ): Promise<void> {
    await this.store.toggleEmojiReaction(
      jarId,
      event.entryId,
      event.localDate,
      event.emoji,
    );
  }

  async nudgePartner(): Promise<void> {
    const jar = this.store.activeJar();
    if (!jar) return;

    try {
      const res = await this.store.sendFireflyNudge(jar.id);
      this.snackBar.open(
        res.queuedOffline
          ? this.langService.translate('sanctuary.nudge_queued_offline')
          : this.langService.translate('sanctuary.nudge_sent_to_partner', {
              name: jar.partner?.displayName || 'Bestie',
            }),
        undefined,
        { duration: 3200 },
      );
    } catch (err: unknown) {
      const msg =
        (err as { error?: { message?: string } })?.error?.message ||
        this.langService.translate('sanctuary.nudge_error');
      this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 3800 });
    }
  }

  async shareJarInvite(jar: JarSummary): Promise<void> {
    const url = `${window.location.origin}/invite/${jar.inviteCode}`;
    const text = this.langService.translate('sanctuary.share_text', {
      title: jar.title,
      code: jar.inviteCode,
    });
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MemoryJar', text, url });
        return;
      } catch {
        // Fallback to Clipboard
      }
    }
    await navigator.clipboard?.writeText(url);
    this.snackBar.open(this.langService.translate('common.copied'), undefined, {
      duration: 3000,
    });
  }

  /* ================= HORIZONTALES WISCHEN ZUM WECHSELN DER JARS ================= */
  onTouchStart(ev: TouchEvent): void {
    if (this.store.jars().length <= 1 || ev.touches.length !== 1) return;
    this.touchStartX = ev.touches[0].clientX;
    this.touchStartY = ev.touches[0].clientY;
    this.swipeAxisLocked = 'none';
  }

  onTouchMove(ev: TouchEvent): void {
    if (this.store.jars().length <= 1 || ev.touches.length !== 1) return;
    const dx = ev.touches[0].clientX - this.touchStartX;
    const dy = ev.touches[0].clientY - this.touchStartY;

    if (this.swipeAxisLocked === 'none') {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      this.swipeAxisLocked = Math.abs(dx) > Math.abs(dy) * 1.25 ? 'x' : 'y';
    }

    if (this.swipeAxisLocked === 'x') {
      this.isSwipingHorizontally.set(true);
      // Gedämpfte Auslenkung für haptisches Federgefühl
      const damped = Math.max(-110, Math.min(110, dx * 0.48));
      this.swipeOffsetX.set(damped);
    }
  }

  onTouchEnd(): void {
    if (!this.isSwipingHorizontally()) {
      this.swipeAxisLocked = 'none';
      return;
    }

    const finalOffset = this.swipeOffsetX();
    this.isSwipingHorizontally.set(false);
    this.swipeOffsetX.set(0);
    this.swipeAxisLocked = 'none';

    if (finalOffset <= -42) {
      void this.store.selectRelativeJar(1);
    } else if (finalOffset >= 42) {
      void this.store.selectRelativeJar(-1);
    }
  }
}
