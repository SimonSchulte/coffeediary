import {DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MAT_DIALOG_DATA, MatDialogModule} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {HandbrewsApi} from '../backend/handbrews.api';
import {Handbrew, HandbrewPull} from '../models/handbrew';
import {latestPull} from '../models/pulls';
import {DecimalInput} from '../ui/decimal-input.directive';
import {FormDialog} from '../ui/form-dialog';
import {Glass} from '../ui/glass.component';

export interface HandbrewPullDialogData {
  handbrew: Handbrew;
  /** Eintrag, der korrigiert wird; fehlt beim Erfassen. */
  pull?: HandbrewPull;
}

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
      <h2 mat-dialog-title>{{ pull ? 'Aufguss korrigieren' : handbrew.name }}</h2>
      <mat-dialog-content>
        <div class="cd-preview">
          <cd-glass filter [amount]="poured()" />
          <div aria-live="polite">
            @if (poured(); as ml) {
              <strong>{{ ml | number }} ml</strong>
              <span>@if (values().output_ml; as water) {von {{ water | number }} ml }aufgegossen</span>
            } @else {
              <span>Trag die Aufgüsse ein, dann siehst du hier die Wassermenge.</span>
            }
          </div>
        </div>
        <div class="cd-field-row">
          <mat-form-field appearance="outline">
            <mat-label>Bohnen</mat-label>
            <input matInput cdDecimal formControlName="beans_g" enterkeyhint="next" (keydown.enter)="next($event)">
            <span matTextSuffix>g</span>
            <mat-error>{{ errorText('beans_g') }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Wasser</mat-label>
            <input matInput cdDecimal formControlName="output_ml" enterkeyhint="next" (keydown.enter)="next($event)">
            <span matTextSuffix>ml</span>
            <mat-error>{{ errorText('output_ml') }}</mat-error>
          </mat-form-field>
        </div>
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
          {{ saving() ? 'Speichert…' : (pull ? 'Speichern' : 'Aufguss speichern') }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export default class NewHandbrewPullDialog extends FormDialog<HandbrewPull> {
  private readonly api = inject(HandbrewsApi);
  private readonly data = inject<HandbrewPullDialogData>(MAT_DIALOG_DATA);
  protected readonly handbrew = this.data.handbrew;
  protected readonly pull = this.data.pull;
  private readonly last = this.pull ?? latestPull(this.handbrew.handbrew_pulls);

  // Alles Vorgaben, keine Messwerte: Der letzte Aufguss ist der beste Startwert.
  protected readonly form = new FormGroup({
    beans_g: new FormControl(this.last?.beans_g ?? 18, [Validators.required, Validators.min(0.1)]),
    output_ml: new FormControl(this.last?.output_ml ?? 300, [
      Validators.required,
      Validators.min(0.1),
    ]),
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

  protected readonly values = toSignal(this.form.valueChanges, {initialValue: this.form.value});
  protected readonly poured = computed(
    () => (this.values().infusions ?? 0) * (this.values().infusion_ml ?? 0) || null,
  );

  protected async persist(): Promise<HandbrewPull> {
    const {beans_g, output_ml, grinder_setting, infusions, infusion_ml} = this.form.getRawValue();
    const values = {
      handbrew_id: this.handbrew.id,
      grinder_setting: grinder_setting!,
      beans_g: beans_g!,
      infusions: infusions!,
      infusion_ml: infusion_ml!,
      output_ml: output_ml!,
    };
    if (this.pull) return this.api.updatePull(this.pull, values);
    const [created] = await this.api.createHandbrewPull(values);
    return created;
  }
}
