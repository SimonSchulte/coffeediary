import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MAT_DIALOG_DATA, MatDialogModule} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {EspressosApi} from '../backend/espressos.api';
import {Espresso} from '../models/espresso';
import {DecimalInput} from '../ui/decimal-input.directive';
import {FormDialog} from '../ui/form-dialog';

const quantity = (value: number | null) =>
  new FormControl(value, [Validators.required, Validators.min(0.1)]);

/** Legt einen Espresso an oder bearbeitet ihn, wenn einer als Dialogdaten übergeben wird. */
@Component({
  selector: 'app-espresso-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    DecimalInput,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ espresso ? 'Espresso bearbeiten' : 'Neuer Espresso' }}</h2>
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" autocomplete="off" enterkeyhint="next" (keydown.enter)="next($event)">
          <mat-error>{{ errorText('name') }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Rösterei</mat-label>
          <input matInput formControlName="vendor" autocomplete="off" enterkeyhint="next" (keydown.enter)="next($event)">
          <mat-error>{{ errorText('vendor') }}</mat-error>
        </mat-form-field>
        <div class="cd-field-row">
          <mat-form-field appearance="outline">
            <mat-label>Mahlgrad</mat-label>
            <input matInput cdDecimal formControlName="grinder_setting" enterkeyhint="next" (keydown.enter)="next($event)">
            <mat-error>{{ errorText('grinder_setting') }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Bohnen</mat-label>
            <input matInput cdDecimal formControlName="gramms" enterkeyhint="next" (keydown.enter)="next($event)">
            <span matTextSuffix>g</span>
            <mat-error>{{ errorText('gramms') }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Ratio</mat-label>
            <input matInput cdDecimal formControlName="ratio" enterkeyhint="next" (keydown.enter)="next($event)">
            <span matTextPrefix>1:</span>
            <mat-error>{{ errorText('ratio') }}</mat-error>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Bezugszeit</mat-label>
            <input matInput cdDecimal formControlName="runtime" enterkeyhint="done">
            <span matTextSuffix>s</span>
            <mat-error>{{ errorText('runtime') }}</mat-error>
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions>
        <button matButton type="button" mat-dialog-close [disabled]="saving()">Abbrechen</button>
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ saving() ? 'Speichert…' : 'Speichern' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export default class EspressoDialog extends FormDialog<Espresso> {
  private readonly api = inject(EspressosApi);
  protected readonly espresso = inject<Espresso | null>(MAT_DIALOG_DATA);

  protected readonly form = new FormGroup({
    name: new FormControl(this.espresso?.name ?? '', [Validators.required, Validators.pattern(/\S/)]),
    vendor: new FormControl(this.espresso?.vendor ?? '', [
      Validators.required,
      Validators.pattern(/\S/),
    ]),
    grinder_setting: new FormControl(this.espresso?.grinder_setting ?? null, Validators.required),
    gramms: quantity(this.espresso?.gramms ?? 18),
    ratio: quantity(this.espresso?.ratio ?? 2),
    runtime: quantity(this.espresso?.runtime ?? 25),
  });

  protected async persist(): Promise<Espresso> {
    const {name, vendor, grinder_setting, gramms, ratio, runtime} = this.form.getRawValue();
    const values = {
      name: name!.trim(),
      vendor: vendor!.trim(),
      grinder_setting: grinder_setting!,
      gramms: gramms!,
      ratio: ratio!,
      runtime: runtime!,
    };
    const [saved] = this.espresso
      ? await this.api.update(this.espresso.id, values)
      : await this.api.create(values);
    return saved;
  }
}
