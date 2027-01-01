import {
  ChangeDetectionStrategy,
  Component,
  Inject,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  MAT_BOTTOM_SHEET_DATA,
  MatBottomSheetRef,
} from '@angular/material/bottom-sheet';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { MAX_ENTRY_LENGTH, TimelineDayCard } from '@memoryjar/shared-types';
import { ForestStoreService } from '../core/forest-store.service';
import { LanguageService } from '../core/language.service';
import {
  BackfillDayOption,
  getBackfillDayOptions,
  getLocalTodayDate,
} from '../core/date-utils';

export interface MomentComposerData {
  jarId: string;
  jarTitle: string;
  partnerName: string | null;
  initialDate?: string;
  existingDays: TimelineDayCard[];
}

@Component({
  selector: 'mj-moment-composer-sheet',
  standalone: true,
  imports: [FormsModule, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="composer-sheet">
      <div class="sheet-handle" aria-hidden="true"></div>

      <header class="composer-header">
        <div>
          <span class="eyebrow">{{ 'composer.eyebrow' | transloco: { title: data.jarTitle } }}</span>
          <h2>{{ 'composer.title' | transloco }}</h2>
        </div>
        <button type="button" class="close-btn" (click)="close()" [attr.aria-label]="'common.close' | transloco">
          <span class="material-symbols-rounded">close</span>
        </button>
      </header>

      <!-- 3-Tage-Rückwirkungs-Wähler (Heute + bis zu 3 Tage zurück) -->
      <div class="backfill-pills" role="tablist" [attr.aria-label]="'composer.select_day' | transloco">
        @for (opt of dayOptions(); track opt.localDate) {
          <button
            type="button"
            class="day-pill"
            [class.selected]="selectedDate() === opt.localDate"
            (click)="selectDate(opt.localDate)"
          >
            <span class="pill-top">
              {{ opt.title }}
              @if (hasExistingEntryFor(opt.localDate)) {
                <span class="filled-dot" [title]="'composer.already_filled' | transloco">●</span>
              }
            </span>
            <span class="pill-sub">{{ opt.shortDate }}</span>
          </button>
        }
      </div>

      <!-- Pergament-Schreibfläche -->
      <div class="parchment-box">
        <textarea
          class="parchment-textarea"
          rows="4"
          [maxLength]="maxLength"
          [placeholder]="placeholderPrompt()"
          [ngModel]="draftText()"
          (ngModelChange)="draftText.set($event)"
          autofocus
        ></textarea>

        <div class="parchment-footer">
          <span class="privacy-hint">
            @if (data.partnerName) {
              {{ 'composer.encrypted_for_two' | transloco: { partner: data.partnerName } }}
            } @else {
              {{ 'composer.encrypted_for_me' | transloco }}
            }
          </span>
          <span class="char-counter" [class.near-limit]="draftText().length > maxLength - 40">
            {{ draftText().trim().length }} / {{ maxLength }}
          </span>
        </div>
      </div>

      <div class="composer-actions">
        <button
          type="button"
          class="golden-glow-btn submit-btn"
          [disabled]="!draftText().trim() || isSaving()"
          (click)="submitMoment()"
        >
          <span class="material-symbols-rounded">auto_awesome</span>
          <span>{{ isSaving() ? ('composer.saving' | transloco) : ('composer.submit' | transloco) }}</span>
        </button>
      </div>
    </div>
  `,
  styles: [
    `
      .composer-sheet {
        display: flex;
        flex-direction: column;
        gap: 14px;
      }

      .sheet-handle {
        width: 42px;
        height: 4px;
        border-radius: 999px;
        background: rgba(255, 224, 130, 0.32);
        margin: 0 auto 2px;
      }

      .composer-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 12px;

        .eyebrow {
          font-size: 0.76rem;
          font-weight: 600;
          color: var(--firefly-gold);
          letter-spacing: 0.04em;
        }

        h2 {
          margin: 3px 0 0;
          font-family: var(--font-serif);
          font-size: 1.45rem;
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

      .backfill-pills {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 7px;
      }

      .day-pill {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        padding: 8px 4px;
        border-radius: 14px;
        border: 1px solid rgba(255, 224, 130, 0.18);
        background: rgba(255, 255, 255, 0.04);
        color: var(--text-secondary);
        font-family: var(--font-sans);
        cursor: pointer;
        transition: all 0.16s ease;

        .pill-top {
          font-size: 0.75rem;
          font-weight: 700;
          display: inline-flex;
          align-items: center;
          gap: 3px;
        }

        .filled-dot {
          color: var(--firefly-amber);
          font-size: 0.62rem;
        }

        .pill-sub {
          font-size: 0.67rem;
          color: var(--text-muted);
        }

        &.selected {
          background: rgba(255, 213, 79, 0.18);
          border-color: var(--firefly-gold);
          color: var(--firefly-core);
          box-shadow: 0 0 14px rgba(255, 202, 40, 0.18);

          .pill-sub {
            color: var(--firefly-gold);
          }
        }
      }

      .parchment-box {
        border-radius: 20px;
        padding: 14px;
        background: linear-gradient(160deg, #fbf0d4 0%, #efdba9 100%);
        border: 1.5px solid #d4a459;
        box-shadow:
          inset 0 2px 8px rgba(122, 82, 32, 0.15),
          0 10px 26px rgba(0, 0, 0, 0.38);
      }

      .parchment-textarea {
        width: 100%;
        border: none;
        outline: none;
        resize: none;
        background: transparent;
        color: var(--parchment-ink);
        font-family: var(--font-sans);
        font-size: 1rem;
        line-height: 1.55;

        &::placeholder {
          color: rgba(74, 52, 29, 0.56);
          font-style: italic;
        }
      }

      .parchment-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid rgba(139, 98, 61, 0.22);
        font-size: 0.74rem;
        color: #6b4c2b;
      }

      .char-counter.near-limit {
        color: #b45309;
        font-weight: 700;
      }

      .submit-btn {
        width: 100%;
        padding: 14px 22px;
        font-size: 1rem;
      }
    `,
  ],
})
export class MomentComposerSheetComponent {
  private readonly sheetRef = inject(MatBottomSheetRef<MomentComposerSheetComponent>);
  private readonly store = inject(ForestStoreService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly langService = inject(LanguageService);

  readonly maxLength = MAX_ENTRY_LENGTH;
  readonly dayOptions = computed(() =>
    getBackfillDayOptions(getLocalTodayDate(), this.langService.currentLang()),
  );
  readonly selectedDate = signal<string>('');
  readonly draftText = signal<string>('');
  readonly isSaving = signal<boolean>(false);
  private readonly promptIndex = Math.floor(Math.random() * 4);

  readonly placeholderPrompt = computed(() => {
    // triggers on lang change as well
    const lang = this.langService.currentLang();
    const prompts = this.transloco.translate<string[]>('composer.prompts');
    if (Array.isArray(prompts) && prompts.length > 0) {
      return prompts[this.promptIndex % prompts.length];
    }
    return '';
  });

  private readonly existingEntriesByDate = computed(() => {
    const map = new Map<string, string>();
    for (const d of this.data.existingDays) {
      if (d.myEntry?.content) {
        map.set(d.localDate, d.myEntry.content);
      }
    }
    return map;
  });

  constructor(@Inject(MAT_BOTTOM_SHEET_DATA) public readonly data: MomentComposerData) {
    const today = getLocalTodayDate();
    const options = this.dayOptions();
    const startDay =
      data.initialDate && options.some((o) => o.localDate === data.initialDate)
        ? data.initialDate
        : today;
    this.selectDate(startDay);
  }

  hasExistingEntryFor(localDate: string): boolean {
    return this.existingEntriesByDate().has(localDate);
  }

  selectDate(localDate: string): void {
    this.selectedDate.set(localDate);
    this.draftText.set(this.existingEntriesByDate().get(localDate) || '');
  }

  close(): void {
    this.sheetRef.dismiss();
  }

  async submitMoment(): Promise<void> {
    const content = this.draftText().trim();
    if (!content || this.isSaving()) return;

    this.isSaving.set(true);
    try {
      const result = await this.store.saveDailyMoment(
        this.data.jarId,
        this.selectedDate(),
        content,
      );
      this.sheetRef.dismiss(true);
      this.snackBar.open(
        result.syncedImmediately
          ? this.langService.translate('composer.saved_online')
          : this.langService.translate('composer.saved_offline'),
        undefined,
        { duration: 3400 },
      );
    } catch (err: unknown) {
      const msg =
        (err as { error?: { message?: string } })?.error?.message ||
        this.langService.translate('composer.error_saving');
      this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 4000 });
    } finally {
      this.isSaving.set(false);
    }
  }
}
