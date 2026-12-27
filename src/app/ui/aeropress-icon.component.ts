import {ChangeDetectionStrategy, Component} from '@angular/core';

/**
 * AeroPress auf der Tasse, von Icons8 (https://icons8.de/icon/r8NzKaMF9Tkm/aeropress). Kostenlos ist es nur als PNG bis
 * 100 px und mit sichtbarem Link zu Icons8 (steht im Benutzermenü). Als Maske übernimmt es die Textfarbe.
 */
@Component({
  selector: 'cd-aeropress-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  host: {'aria-hidden': 'true'},
  styles: `
    :host {
      display: block;
      width: 24px;
      height: 24px;
      flex-shrink: 0;
      background: currentColor;
      /* Das Motiv füllt nur 74 % der Bildhöhe, der Rest ist leerer Rand. */
      mask: url('/icons/aeropress.png') center / 134% no-repeat;
    }
  `,
})
export class AeropressIcon {}
