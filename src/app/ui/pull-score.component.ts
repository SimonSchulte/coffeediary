import {DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, input, output} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {ownRating, pullScore, Rated} from '../models/rating';

/** Gesamtnote in der Verlaufsliste; Antippen öffnet die eigene Bewertung. */
@Component({
  selector: 'cd-pull-score',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, MatButtonModule],
  template: `
    <button matButton (click)="rate.emit()"
            [attr.aria-label]="own() ? 'Bewertung ' + (score() | number: '1.1-1') + ', eigene Noten ändern' : null">
      @if (score() !== null) {
        <strong>{{ score() | number: '1.1-1' }}</strong>
      }
      @if (!own()) {
        Bewerten
      }
    </button>
  `,
  styles: `
    button {
      --mat-button-text-label-text-size: 1rem;
      min-width: 64px;
      height: auto;
      min-height: 48px;
      padding: 4px 8px;
    }

    strong {
      display: block;
    }
  `,
})
export class PullScore {
  readonly pull = input.required<Rated>();
  readonly rate = output<void>();

  protected readonly score = computed(() => pullScore(this.pull()));
  protected readonly own = computed(() => !!ownRating(this.pull()));
}
