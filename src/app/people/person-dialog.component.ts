import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {FormControl, FormGroup, ReactiveFormsModule, Validators} from '@angular/forms';
import {MatButtonModule} from '@angular/material/button';
import {MatCheckboxModule} from '@angular/material/checkbox';
import {MAT_DIALOG_DATA, MatDialogModule} from '@angular/material/dialog';
import {MatFormFieldModule} from '@angular/material/form-field';
import {MatInputModule} from '@angular/material/input';
import {PeopleApi} from '../backend/people.api';
import {Person} from '../models/person';
import {AuthService} from '../services/auth.service';
import {FormDialog} from '../ui/form-dialog';

/** Lädt eine Person ein oder bearbeitet sie, wenn eine als Dialogdaten übergeben wird. */
@Component({
  selector: 'app-person-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ person ? 'Person bearbeiten' : 'Person einladen' }}</h2>
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>Name</mat-label>
          <input
            matInput
            formControlName="name"
            maxlength="80"
            autocomplete="off"
            enterkeyhint="next"
            (keydown.enter)="next($event)"
          />
          <mat-hint>So erscheint die Person bei den Noten</mat-hint>
          <mat-error>{{ errorText('name') }}</mat-error>
        </mat-form-field>
        @if (person) {
          <p>{{ person.email }}</p>
        } @else {
          <mat-form-field appearance="outline">
            <mat-label>Google-Adresse</mat-label>
            <input
              matInput
              type="email"
              formControlName="email"
              autocomplete="off"
              autocapitalize="none"
              enterkeyhint="done"
            />
            <mat-hint>Damit meldet sich die Person an</mat-hint>
            <mat-error>{{ errorText('email') }}</mat-error>
          </mat-form-field>
        }
        @if (!isSelf) {
          <mat-checkbox formControlName="admin"
            >Admin: darf Personen verwalten</mat-checkbox
          >
        }
      </mat-dialog-content>
      <mat-dialog-actions>
        <button matButton type="button" mat-dialog-close [disabled]="saving()">Abbrechen</button>
        <button matButton="filled" type="submit" [disabled]="saving()">
          {{ saving() ? 'Speichert…' : person ? 'Speichern' : 'Einladen' }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    p {
      margin: 8px 0;
      overflow-wrap: anywhere;
    }

    mat-form-field + mat-form-field,
    mat-checkbox {
      margin-top: 8px;
    }
  `,
})
export default class PersonDialog extends FormDialog<Person> {
  private readonly api = inject(PeopleApi);
  protected readonly person = inject<Person | null>(MAT_DIALOG_DATA);
  protected readonly isSelf = this.person?.email === inject(AuthService).user()?.email;

  protected readonly form = new FormGroup({
    name: new FormControl(this.person?.name ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/)],
    }),
    email: new FormControl(this.person?.email ?? '', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    admin: new FormControl(this.person?.role === 'admin', {nonNullable: true}),
  });

  protected persist(): Promise<Person> {
    const {name, email, admin} = this.form.getRawValue();
    const role = admin ? 'admin' : 'member';
    if (!this.person) return this.api.invite({name: name.trim(), email: email.trim(), role});
    // Die eigene Rolle nimmt der Worker nicht an, auch nicht unverändert.
    return this.api.update(
      this.person.email,
      this.isSelf ? {name: name.trim()} : {name: name.trim(), role},
    );
  }
}
