import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { APP_VERSION } from '@memoryjar/shared-types';
import { ForestBackdropComponent } from './components/forest-backdrop.component';

@Component({
  selector: 'mj-root',
  standalone: true,
  imports: [RouterOutlet, ForestBackdropComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mj-forest-backdrop />
    <router-outlet />
    <span
      class="app-version-badge"
      [attr.aria-label]="'Version ' + version"
      [title]="'MemoryJar v' + version"
    >
      v{{ version }}
    </span>
  `,
  styles: [
    `
      .app-version-badge {
        position: fixed;
        right: calc(10px + env(safe-area-inset-right));
        bottom: calc(6px + env(safe-area-inset-bottom));
        font-family: var(--font-sans);
        font-size: 0.68rem;
        font-weight: 500;
        letter-spacing: 0.05em;
        color: var(--text-muted);
        opacity: 0.45;
        user-select: none;
        pointer-events: none;
        z-index: 1000;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
        transition: opacity 0.2s ease;
      }

      @media (hover: hover) and (pointer: fine) {
        .app-version-badge {
          pointer-events: auto;
          cursor: default;

          &:hover {
            opacity: 0.85;
          }
        }
      }
    `,
  ],
})
export class AppComponent {
  readonly version = APP_VERSION;
}

