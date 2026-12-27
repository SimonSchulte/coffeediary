import {MatDialogConfig} from '@angular/material/dialog';

export const FORM_DIALOG: MatDialogConfig = {
  panelClass: 'cd-dialog',
  autoFocus: 'first-tabbable',
  maxWidth: '95vw',
  width: '480px',
};

/** Ohne Fokus auf der ersten Note, sonst sähe sie wie eine Vorauswahl aus. */
export const RATING_DIALOG: MatDialogConfig = {...FORM_DIALOG, autoFocus: 'dialog'};
