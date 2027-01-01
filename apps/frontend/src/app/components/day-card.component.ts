import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatRippleModule } from '@angular/material/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  FOREST_REACTION_EMOJIS,
  JarParticipant,
  MemoryEntryDto,
  TimelineDayCard,
} from '@memoryjar/shared-types';
import { formatForestDateHeading, getLocalTodayDate } from '../core/date-utils';
import { LanguageService } from '../core/language.service';

@Component({
  selector: 'mj-day-card',
  standalone: true,
  imports: [MatRippleModule, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article
      class="day-card enchanted-glass-card"
      [class.is-today]="dateHeading().isToday"
    >
      <!-- Tages-Header mit Blätterranke & Offline-Indikator -->
      <header class="day-header">
        <div class="date-title-wrap">
          @if (dateHeading().badge) {
            <span class="day-badge">{{ dateHeading().badge }}</span>
          }
          <h3 class="day-date">{{ dateHeading().formatted }}</h3>
        </div>

        @if (day().pendingOfflineSync) {
          <span class="offline-pill" [title]="'common.saved_in_moss_tooltip' | transloco">
            {{ 'common.saved_in_moss' | transloco }}
          </span>
        }
      </header>

      <div class="moments-pair">
        <!-- 1. MEIN MOMENT -->
        <section class="moment-slot my-slot" [class.empty-slot]="!day().myEntry">
          <div class="slot-meta">
            <span class="author-chip">
              <span class="avatar-emoji">{{ me().avatarEmoji }}</span>
              <span class="author-name">{{ me().displayName }}</span>
              <span class="you-tag">{{ 'common.you' | transloco }}</span>
            </span>

            @if (day().myEntry && day().canWriteMyEntry) {
              <button
                type="button"
                class="icon-edit-btn"
                (click)="writeOrEditRequested.emit(day().localDate)"
                [attr.aria-label]="'timeline.edit_my_entry' | transloco"
              >
                <span class="material-symbols-rounded">edit</span>
              </button>
            }
          </div>

          @if (day().myEntry; as myEntry) {
            <p class="moment-text">{{ myEntry.content }}</p>
            <div class="reactions-row">
              @for (r of myEntry.reactions; track r.emoji) {
                <button
                  type="button"
                  matRipple
                  class="reaction-pill"
                  [class.active]="r.reactedByMe"
                  (click)="onToggleReaction(myEntry, r.emoji)"
                >
                  <span class="r-emoji">{{ r.emoji }}</span>
                  <span class="r-count">{{ r.count }}</span>
                </button>
              }
              <button
                type="button"
                class="reaction-add-btn"
                (click)="togglePickerFor(myEntry.id)"
                [attr.aria-label]="'timeline.add_reaction' | transloco"
              >
                <span>😊+</span>
              </button>
            </div>

            @if (openPickerEntryId() === myEntry.id) {
              <div class="emoji-picker-popover">
                @for (emoji of forestEmojis; track emoji) {
                  <button
                    type="button"
                    class="emoji-choice"
                    (click)="selectPickerEmoji(myEntry, emoji)"
                  >
                    {{ emoji }}
                  </button>
                }
              </div>
            }
          } @else if (day().canWriteMyEntry) {
            <button
              type="button"
              matRipple
              class="invite-write-box"
              (click)="writeOrEditRequested.emit(day().localDate)"
            >
              <span class="sparkle-icon">✨</span>
              <span>
                {{
                  dateHeading().isToday
                    ? ('timeline.prompt_today' | transloco)
                    : ('timeline.prompt_past' | transloco)
                }}
              </span>
            </button>
          } @else {
            <p class="silent-forest-note">{{ 'timeline.waiting_both' | transloco }}</p>
          }
        </section>

        <!-- Zarter goldener Trenner zwischen beiden Menschen -->
        <div class="pair-divider" aria-hidden="true">
          <span class="leaf-ornament">🌿</span>
        </div>

        <!-- 2. BESTIE MOMENT (sofort sichtbar ohne Zwang!) -->
        <section class="moment-slot partner-slot" [class.empty-slot]="!day().partnerEntry">
          <div class="slot-meta">
            <span class="author-chip">
              <span class="avatar-emoji">{{ partner()?.avatarEmoji || '🦋' }}</span>
              <span class="author-name">{{ partner()?.displayName || ('sanctuary.waiting_for_bestie' | transloco) }}</span>
            </span>
          </div>

          @if (day().partnerEntry; as pEntry) {
            <p class="moment-text parchment-glow">{{ pEntry.content }}</p>

            <!-- Slack-Style Emoji Reactions -->
            <div class="reactions-row">
              @for (r of pEntry.reactions; track r.emoji) {
                <button
                  type="button"
                  matRipple
                  class="reaction-pill"
                  [class.active]="r.reactedByMe"
                  (click)="onToggleReaction(pEntry, r.emoji)"
                >
                  <span class="r-emoji">{{ r.emoji }}</span>
                  <span class="r-count">{{ r.count }}</span>
                </button>
              }
              <button
                type="button"
                class="reaction-add-btn"
                (click)="togglePickerFor(pEntry.id)"
                [attr.aria-label]="'timeline.add_reaction' | transloco"
              >
                <span>😊+</span>
              </button>
            </div>

            @if (openPickerEntryId() === pEntry.id) {
              <div class="emoji-picker-popover">
                @for (emoji of forestEmojis; track emoji) {
                  <button
                    type="button"
                    class="emoji-choice"
                    (click)="selectPickerEmoji(pEntry, emoji)"
                  >
                    {{ emoji }}
                  </button>
                }
              </div>
            }
          } @else {
            <p class="silent-forest-note">
              @if (!partner()) {
                {{ 'sanctuary.waiting_card_title' | transloco }}
              } @else if (dateHeading().isToday) {
                {{ 'timeline.waiting_partner' | transloco: { name: partner()!.displayName } }}
              } @else {
                {{ 'timeline.waiting_both' | transloco }}
              }
            </p>
          }
        </section>
      </div>
    </article>
  `,
  styles: [
    `
      .day-card {
        padding: 16px 16px 18px;
        margin-bottom: 16px;
        transition: border-color 0.25s ease;
      }

      .day-card.is-today {
        border-color: rgba(255, 224, 130, 0.52);
        box-shadow:
          0 14px 36px rgba(3, 10, 6, 0.62),
          0 0 26px rgba(255, 202, 40, 0.11),
          inset 0 1px 0 rgba(255, 240, 189, 0.35);
      }

      .day-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 14px;
      }

      .date-title-wrap {
        display: flex;
        align-items: center;
        gap: 9px;
        flex-wrap: wrap;
      }

      .day-badge {
        background: linear-gradient(135deg, rgba(255, 224, 130, 0.24), rgba(255, 179, 0, 0.15));
        border: 1px solid rgba(255, 224, 130, 0.45);
        color: var(--firefly-gold);
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        padding: 3px 9px;
        border-radius: 999px;
      }

      .day-date {
        margin: 0;
        font-family: var(--font-serif);
        font-size: 1.22rem;
        font-weight: 700;
        color: var(--firefly-core);
        letter-spacing: 0.01em;
      }

      .offline-pill {
        font-size: 0.72rem;
        color: #ffe082;
        background: rgba(91, 61, 36, 0.55);
        border: 1px dashed rgba(255, 224, 130, 0.45);
        padding: 3px 9px;
        border-radius: 999px;
      }

      .moments-pair {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      .moment-slot {
        position: relative;
        border-radius: 16px;
        padding: 13px 14px;
        background: rgba(255, 248, 228, 0.055);
        border: 1px solid rgba(255, 236, 179, 0.14);
      }

      .partner-slot:not(.empty-slot) {
        background: linear-gradient(
          135deg,
          rgba(255, 243, 196, 0.09) 0%,
          rgba(35, 71, 47, 0.36) 100%
        );
        border-color: rgba(255, 224, 130, 0.24);
      }

      .slot-meta {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;
      }

      .author-chip {
        display: inline-flex;
        align-items: center;
        gap: 7px;
      }

      .avatar-emoji {
        font-size: 1.12rem;
      }

      .author-name {
        font-size: 0.85rem;
        font-weight: 600;
        color: var(--text-secondary);
      }

      .you-tag {
        font-size: 0.68rem;
        color: var(--text-muted);
        background: rgba(255, 255, 255, 0.06);
        padding: 1px 7px;
        border-radius: 999px;
      }

      .icon-edit-btn {
        background: transparent;
        border: none;
        color: var(--firefly-gold);
        opacity: 0.78;
        padding: 4px;
        border-radius: 8px;
        cursor: pointer;

        .material-symbols-rounded {
          font-size: 18px;
        }

        &:hover {
          opacity: 1;
          background: rgba(255, 224, 130, 0.12);
        }
      }

      .moment-text {
        margin: 0;
        font-size: 0.98rem;
        line-height: 1.54;
        color: var(--text-primary);
        white-space: pre-wrap;
        word-break: break-word;
      }

      .invite-write-box {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 10px;
        text-align: left;
        background: rgba(255, 224, 130, 0.07);
        border: 1px dashed rgba(255, 224, 130, 0.36);
        border-radius: 13px;
        padding: 11px 13px;
        color: #f3e5be;
        font-family: var(--font-sans);
        font-size: 0.88rem;
        cursor: pointer;
        transition: background 0.18s ease, border-color 0.18s ease;

        &:hover {
          background: rgba(255, 224, 130, 0.13);
          border-color: rgba(255, 224, 130, 0.6);
        }
      }

      .sparkle-icon {
        font-size: 1.1rem;
        flex-shrink: 0;
      }

      .silent-forest-note {
        margin: 2px 0 0;
        font-size: 0.84rem;
        font-style: italic;
        color: var(--text-muted);
      }

      .pair-divider {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        opacity: 0.55;

        &::before,
        &::after {
          content: '';
          flex: 1;
          height: 1px;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(255, 224, 130, 0.32),
            transparent
          );
        }

        .leaf-ornament {
          font-size: 0.78rem;
        }
      }

      /* Slack-Style Emoji Reactions */
      .reactions-row {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 11px;
      }

      .reaction-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 10px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(12, 26, 17, 0.65);
        color: var(--text-secondary);
        font-family: var(--font-sans);
        font-size: 0.8rem;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;

        &.active {
          background: rgba(255, 213, 79, 0.22);
          border-color: rgba(255, 224, 130, 0.68);
          color: var(--firefly-core);
          box-shadow: 0 0 10px rgba(255, 202, 40, 0.18);
        }

        &:active {
          transform: scale(0.93);
        }
      }

      .reaction-add-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 4px 9px;
        border-radius: 999px;
        border: 1px dashed rgba(255, 224, 130, 0.28);
        background: rgba(255, 255, 255, 0.04);
        color: var(--text-muted);
        font-size: 0.76rem;
        cursor: pointer;

        &:hover {
          border-color: rgba(255, 224, 130, 0.55);
          color: var(--firefly-gold);
        }
      }

      .emoji-picker-popover {
        margin-top: 9px;
        padding: 8px;
        border-radius: 16px;
        background: rgba(11, 25, 16, 0.96);
        border: 1px solid var(--glass-border-strong);
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.55);
        animation: popIn 0.16s cubic-bezier(0.22, 1, 0.36, 1);
      }

      .emoji-choice {
        width: 36px;
        height: 36px;
        border: none;
        border-radius: 10px;
        background: transparent;
        font-size: 1.2rem;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.12s ease, background 0.12s ease;

        &:hover,
        &:active {
          background: rgba(255, 224, 130, 0.18);
          transform: scale(1.18);
        }
      }

      @keyframes popIn {
        from {
          opacity: 0;
          transform: translateY(-4px) scale(0.96);
        }
        to {
          opacity: 1;
          transform: translateY(0) scale(1);
        }
      }
    `,
  ],
})
export class DayCardComponent {
  private readonly langService = inject(LanguageService);

  readonly day = input.required<TimelineDayCard>();
  readonly me = input.required<JarParticipant>();
  readonly partner = input<JarParticipant | null>(null);

  readonly writeOrEditRequested = output<string>();
  readonly reactionToggled = output<{
    entryId: string;
    localDate: string;
    emoji: string;
  }>();

  readonly forestEmojis = FOREST_REACTION_EMOJIS;
  readonly openPickerEntryId = signal<string | null>(null);

  readonly dateHeading = computed(() =>
    formatForestDateHeading(
      this.day().localDate,
      getLocalTodayDate(),
      this.langService.currentLang(),
    ),
  );

  togglePickerFor(entryId: string): void {
    this.openPickerEntryId.update((curr) => (curr === entryId ? null : entryId));
  }

  selectPickerEmoji(entry: MemoryEntryDto, emoji: string): void {
    this.openPickerEntryId.set(null);
    this.onToggleReaction(entry, emoji);
  }

  onToggleReaction(entry: MemoryEntryDto, emoji: string): void {
    this.reactionToggled.emit({
      entryId: entry.id,
      localDate: entry.localDate,
      emoji,
    });
  }
}
