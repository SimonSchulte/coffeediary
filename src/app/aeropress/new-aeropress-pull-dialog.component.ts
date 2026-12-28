import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MAT_DIALOG_DATA, MatDialogModule} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {AeropressesApi} from '../backend/aeropresses.api';
import {Aeropress, AEROPRESS_WATER_ML, AeropressPull} from '../models/aeropress';
import {latestPull} from '../models/pulls';
import {DecimalInput} from '../ui/decimal-input.directive';
import {FormDialog} from '../ui/form-dialog';
import {Glass} from '../ui/glass.component';

export interface AeropressPullDialogData {
  aeropress: Aeropress;
  /** Eintrag, der korrigiert wird; fehlt beim Erfassen. */
  pull?: AeropressPull;
}

@Component({
  selector: 'app-new-aeropress-pull-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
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
      <h2 mat-dialog-title>{{ pull ? 'Bezug korrigieren' : aeropress.name }}</h2>
      <mat-dialog-content>
        <div class="cd-preview">
          <cd-glass filter [amount]="water" />
          <div>
            <strong>{{ water }} ml</strong>
            <span>Wasser, immer gleich</span>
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
            <mat-label>Mahlgrad</mat-label>
            <input matInput cdDecimal formControlName="grinder_setting" enterkeyhint="next" (keydown.enter)="next($event)">
            <mat-error>{{ errorText('grinder_setting') }}</mat-error>
          </mat-form-field>
        </div>
        <mat-form-field appearance="outline">
          <mat-label>Blooming</mat-label>
          <input matInput cdDecimal formControlName="bloom_min" enterkeyhint="done">
          <span matTextSuffix>min</span>
          <mat-error>{{ errorText('bloom_min') }}</mat-error>
        </mat-form-field>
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
export default class NewAeropressPullDialog extends FormDialog<AeropressPull> {
  private readonly api = inject(AeropressesApi);
  private readonly data = inject<AeropressPullDialogData>(MAT_DIALOG_DATA);
  protected readonly aeropress = this.data.aeropress;
  protected readonly pull = this.data.pull;
  protected readonly water = AEROPRESS_WATER_ML;
  private readonly last = this.pull ?? latestPull(this.aeropress.aeropress_pulls);

  // Alles Vorgaben, keine Messwerte: Der letzte Bezug ist der beste Startwert.
  protected readonly form = new FormGroup({
    beans_g: new FormControl(this.last?.beans_g ?? null, [
      Validators.required,
      Validators.min(0.1),
    ]),
    grinder_setting: new FormControl(this.last?.grinder_setting ?? null, Validators.required),
    bloom_min: new FormControl(this.last?.bloom_min ?? null, Validators.required),
  });

  protected async persist(): Promise<AeropressPull> {
    const {beans_g, grinder_setting, bloom_min} = this.form.getRawValue();
    const values = {
      aeropress_id: this.aeropress.id,
      beans_g: beans_g!,
      grinder_setting: grinder_setting!,
      bloom_min: bloom_min!,
    };
    if (this.pull) return this.api.updatePull(this.pull, values);
    const [created] = await this.api.createAeropressPull(values);
    return created;
  }
}
