import {DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MAT_DIALOG_DATA, MatDialogModule} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {HandbrewsApi} from '../backend/handbrews.api';
import {Handbrew, HANDBREW_RECIPES, HandbrewPull} from '../models/handbrew';
import {latestPull} from '../models/pulls';
import {DecimalInput} from '../ui/decimal-input.directive';
import {FormDialog} from '../ui/form-dialog';
import {Glass} from '../ui/glass.component';

@Component({
  selector: 'app-new-handbrew-pull-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    DecimalInput,
    Glass,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ handbrew.name }}</h2>
      <mat-dialog-content>
        <div class="cd-preview">
          <cd-glass filter [amount]="poured()" />
          <div aria-live="polite">
            @if (poured(); as ml) {
              <strong>{{ ml | number }} ml</strong>
              <span>von {{ recipe().output_ml }} ml aufgegossen</span>
            } @else {
              <span>Trag die Aufgüsse ein, dann siehst du hier die Wassermenge.</span>
            }
          </div>
        </div>
        <fieldset>
          <legend>Rezept</legend>
          @for (r of recipes; track r.key) {
            <label>
              <input type="radio" formControlName="recipe_key" [value]="r.key">
              {{ r.beans_g }} g auf {{ r.output_ml }} ml
            </label>
          }
        </fieldset>
        <mat-form-field appearance="outline">
          <mat-label>Mahlgrad</mat-label>
          <input matInput cdDecimal formControlName="grinder_setting" enterkeyhint="next" (keydown.enter)="next($event)">
          <mat-error>{{ errorText('grinder_setting') }}</mat-error>
        </mat-form-field>
        <div class="cd-field-row">
          <mat-form-field appearance="outline">
            <mat-label>Aufgüsse</mat-label>
            <input matInput cdDecimal="integer" formControlName="infusions" enterkeyhint="next" (keydown.enter)="next($event)">
            <mat-error>{{ errorText('infusions') }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Je Aufguss</mat-label>
            <input matInput cdDecimal formControlName="infusion_ml" enterkeyhint="done">
            <span matTextSuffix>ml</span>
            <mat-error>{{ errorText('infusion_ml') }}</mat-error>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions>
        <button matButton type="button" mat-dialog-close [disabled]="saving()">Abbrechen</button>
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ saving() ? 'Speichert…' : 'Aufguss speichern' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    fieldset {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin: 0 0 18px;
      padding: 0;
      border: 0;
    }

    legend {
      padding: 0 0 6px;
      font-size: 0.875rem;
    }

    label {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 52px;
      padding: 6px 8px;
      border: 1px solid var(--mat-sys-outline);
      border-radius: 14px;
      font-weight: 600;
      text-align: center;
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

    input[type='radio'] {
      position: absolute;
      opacity: 0;
      pointer-events: none;
    }
  `,
})
export default class NewHandbrewPullDialog extends FormDialog<HandbrewPull> {
  private readonly api = inject(HandbrewsApi);
  protected readonly handbrew = inject<Handbrew>(MAT_DIALOG_DATA);
  protected readonly recipes = HANDBREW_RECIPES;
  private readonly last = latestPull(this.handbrew.handbrew_pulls);

  // Alles Vorgaben, keine Messwerte: Der letzte Aufguss ist der beste Startwert.
  protected readonly form = new FormGroup({
    recipe_key: new FormControl(this.last?.recipe_key ?? HANDBREW_RECIPES[0].key, {
      nonNullable: true,
    }),
    grinder_setting: new FormControl(this.last?.grinder_setting ?? null, Validators.required),
    infusions: new FormControl(this.last?.infusions ?? null, [
      Validators.required,
      Validators.min(1),
    ]),
    infusion_ml: new FormControl(this.last?.infusion_ml ?? null, [
      Validators.required,
      Validators.min(0.1),
    ]),
  });

  private readonly values = toSignal(this.form.valueChanges, {initialValue: this.form.value});
  protected readonly recipe = computed(
    () => HANDBREW_RECIPES.find((r) => r.key === this.values().recipe_key)!,
  );
  protected readonly poured = computed(
    () => (this.values().infusions ?? 0) * (this.values().infusion_ml ?? 0) || null,
  );

  protected async persist(): Promise<HandbrewPull> {
    const {recipe_key, grinder_setting, infusions, infusion_ml} = this.form.getRawValue();
    const [pull] = await this.api.createHandbrewPull({
      handbrew_id: this.handbrew.id,
      recipe_key,
      grinder_setting: grinder_setting!,
      beans_g: this.recipe().beans_g,
      infusions: infusions!,
      infusion_ml: infusion_ml!,
      output_ml: this.recipe().output_ml,
    });
    return pull;
  }
}
