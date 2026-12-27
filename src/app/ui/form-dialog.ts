import {HttpErrorResponse} from '@angular/common/http';
import {Directive, ElementRef, inject, signal} from '@angular/core';
import {FormGroup} from '@angular/forms';
import {MatDialogRef} from '@angular/material/dialog';
import {SnackBarService} from '../services/snack-bar.service';

export function saveErrorMessage(error: unknown): string {
  const status = error instanceof HttpErrorResponse ? error.status : undefined;
  if (status === 0) return 'Keine Verbindung. Deine Eingaben sind noch da, versuch es gleich noch mal.';
  if (status === 401) return 'Deine Sitzung ist abgelaufen. Bitte neu anmelden.';
  if (status === 409) return 'Diese Adresse ist schon eingetragen.';
  return 'Speichern fehlgeschlagen. Bitte noch mal versuchen.';
}

/**
 * Gemeinsames Verhalten der Eingabedialoge: prüft das Formular, speichert genau einmal und schließt erst,
 * wenn der Server bestätigt hat. Das Ergebnis von `persist()` geht an den Aufrufer.
 */
@Directive()
export abstract class FormDialog<Result> {
  protected abstract readonly form: FormGroup;
  protected abstract persist(): Promise<Result>;

  protected readonly saving = signal(false);
  protected readonly dialogRef = inject<MatDialogRef<unknown, Result>>(MatDialogRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly snackBar = inject(SnackBarService);

  protected async save(): Promise<void> {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.host.querySelector<HTMLElement>('input.ng-invalid')?.focus();
      return;
    }
    this.saving.set(true);
    this.dialogRef.disableClose = true;
    try {
      this.dialogRef.close(await this.persist());
    } catch (error: unknown) {
      this.snackBar.open(saveErrorMessage(error));
      this.saving.set(false);
      this.dialogRef.disableClose = false;
    }
  }

  /** „Weiter“ auf der Handytastatur springt ins nächste Feld, erst im letzten wird gespeichert. */
  protected next(event: Event): void {
    const inputs = [...this.host.querySelectorAll<HTMLInputElement>('input:not([type=radio], [type=checkbox])')];
    const following = inputs[inputs.indexOf(event.target as HTMLInputElement) + 1];
    if (following) {
      event.preventDefault();
      following.focus();
    }
  }

  protected errorText(name: string): string {
    const errors = this.form.get(name)?.errors;
    if (errors?.['decimal']) return 'Bitte eine Zahl eingeben';
    if (errors?.['min']) return 'Muss größer als 0 sein';
    if (errors?.['email']) return 'Bitte eine gültige E-Mail-Adresse eingeben';
    return 'Bitte ausfüllen';
  }
}
