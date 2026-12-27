import {DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {FormControl, FormRecord, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MAT_DIALOG_DATA, MatDialogModule} from '@angular/material/dialog';
import {ownRating, personScore, Rated, RATING_CRITERIA, Scores} from '../models/rating';
import {FormDialog} from './form-dialog';

export interface RatingDialogData<Pull extends Rated = Rated> {
  name: string;
  pull: Pull;
  save: (scores: Scores) => Promise<Pull>;
}

/** Eigene Verkostungsnoten für einen Bezug oder Aufguss; das Ergebnis ist der gespeicherte Bezug. */
@Component({
  selector: 'app-rating-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, ReactiveFormsModule, MatButtonModule, MatDialogModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ data.name }}</h2>
      <div class="total" aria-live="polite">
        @if (total() !== null) {
          <strong>{{ total() | number: '1.1-1' }}</strong>
          <span>von 5, deine Note</span>
        } @else {
          <span>0 ist ungenießbar, 5 herausragend.</span>
        }
      </div>
      <mat-dialog-content>
        @for (c of criteria; track c.key) {
          <fieldset [class.missing]="form.controls[c.key].touched && form.controls[c.key].invalid">
            <legend>
              {{ c.label }}
              <small>{{ c.hint }}</small>
            </legend>
            @for (n of scale; track n) {
              <label>
                <input type="radio" [formControlName]="c.key" [value]="n">
                {{ n }}
              </label>
            }
          </fieldset>
        }
      </mat-dialog-content>
      <mat-dialog-actions>
        <button matButton type="button" mat-dialog-close [disabled]="saving()">Abbrechen</button>
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ saving() ? 'Speichert…' : open() ? 'Noch ' + open() + ' offen' : 'Bewertung speichern' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .total {
      display: flex;
      align-items: baseline;
      gap: 8px;
      min-height: 44px;
      padding: 0 20px 8px;
      color: var(--mat-sys-on-surface-variant);
    }

    strong {
      font: 400 2.25rem/1 var(--cd-display);
      color: var(--mat-sys-on-surface);
    }

    fieldset {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 6px;
      margin: 0 0 16px;
      padding: 0;
      border: 0;
    }

    legend {
      padding: 0 0 6px;
      font-weight: 600;
      color: var(--mat-sys-on-surface);
    }

    small {
      display: block;
      font-size: 0.875rem;
      font-weight: 400;
      color: var(--mat-sys-on-surface-variant);
    }

    .missing small {
      color: var(--mat-sys-error);
    }

    .missing label {
      border-color: var(--mat-sys-error);
    }

    label {
      position: relative;
      display: grid;
      place-items: center;
      min-height: 46px;
      border: 1px solid var(--mat-sys-outline);
      border-radius: 14px;
      font-weight: 600;
      color: var(--mat-sys-on-surface);
      cursor: pointer;

      &:has(:checked) {
        border-color: var(--cd-crema);
        background: var(--cd-crema);
        color: var(--cd-on-crema);
      }

      &:has(:focus-visible) {
        outline: 3px solid var(--cd-accent-text);
        outline-offset: 2px;
      }
    }

    input {
      position: absolute;
      opacity: 0;
      pointer-events: none;
    }
  `,
})
export default class RatingDialog extends FormDialog<Rated> {
  protected readonly data = inject<RatingDialogData>(MAT_DIALOG_DATA);
  protected readonly criteria = RATING_CRITERIA;
  protected readonly scale = [0, 1, 2, 3, 4, 5];

  private readonly own = ownRating(this.data.pull);

  protected readonly form = new FormRecord<FormControl<number | null>>(
    Object.fromEntries(
      RATING_CRITERIA.map(({key}) => [
        key,
        new FormControl(this.own?.[key] ?? null, Validators.required),
      ]),
    ),
  );

  private readonly values = toSignal(this.form.valueChanges, {initialValue: this.form.value});
  protected readonly total = computed(() => (this.open() ? null : personScore(this.values() as Scores)));
  protected readonly open = computed(
    () => RATING_CRITERIA.filter(({key}) => (this.values()[key] ?? null) === null).length,
  );

  protected persist(): Promise<Rated> {
    return this.data.save(this.form.getRawValue() as Scores);
  }
}
