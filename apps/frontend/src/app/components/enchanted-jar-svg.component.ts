import {
  ChangeDetectionStrategy,
  Component,
   computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';

interface ScrollSpec {
  x: number;
  y: number;
  rot: number;
}

const SCROLL_POSITIONS: ScrollSpec[] = [
  { x: 102, y: 152, rot: -14 },
  { x: 132, y: 148, rot: 11 },
  { x: 116, y: 136, rot: -3 },
  { x: 95, y: 124, rot: 16 },
  { x: 138, y: 122, rot: -12 },
  { x: 117, y: 110, rot: 6 },
  { x: 101, y: 98, rot: -9 },
  { x: 133, y: 96, rot: 14 },
  { x: 117, y: 88, rot: -2 },
];

@Component({
  selector: 'mj-enchanted-jar-svg',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="jar-stage" (click)="jarTapped.emit()">
      <!-- Einfliegende Pergament-Nachricht beim Speichern eines Moments -->
      @if (showDroppingScroll()) {
        <div class="dropping-scroll-anim" aria-hidden="true">
          <svg viewBox="0 0 60 60" width="54" height="54">
            <rect
              x="12"
              y="8"
              width="36"
              height="44"
              rx="5"
              transform="rotate(-10 30 30)"
              fill="#fff3c4"
              stroke="#ffb300"
              stroke-width="2"
            />
            <line x1="19" y1="22" x2="39" y2="19" stroke="#7c5836" stroke-width="2" stroke-linecap="round" />
            <line x1="20" y1="30" x2="40" y2="27" stroke="#7c5836" stroke-width="2" stroke-linecap="round" />
            <line x1="22" y1="38" x2="34" y2="36" stroke="#7c5836" stroke-width="2" stroke-linecap="round" />
          </svg>
        </div>
      }

      <!-- Abfliegendes Glühwürmchen beim Anstupsen -->
      @if (showFlyingFirefly()) {
        <div class="flying-firefly-anim" aria-hidden="true">✨</div>
      }

      <svg
        class="jar-hero-svg"
        viewBox="0 0 260 250"
        role="img"
        [attr.aria-label]="'Erinnerungsglas ' + plaqueTitle()"
      >
        <defs>
          <radialGradient id="jarInnerAura" cx="50%" cy="54%" r="50%">
            <stop
              offset="0%"
              stop-color="#ffe082"
              [attr.stop-opacity]="bothFilledToday() ? '0.78' : anyFilledToday() ? '0.52' : '0.25'"
            />
            <stop offset="62%" stop-color="#ffb300" stop-opacity="0.18" />
            <stop offset="100%" stop-color="#ffb300" stop-opacity="0" />
          </radialGradient>

          <linearGradient id="glassBody" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#e8f8ed" stop-opacity="0.28" />
            <stop offset="45%" stop-color="#bfe3cb" stop-opacity="0.1" />
            <stop offset="100%" stop-color="#fff3c4" stop-opacity="0.24" />
          </linearGradient>

          <linearGradient id="woodStumpTop" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#6e4b2c" />
            <stop offset="50%" stop-color="#8d633b" />
            <stop offset="100%" stop-color="#634226" />
          </linearGradient>

          <linearGradient id="woodStumpBark" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#4d331d" />
            <stop offset="100%" stop-color="#24160b" />
          </linearGradient>

          <linearGradient id="plaqueWood" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#75502f" />
            <stop offset="100%" stop-color="#4a301a" />
          </linearGradient>
        </defs>

        <!-- Magischer Lichtschein hinter dem Glas -->
        <circle cx="130" cy="126" r="88" fill="url(#jarInnerAura)" />

        <!-- Bemooster Baumstumpf (Podest wie im Referenzbild) -->
        <g class="tree-stump">
          <path
            d="M36,200 C32,222 18,238 8,248 L252,248 C242,238 228,222 224,200 Z"
            fill="url(#woodStumpBark)"
          />
          <!-- Rinden-Struktur -->
          <path d="M68,206 L58,246 M104,210 L100,247 M154,210 L159,247 M194,206 L205,246" stroke="#1c1108" stroke-width="2.2" opacity="0.55" />
          <!-- Stumpf-Oberfläche mit Jahresringen -->
          <ellipse cx="130" cy="200" rx="94" ry="20" fill="url(#woodStumpTop)" stroke="#3d2715" stroke-width="2" />
          <ellipse cx="130" cy="200" rx="72" ry="14" fill="none" stroke="#5a3b20" stroke-width="1.2" opacity="0.65" />
          <ellipse cx="130" cy="200" rx="48" ry="9" fill="none" stroke="#5a3b20" stroke-width="1" opacity="0.55" />

          <!-- Moos-Polster am Rand des Baumstumpfs -->
          <path
            d="M36,198 Q50,188 68,195 Q80,190 92,199 Q65,208 38,205 Z"
            fill="#3a6b42"
          />
          <path
            d="M174,199 Q190,189 208,194 Q220,190 227,201 Q202,209 175,205 Z"
            fill="#3a6b42"
          />
          <circle cx="55" cy="195" r="2.2" fill="#ffe082" />
          <circle cx="204" cy="196" r="2" fill="#ffe082" />
        </g>

        <!-- Schatten des Glases auf dem Holz -->
        <ellipse cx="130" cy="198" rx="54" ry="10" fill="#1b1006" opacity="0.55" />

        <!-- Glas-Hinterwand -->
        <rect
          x="76"
          y="58"
          width="108"
          height="138"
          rx="24"
          fill="url(#glassBody)"
          stroke="#ffe596"
          stroke-opacity="0.55"
          stroke-width="2.2"
        />

        <!-- Gerollte Pergament-Schriftrollen IM Glas (abhängig von gesammelten Momenten) -->
        <g class="jar-scrolls">
          @for (scroll of visibleScrolls(); track $index) {
            <g [attr.transform]="'translate(' + scroll.x + ',' + scroll.y + ') rotate(' + scroll.rot + ')'">
              <rect
                x="-11"
                y="-20"
                width="22"
                height="40"
                rx="4"
                fill="#f8e6bd"
                stroke="#cfa05a"
                stroke-width="1.2"
              />
              <!-- Rotes/Goldenes Band um die Schriftrolle -->
              <rect x="-11" y="-3" width="22" height="5" rx="1.5" fill="#d9822b" />
              <line x1="-6" y1="-12" x2="6" y2="-12" stroke="#8a653b" stroke-width="1.2" stroke-linecap="round" />
              <line x1="-6" y1="9" x2="5" y2="9" stroke="#8a653b" stroke-width="1.2" stroke-linecap="round" />
            </g>
          }
        </g>

        <!-- Funkelnder Goldstaub im Inneren des Glases -->
        <g fill="#fff6cc" opacity="0.85">
          <circle cx="96" cy="96" r="2" />
          <circle cx="160" cy="108" r="2.3" />
          <circle cx="112" cy="76" r="1.7" />
          <circle cx="146" cy="78" r="2" />
          <circle cx="130" cy="52" r="2.2" />
        </g>

        <!-- Glas-Glanzlichter vorne links & rechts -->
        <path
          d="M86,74 L86,174"
          stroke="#ffffff"
          stroke-width="4"
          stroke-linecap="round"
          opacity="0.28"
        />
        <path
          d="M174,82 L174,168"
          stroke="#ffe082"
          stroke-width="2"
          stroke-linecap="round"
          opacity="0.25"
        />

        <!-- Schraubhals des Einmachglases (oben offen für neue Momente) -->
        <rect
          x="88"
          y="40"
          width="84"
          height="18"
          rx="6"
          fill="#dff2e4"
          fill-opacity="0.22"
          stroke="#ffe596"
          stroke-opacity="0.7"
          stroke-width="2"
        />
        <line x1="92" y1="46" x2="168" y2="46" stroke="#ffe596" stroke-opacity="0.45" stroke-width="1.4" />
        <line x1="92" y1="52" x2="168" y2="52" stroke="#ffe596" stroke-opacity="0.45" stroke-width="1.4" />

        <!-- Geschnitztes Holzschild mit Messingnieten auf dem Glas (wie "MemoryJar" im Referenzbild) -->
        <g transform="translate(130, 127)">
          <rect
            x="-58"
            y="-18"
            width="116"
            height="36"
            rx="8"
            fill="url(#plaqueWood)"
            stroke="#c79553"
            stroke-width="1.8"
          />
          <circle cx="-50" cy="0" r="2.3" fill="#ffd54f" />
          <circle cx="50" cy="0" r="2.3" fill="#ffd54f" />
          <text
            x="0"
            y="5"
            text-anchor="middle"
            fill="#fff3d1"
            font-family="'Cormorant Garamond', Georgia, serif"
            font-weight="700"
            font-size="14.5"
          >
            {{ truncatedPlaque() }}
          </text>
        </g>

        <!-- Schwebendes Glühwürmchen über dem Glas, wenn der Bestie angestupst hat -->
        @if (hasIncomingFirefly()) {
          <g class="incoming-firefly" transform="translate(174, 30)">
            <circle cx="0" cy="0" r="13" fill="#ffd54f" opacity="0.35" />
            <circle cx="0" cy="0" r="5" fill="#fff9db" />
            <ellipse cx="-5" cy="-4" rx="4" ry="2" transform="rotate(-25)" fill="#e0f7fa" opacity="0.75" />
            <ellipse cx="5" cy="-4" rx="4" ry="2" transform="rotate(25)" fill="#e0f7fa" opacity="0.75" />
          </g>
        }
      </svg>
    </div>
  `,
  styles: [
    `
      .jar-stage {
        position: relative;
        width: 236px;
        height: 226px;
        margin: 0 auto;
        cursor: pointer;
        user-select: none;
      }

      .jar-hero-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 12px 24px rgba(0, 0, 0, 0.5));
        transition: transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
      }

      .jar-stage:active .jar-hero-svg {
        transform: scale(0.97);
      }

      .incoming-firefly {
        animation: hoverFirefly 2.2s ease-in-out infinite alternate;
      }

      .dropping-scroll-anim {
        position: absolute;
        left: 50%;
        top: -22px;
        transform: translateX(-50%);
        z-index: 4;
        pointer-events: none;
        filter: drop-shadow(0 0 14px rgba(255, 213, 79, 0.9));
        animation: dropIntoJar 1.15s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }

      .flying-firefly-anim {
        position: absolute;
        left: 52%;
        top: 30px;
        font-size: 1.65rem;
        z-index: 5;
        pointer-events: none;
        filter: drop-shadow(0 0 12px #ffd54f);
        animation: flyAwayForest 1.4s ease-out forwards;
      }

      @keyframes hoverFirefly {
        0% {
          transform: translate(170px, 34px);
        }
        100% {
          transform: translate(178px, 22px);
        }
      }

      @keyframes dropIntoJar {
        0% {
          opacity: 0;
          transform: translate(-50%, -26px) scale(1.15) rotate(-14deg);
        }
        25% {
          opacity: 1;
        }
        80% {
          opacity: 1;
          transform: translate(-50%, 62px) scale(0.68) rotate(8deg);
        }
        100% {
          opacity: 0;
          transform: translate(-50%, 84px) scale(0.45) rotate(12deg);
        }
      }

      @keyframes flyAwayForest {
        0% {
          opacity: 0;
          transform: translate(0, 20px) scale(0.6);
        }
        20% {
          opacity: 1;
          transform: translate(-18px, -8px) scale(1.2);
        }
        100% {
          opacity: 0;
          transform: translate(65px, -95px) scale(0.7);
        }
      }
    `,
  ],
})
export class EnchantedJarSvgComponent {
  readonly plaqueTitle = input<string>('MemoryJar');
  readonly entriesCount = input<number>(0);
  readonly myTodayFilled = input<boolean>(false);
  readonly partnerTodayFilled = input<boolean>(false);
  readonly hasIncomingFirefly = input<boolean>(false);
  readonly scrollDropTrigger = input<number>(0);
  readonly fireflyFlightTrigger = input<number>(0);

  readonly jarTapped = output<void>();

  readonly showDroppingScroll = signal<boolean>(false);
  readonly showFlyingFirefly = signal<boolean>(false);

  readonly anyFilledToday = computed(
    () => this.myTodayFilled() || this.partnerTodayFilled(),
  );
  readonly bothFilledToday = computed(
    () => this.myTodayFilled() && this.partnerTodayFilled(),
  );

  readonly truncatedPlaque = computed(() => {
    const raw = this.plaqueTitle().trim() || 'MemoryJar';
    return raw.length > 14 ? `${raw.slice(0, 13)}…` : raw;
  });

  readonly visibleScrolls = computed(() => {
    const count = Math.max(0, Math.min(this.entriesCount(), SCROLL_POSITIONS.length));
    return SCROLL_POSITIONS.slice(0, count);
  });

  constructor() {
    effect(() => {
      const dropCount = this.scrollDropTrigger();
      if (dropCount > 0) {
        this.showDroppingScroll.set(true);
        setTimeout(() => this.showDroppingScroll.set(false), 1200);
      }
    });

    effect(() => {
      const flyCount = this.fireflyFlightTrigger();
      if (flyCount > 0) {
        this.showFlyingFirefly.set(true);
        setTimeout(() => this.showFlyingFirefly.set(false), 1450);
      }
    });
  }
}
