import {ChangeDetectionStrategy, Component, inject, resource} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatDialog} from '@angular/material/dialog';
import {MatIconModule} from '@angular/material/icon';
import {MatMenuModule} from '@angular/material/menu';
import {RouterLink} from '@angular/router';
import {PeopleApi} from '../backend/people.api';
import {Person} from '../models/person';
import {AuthService} from '../services/auth.service';
import {SnackBarService} from '../services/snack-bar.service';
import {FORM_DIALOG} from '../ui/dialog-options';
import {ListState} from '../ui/list-state.component';
import PersonDialog from './person-dialog.component';

@Component({
  selector: 'app-people',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, MatMenuModule, RouterLink, ListState],
  template: `
    <section class="cd-page">
      <header class="cd-page-head cd-page-head--back">
        <a matIconButton routerLink="/espressos" aria-label="Zurück">
          <mat-icon svgIcon="arrow_back" />
        </a>
        <h1>Personen</h1>
      </header>

      @if (!auth.isAdmin()) {
        <div class="cd-state">
          <mat-icon svgIcon="group" />
          <p>Diese Seite ist nur für Admins.</p>
        </div>
      } @else if (list.hasValue()) {
        <button matButton="filled" class="invite" (click)="invite()">
          <mat-icon svgIcon="person_add" />
          Person einladen
        </button>
        <ul class="cd-log">
          @for (person of list.value(); track person.email) {
            <li [class.inactive]="!person.active">
              <div>
                <p>
                  {{ person.name || person.email }}
                  @if (isSelf(person)) {
                    (du)
                  }
                </p>
                <small>{{ person.email }}</small>
              </div>
              <span>{{
                !person.active ? 'Kein Zugang' : person.role === 'admin' ? 'Admin' : ''
              }}</span>
              <button
                matIconButton
                [matMenuTriggerFor]="menu"
                [attr.aria-label]="'Weitere Aktionen für ' + (person.name || person.email)"
              >
                <mat-icon svgIcon="more_vert" />
              </button>
              <mat-menu #menu="matMenu">
                <button mat-menu-item (click)="edit(person)">
                  <mat-icon svgIcon="edit" />
                  Bearbeiten
                </button>
                @if (!isSelf(person)) {
                  @if (person.active) {
                    <button mat-menu-item (click)="setActive(person, false)">
                      <mat-icon svgIcon="person_remove" />
                      Zugang entziehen
                    </button>
                  } @else {
                    <button mat-menu-item (click)="setActive(person, true)">
                      <mat-icon svgIcon="person_add" />
                      Wieder freischalten
                    </button>
                  }
                }
              </mat-menu>
            </li>
          }
        </ul>
      } @else {
        <cd-list-state [failed]="!!list.error()" (retry)="list.reload()" />
      }
    </section>
  `,
  styles: `
    .invite {
      width: 100%;
      margin-bottom: 16px;
    }

    small {
      overflow-wrap: anywhere;
    }

    .inactive p {
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class PeopleComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(PeopleApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(SnackBarService);

  protected readonly list = resource({
    params: () => (this.auth.isAdmin() ? {} : undefined),
    loader: () => this.api.getAll(),
  });

  protected isSelf(person: Person): boolean {
    return person.email === this.auth.user()?.email;
  }

  protected invite(): void {
    this.dialog
      .open<PersonDialog, null, Person>(PersonDialog, FORM_DIALOG)
      .afterClosed()
      .subscribe((person) => {
        if (!person) return;
        this.list.update((people) => [...(people ?? []), person]);
        this.snackBar.openWithAction(`${person.name} kann sich jetzt anmelden`, 'Link teilen', () =>
          this.shareLink(),
        );
      });
  }

  protected edit(person: Person): void {
    this.dialog
      .open<PersonDialog, Person, Person>(PersonDialog, {...FORM_DIALOG, data: person})
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.replace(saved);
        this.snackBar.open('Person gespeichert');
      });
  }

  protected async setActive(person: Person, active: boolean): Promise<void> {
    try {
      this.replace(await this.api.update(person.email, {active}));
      const name = person.name || person.email;
      if (active) this.snackBar.open(`${name} hat wieder Zugang`);
      else {
        this.snackBar.openWithUndo(`${name} hat keinen Zugang mehr`, () =>
          this.setActive(person, true),
        );
      }
    } catch {
      this.snackBar.open('Hat nicht geklappt. Bitte noch mal versuchen.');
    }
  }

  /** Die App verschickt selbst keine Mails; den Link teilt man über das Handy. */
  private async shareLink(): Promise<void> {
    const url = location.origin;
    try {
      if (navigator.share) await navigator.share({title: 'Coffee Diary', url});
      else {
        await navigator.clipboard.writeText(url);
        this.snackBar.open('Link kopiert');
      }
    } catch (error: unknown) {
      const cancelled = error instanceof DOMException && error.name === 'AbortError';
      if (!cancelled) this.snackBar.open(`Teilen geht hier nicht. Der Link: ${url}`);
    }
  }

  private replace(person: Person): void {
    this.list.update((people) => people?.map((p) => (p.email === person.email ? person : p)));
  }
}
