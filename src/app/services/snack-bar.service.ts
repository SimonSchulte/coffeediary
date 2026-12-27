import {inject, Injectable} from '@angular/core';
import {MatSnackBar} from '@angular/material/snack-bar';

@Injectable({providedIn: 'root'})
export class SnackBarService {
  private readonly snackBar = inject(MatSnackBar);

  open(message: string): void {
    this.snackBar.open(message, undefined, {duration: 3000, panelClass: 'cd-snack'});
  }

  /** Meldung mit „Rückgängig“; bleibt länger stehen, damit man sie einhändig erreicht. */
  openWithUndo(message: string, undo: () => void): void {
    this.snackBar
      .open(message, 'Rückgängig', {duration: 7000, panelClass: 'cd-snack'})
      .onAction()
      .subscribe(undo);
  }
}
