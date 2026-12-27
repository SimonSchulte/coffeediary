import {booleanAttribute, ChangeDetectionStrategy, Component, computed, input} from '@angular/core';

/** Kleinste Füllung, bei der die Crema noch ganz im Glas liegt (Anteil der Glashöhe). */
const MIN_FILL = 0.14;
const MAX_FILL = 0.94;

/**
 * Zeichnet die Menge als gefülltes Glas: Espresso mit Crema (volles Glas = 64 g) oder Filterkaffee in der
 * Kanne (voll = 600 ml).
 */
@Component({
  selector: 'cd-glass',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 68 84" aria-hidden="true">
      <defs>
        <clipPath [attr.id]="clipId">
          <path [attr.d]="filter() ? carafeInner : tumblerInner" />
        </clipPath>
      </defs>
      <path class="body" [attr.d]="filter() ? carafe : tumbler" />
      <g [attr.clip-path]="'url(#' + clipId + ')'">
        <g class="liquid" [style.transform]="'translateY(' + level() + 'px)'">
          <rect class="coffee" [class.filter]="filter()" width="68" height="90" />
          @if (!filter()) {
            <rect class="crema" width="68" height="8" />
            <path class="crema-edge" d="M0 8q8 4 17 0t17 0 17 0 17 0v-2H0z" />
            <rect class="crema-top" width="68" height="2.5" />
          }
        </g>
      </g>
      <path class="shine" [attr.d]="filter() ? 'M17 44q-4 10-1 24' : 'M17 16l3.5 50'" />
    </svg>
  `,
  styles: `
    :host {
      display: block;
      width: 68px;
      flex-shrink: 0;
    }

    svg {
      display: block;
      width: 100%;
    }

    .body {
      fill: color-mix(in srgb, var(--mat-sys-on-surface) 7%, transparent);
      stroke: color-mix(in srgb, var(--mat-sys-on-surface) 38%, transparent);
      stroke-width: 2;
      stroke-linejoin: round;
    }

    .liquid {
      transition: transform 700ms cubic-bezier(0.22, 1, 0.36, 1);
      animation: pour 900ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .coffee {
      fill: var(--cd-coffee);
    }

    .coffee.filter {
      fill: var(--cd-filter);
    }

    .crema,
    .crema-edge {
      fill: var(--cd-crema);
    }

    .crema-top {
      fill: var(--cd-crema-light);
    }

    .shine {
      fill: none;
      stroke: #fff;
      stroke-opacity: 0.4;
      stroke-width: 3;
      stroke-linecap: round;
    }

    @keyframes pour {
      from {
        transform: translateY(84px);
      }
    }
  `,
})
export class Glass {
  private static nextId = 0;

  /** Menge in g (Espresso) bzw. ml (Filter). `null` = leeres Glas. */
  readonly amount = input.required<number | null>();
  readonly filter = input(false, {transform: booleanAttribute});

  protected readonly clipId = `cd-glass-${Glass.nextId++}`;
  protected readonly tumbler = 'M8 3H60L54 75Q53.500 81 47 81H21Q14.500 81 14 75Z';
  protected readonly tumblerInner = 'M11 5H57L51.500 73Q51 78 46 78H22Q17 78 16.500 73Z';
  protected readonly carafe = 'M22 3H46L44 24Q62 38 62 60 62 81 48 81H20Q6 81 6 60 6 38 24 24Z';
  protected readonly carafeInner = 'M25 5H43L41 26Q59 39 59 60 59 78 47 78H21Q9 78 9 60 9 39 27 26Z';

  protected readonly level = computed(() => {
    const amount = this.amount();
    if (!amount || amount <= 0) return 84;
    const share = amount / (this.filter() ? 600 : 64);
    const fill = Math.min(MAX_FILL, Math.max(MIN_FILL, share));
    return 78 - fill * (this.filter() ? 56 : 73);
  });
}
