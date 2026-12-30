import { ChangeDetectionStrategy, Component } from '@angular/core';

interface FireflySpec {
  id: number;
  left: string;
  top: string;
  size: number;
  duration: string;
  delay: string;
}

@Component({
  selector: 'mj-forest-backdrop',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="forest-scene" aria-hidden="true">
      <!-- Atmosphärisches Tiefenlicht der Waldlichtung -->
      <div class="clearing-radial-glow"></div>

      <!-- SVG Baumkronen, knorrige Stämme & warme Lichterketten wie im Referenzbild -->
      <svg
        class="forest-silhouette-svg"
        viewBox="0 0 430 932"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <linearGradient id="skyDepth" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#07130c" />
            <stop offset="45%" stop-color="#0f2619" />
            <stop offset="100%" stop-color="#08140d" />
          </linearGradient>
          <radialGradient id="amberMist" cx="50%" cy="34%" r="52%">
            <stop offset="0%" stop-color="#ffd54f" stop-opacity="0.22" />
            <stop offset="55%" stop-color="#3a6b48" stop-opacity="0.14" />
            <stop offset="100%" stop-color="#08140d" stop-opacity="0" />
          </radialGradient>
          <radialGradient id="bulbGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fff8d6" stop-opacity="1" />
            <stop offset="45%" stop-color="#ffca28" stop-opacity="0.65" />
            <stop offset="100%" stop-color="#ffb300" stop-opacity="0" />
          </radialGradient>
        </defs>

        <rect width="430" height="932" fill="url(#skyDepth)" />
        <rect width="430" height="932" fill="url(#amberMist)" />

        <!-- Entfernte Nebelbäume -->
        <g fill="#0d2116" opacity="0.65">
          <path d="M70,0 L92,0 L102,420 L58,420 Z" />
          <path d="M335,0 L358,0 L370,430 L322,430 Z" />
          <ellipse cx="95" cy="70" rx="95" ry="65" />
          <ellipse cx="340" cy="75" rx="100" ry="68" />
        </g>

        <!-- Linker knorriger Zauberbaum -->
        <path
          d="M-15,0 L55,0 C42,110 36,230 44,350 C50,430 78,480 96,520 C62,515 32,495 -15,525 Z"
          fill="#132519"
        />
        <path
          d="M-10,0 L36,0 C28,125 24,235 32,355 C36,410 54,455 72,495 L-10,505 Z"
          fill="#1f2f1e"
          opacity="0.55"
        />

        <!-- Rechter knorriger Zauberbaum -->
        <path
          d="M445,0 L375,0 C388,115 394,235 386,355 C380,430 352,480 334,520 C368,515 398,495 445,525 Z"
          fill="#132519"
        />

        <!-- Blätterdach oben -->
        <path
          d="M-20,-10 Q90,95 215,42 Q340,95 450,-10 Z"
          fill="#0b1b11"
          opacity="0.88"
        />

        <!-- Geschwungene Lichterketten zwischen den Ästen -->
        <path
          d="M12,68 Q115,138 215,86"
          fill="none"
          stroke="#4f3b22"
          stroke-width="1.6"
          opacity="0.8"
        />
        <path
          d="M215,86 Q315,138 418,64"
          fill="none"
          stroke="#4f3b22"
          stroke-width="1.6"
          opacity="0.8"
        />

        <!-- Warme Lichterketten-Lämpchen -->
        <g class="fairy-bulbs">
          <circle cx="48" cy="88" r="11" fill="url(#bulbGlow)" />
          <circle cx="48" cy="88" r="3" fill="#fff9db" />

          <circle cx="96" cy="108" r="12" fill="url(#bulbGlow)" />
          <circle cx="96" cy="108" r="3.2" fill="#fff9db" />

          <circle cx="152" cy="111" r="11" fill="url(#bulbGlow)" />
          <circle cx="152" cy="111" r="3" fill="#fff9db" />

          <circle cx="215" cy="87" r="10" fill="url(#bulbGlow)" />
          <circle cx="215" cy="87" r="2.8" fill="#fff9db" />

          <circle cx="276" cy="111" r="12" fill="url(#bulbGlow)" />
          <circle cx="276" cy="111" r="3.2" fill="#fff9db" />

          <circle cx="334" cy="107" r="11" fill="url(#bulbGlow)" />
          <circle cx="334" cy="107" r="3" fill="#fff9db" />

          <circle cx="384" cy="84" r="11" fill="url(#bulbGlow)" />
          <circle cx="384" cy="84" r="3" fill="#fff9db" />
        </g>
      </svg>

      <!-- Schwebende Glühwürmchen -->
      <div class="fireflies-layer">
        @for (f of fireflies; track f.id) {
          <span
            class="firefly-dot"
            [style.left]="f.left"
            [style.top]="f.top"
            [style.width.px]="f.size"
            [style.height.px]="f.size"
            [style.animationDuration]="f.duration"
            [style.animationDelay]="f.delay"
          ></span>
        }
      </div>
    </div>
  `,
  styles: [
    `
      .forest-scene {
        position: fixed;
        inset: 0;
        z-index: 0;
        pointer-events: none;
        overflow: hidden;
        background: #07120b;
      }

      .forest-silhouette-svg {
        width: 100%;
        height: 100%;
        display: block;
      }

      .clearing-radial-glow {
        position: absolute;
        left: 50%;
        top: 28%;
        width: 420px;
        height: 420px;
        transform: translate(-50%, -50%);
        background: radial-gradient(
          circle,
          rgba(255, 213, 79, 0.16) 0%,
          rgba(72, 134, 86, 0.09) 48%,
          transparent 74%
        );
        filter: blur(18px);
      }

      .fairy-bulbs {
        animation: gentlePulse 4.5s ease-in-out infinite alternate;
      }

      .fireflies-layer {
        position: absolute;
        inset: 0;
      }

      .firefly-dot {
        position: absolute;
        border-radius: 50%;
        background: #fff6c7;
        box-shadow:
          0 0 8px 2px rgba(255, 224, 130, 0.85),
          0 0 18px 4px rgba(255, 179, 0, 0.45);
        opacity: 0.2;
        animation-name: fireflyDrift;
        animation-timing-function: ease-in-out;
        animation-iteration-count: infinite;
      }

      @keyframes gentlePulse {
        0% {
          opacity: 0.78;
        }
        100% {
          opacity: 1;
        }
      }

      @keyframes fireflyDrift {
        0% {
          transform: translate3d(0, 0, 0) scale(0.8);
          opacity: 0.15;
        }
        35% {
          opacity: 0.92;
        }
        65% {
          transform: translate3d(14px, -26px, 0) scale(1.15);
          opacity: 0.75;
        }
        100% {
          transform: translate3d(-8px, -46px, 0) scale(0.75);
          opacity: 0.1;
        }
      }
    `,
  ],
})
export class ForestBackdropComponent {
  readonly fireflies: FireflySpec[] = [
    { id: 1, left: '12%', top: '24%', size: 4, duration: '7.5s', delay: '0s' },
    { id: 2, left: '84%', top: '22%', size: 5, duration: '8.8s', delay: '1.2s' },
    { id: 3, left: '22%', top: '42%', size: 3.5, duration: '6.9s', delay: '2.4s' },
    { id: 4, left: '76%', top: '39%', size: 4.5, duration: '9.2s', delay: '0.7s' },
    { id: 5, left: '16%', top: '66%', size: 4, duration: '8.1s', delay: '3.1s' },
    { id: 6, left: '88%', top: '61%', size: 3.5, duration: '7.3s', delay: '1.9s' },
    { id: 7, left: '34%', top: '18%', size: 3, duration: '6.4s', delay: '2.8s' },
    { id: 8, left: '65%', top: '17%', size: 4, duration: '8.4s', delay: '0.4s' },
    { id: 9, left: '47%', top: '32%', size: 3.5, duration: '7.8s', delay: '3.7s' },
    { id: 10, left: '28%', top: '79%', size: 4, duration: '9.5s', delay: '1.5s' },
    { id: 11, left: '72%', top: '82%', size: 4.5, duration: '8.6s', delay: '2.2s' },
    { id: 12, left: '8%', top: '51%', size: 3, duration: '7.1s', delay: '4.1s' },
  ];
}
