import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MAT_DIALOG_DATA, MatDialogModule} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {HandbrewsApi} from '../backend/handbrews.api';
import {Handbrew} from '../models/handbrew';
import {FormDialog} from '../ui/form-dialog';

/** Legt einen Handbrew an oder bearbeitet ihn, wenn einer als Dialogdaten übergeben wird. */
@Component({
  selector: 'app-handbrew-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ handbrew ? 'Handbrew bearbeiten' : 'Neuer Handbrew' }}</h2>
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>Name</mat-label>
          <input matInput formControlName="name" autocomplete="off" enterkeyhint="next" (keydown.enter)="next($event)">
          <mat-error>{{ errorText('name') }}</mat-error>
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Rösterei</mat-label>
          <input matInput formControlName="vendor" autocomplete="off" enterkeyhint="done">
          <mat-error>{{ errorText('vendor') }}</mat-error>
        </mat-form-field>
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
export default class HandbrewDialog extends FormDialog<Handbrew> {
  private readonly api = inject(HandbrewsApi);
  protected readonly handbrew = inject<Handbrew | null>(MAT_DIALOG_DATA);

  protected readonly form = new FormGroup({
    name: new FormControl(this.handbrew?.name ?? '', [Validators.required, Validators.pattern(/\S/)]),
    vendor: new FormControl(this.handbrew?.vendor ?? '', [
      Validators.required,
      Validators.pattern(/\S/),
    ]),
  });

  protected async persist(): Promise<Handbrew> {
    const {name, vendor} = this.form.getRawValue();
    const values = {name: name!.trim(), vendor: vendor!.trim()};
    const [saved] = this.handbrew
      ? await this.api.update(this.handbrew.id, values)
      : await this.api.create(values);
    return saved;
  }
}
