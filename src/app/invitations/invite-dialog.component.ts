import {ChangeDetectionStrategy, Component, inject, resource, signal} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatCheckboxModule} from '@angular/material/checkbox';
import {MAT_DIALOG_DATA, MatDialogModule, MatDialogRef} from '@angular/material/dialog';
import {MatIconModule} from '@angular/material/icon';
import {InvitationsApi} from '../backend/invitations.api';
import {invitationPath, InvitationTarget} from '../models/invitation';
import {ShareService} from '../services/share.service';
import {SnackBarService} from '../services/snack-bar.service';
import {ListState} from '../ui/list-state.component';

export interface InviteDialogData extends InvitationTarget {
  /** Name des Kaffees. */
  name: string;
}

/**
 * Lädt zum Verkosten eines Bezugs ein. Der Link entsteht schon beim Öffnen, weil Safari das Teilen-Menü nur direkt nach
 * dem Antippen öffnet.
 */
@Component({
  selector: 'app-invite-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatCheckboxModule, MatDialogModule, MatIconModule, ListState],
  template: `
    <h2 mat-dialog-title>Zum Verkosten einladen</h2>
    <mat-dialog-content>
      <p class="coffee">{{ data.name }}</p>
      @if (invitation.hasValue()) {
        <p>
          @if (invitation.value().grantsAccess) {
            Mit dem Link kann sich 24 Stunden lang jeder mit einem Google-Konto anmelden. Neue Leute sehen dann das ganze
            Tagebuch und können mitschreiben.
          } @else {
            Der Link öffnet diesen Bezug für alle, die schon Zugang haben. Neue Leute kann nur ein Admin einladen.
          }
        </p>
        <button matButton="filled" class="share" (click)="share()">
          <mat-icon svgIcon="share" />
          Link teilen
        </button>
        @if (invitation.value().people.length) {
          <fieldset>
            <legend>Direkt benachrichtigen</legend>
            @for (person of invitation.value().people; track person.id) {
              <mat-checkbox [checked]="selected().includes(person.id)" (change)="toggle(person.id)">
                {{ person.name }}
              </mat-checkbox>
            }
          </fieldset>
        }
      } @else {
        <cd-list-state [failed]="!!invitation.error()" (retry)="invitation.reload()" />
      }
    </mat-dialog-content>
    <mat-dialog-actions>
      <button matButton mat-dialog-close>Schließen</button>
      @if (invitation.hasValue() && invitation.value().people.length) {
        <button matButton="filled" [disabled]="sending() || !selected().length" (click)="notify()">
          {{ sending() ? 'Schickt…' : 'Benachrichtigen' }}
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    p {
      margin: 0 0 16px;
    }

    .coffee {
      font-weight: 600;
      color: var(--mat-sys-on-surface);
      overflow-wrap: anywhere;
    }

    .share {
      width: 100%;
    }

    fieldset {
      display: grid;
      margin: 20px 0 0;
      padding: 0;
      border: 0;
    }

    legend {
      padding: 0;
      font-weight: 600;
      color: var(--mat-sys-on-surface);
    }

    mat-checkbox {
      margin-left: -11px;
      overflow-wrap: anywhere;
    }
  `,
})
export default class InviteDialog {
  protected readonly data = inject<InviteDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef);
  private readonly api = inject(InvitationsApi);
  private readonly shareService = inject(ShareService);
  private readonly snackBar = inject(SnackBarService);

  protected readonly invitation = resource({loader: () => this.api.create(this.data)});
  protected readonly selected = signal<number[]>([]);
  protected readonly sending = signal(false);

  protected toggle(id: number): void {
    this.selected.update((ids) => (ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]));
  }

  protected share(): Promise<void> {
    const url = location.origin + invitationPath(this.invitation.value()!.token);
    return this.shareService.share(url, `${this.data.name} verkosten`);
  }

  protected async notify(): Promise<void> {
    this.sending.set(true);
    try {
      const reached = await this.api.notify(this.invitation.value()!.token, this.selected());
      if (reached) {
        this.snackBar.open(reached === 1 ? '1 Person benachrichtigt' : `${reached} Personen benachrichtigt`);
        this.dialogRef.close();
        return;
      }
      this.snackBar.open('Niemand erreicht. Teile stattdessen den Link.');
    } catch {
      this.snackBar.open('Hat nicht geklappt. Bitte noch mal versuchen.');
    }
    this.sending.set(false);
  }
}
