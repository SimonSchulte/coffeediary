import {DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MAT_DIALOG_DATA, MatDialogModule} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {EspressosApi} from '../backend/espressos.api';
import {Espresso, EspressoPull} from '../models/espresso';
import {latestPull} from '../models/pulls';
import {DecimalInput} from '../ui/decimal-input.directive';
import {FormDialog} from '../ui/form-dialog';
import {Glass} from '../ui/glass.component';

const quantity = (value: number | null) =>
  new FormControl(value, [Validators.required, Validators.min(0.1)]);

export interface EspressoPullDialogData {
  espresso: Espresso;
  /** Eintrag, der korrigiert wird; fehlt beim Erfassen. */
  pull?: EspressoPull;
}

@Component({
  selector: 'app-new-extraction-dialog',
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
      <h2 mat-dialog-title>{{ pull ? 'Bezug korrigieren' : espresso.name }}</h2>
      <mat-dialog-content>
        <div class="cd-preview">
          <cd-glass [amount]="output()" />
          <div aria-live="polite">
            @if (ratio(); as r) {
              <strong>1:{{ r | number: '1.1-2' }}</strong>
              <span>{{ ratioLabel() }}</span>
            } @else {
              <span>Trag Zeit und Output ein, dann siehst du hier die Ratio.</span>
            }
          </div>
        </div>
        <div class="cd-field-row">
          <mat-form-field appearance="outline">
            <mat-label>Bezugszeit</mat-label>
            <input matInput cdDecimal formControlName="runtime" enterkeyhint="next" (keydown.enter)="next($event)">
            <span matTextSuffix>s</span>
            @if (last) { <mat-hint>zuletzt {{ last.runtime | number }} s</mat-hint> }
            <mat-error>{{ errorText('runtime') }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Output</mat-label>
            <input matInput cdDecimal formControlName="output" enterkeyhint="next" (keydown.enter)="next($event)">
            <span matTextSuffix>g</span>
            @if (last) { <mat-hint>zuletzt {{ last.output | number }} g</mat-hint> }
            <mat-error>{{ errorText('output') }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Mahlgrad</mat-label>
            <input matInput cdDecimal formControlName="grinder_setting" enterkeyhint="next" (keydown.enter)="next($event)">
            @if (last) { <mat-hint>zuletzt {{ last.grinder_setting | number }}</mat-hint> }
            <mat-error>{{ errorText('grinder_setting') }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Bohnen</mat-label>
            <input matInput cdDecimal formControlName="gramms" enterkeyhint="done">
            <span matTextSuffix>g</span>
            @if (last) { <mat-hint>zuletzt {{ last.gramms | number }} g</mat-hint> }
            <mat-error>{{ errorText('gramms') }}</mat-error>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions>
        <button matButton type="button" mat-dialog-close [disabled]="saving()">Abbrechen</button>
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ saving() ? 'Speichert…' : (pull ? 'Speichern' : 'Bezug speichern') }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export default class NewExtractionDialog extends FormDialog<EspressoPull> {
  private readonly api = inject(EspressosApi);
  private readonly data = inject<EspressoPullDialogData>(MAT_DIALOG_DATA);
  protected readonly espresso = this.data.espresso;
  protected readonly pull = this.data.pull;
  protected readonly last = this.pull ? null : latestPull(this.espresso.espresso_pulls);

  // Mahlgrad und Bohnen kommen aus dem Rezept; Zeit und Output misst man bei jedem Bezug neu.
  protected readonly form = new FormGroup({
    runtime: quantity(this.pull?.runtime ?? null),
    output: quantity(this.pull?.output ?? null),
    grinder_setting: new FormControl<number | null>(
      this.pull ? this.pull.grinder_setting : this.espresso.grinder_setting,
      Validators.required,
    ),
    gramms: quantity(this.pull ? this.pull.gramms : this.espresso.gramms),
  });

  private readonly values = toSignal(this.form.valueChanges, {initialValue: this.form.value});
  protected readonly output = computed(() => this.values().output || null);
  protected readonly ratio = computed(() => {
    const {output, gramms} = this.values();
    return output && gramms ? output / gramms : null;
  });
  protected readonly ratioLabel = computed(() => {
    const ratio = this.ratio()!;
    if (ratio < 1.8) return 'Kurz, Richtung Ristretto';
    return ratio <= 2.5 ? 'Klassischer Espresso' : 'Lang, Richtung Lungo';
  });

  protected async persist(): Promise<EspressoPull> {
    const {runtime, output, grinder_setting, gramms} = this.form.getRawValue();
    const values = {
      espresso_id: this.espresso.id,
      runtime: runtime!,
      output: output!,
      grinder_setting: grinder_setting!,
      gramms: gramms!,
    };
    if (this.pull) return this.api.updatePull(this.pull, values);
    const [created] = await this.api.createEspressoPull(values);
    return created;
  }
}
