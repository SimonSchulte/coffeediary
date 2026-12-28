import {ChangeDetectionStrategy, Component, inject, input, resource} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatDialog} from '@angular/material/dialog';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink} from '@angular/router';
import {HandbrewsApi} from '../backend/handbrews.api';
import {CoffeeEntries} from '../models/coffee';
import {Handbrew, HandbrewPull} from '../models/handbrew';
import {byLastUse} from '../models/pulls';
import CoffeeDialog, {CoffeeDialogData} from '../coffees/coffee-dialog.component';
import {SnackBarService} from '../services/snack-bar.service';
import {FORM_DIALOG, RATING_DIALOG} from '../ui/dialog-options';
import RatingDialog, {RatingDialogData} from '../ui/rating-dialog.component';
import {ListState} from '../ui/list-state.component';
import {HandbrewCardComponent} from './handbrew-card.component';
import NewHandbrewPullDialog, {HandbrewPullDialogData} from './new-handbrew-pull-dialog.component';

/** Aktive Handbrews bzw. – mit `archived` aus den Routendaten – das Archiv. */
@Component({
  selector: 'app-handbrews',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, RouterLink, ListState, HandbrewCardComponent],
  template: `
    <section class="cd-page">
      @if (archived()) {
        <header class="cd-page-head cd-page-head--back">
          <a matIconButton routerLink="/handbrews" aria-label="Zurück zu Handbrew">
            <mat-icon svgIcon="arrow_back" />
          </a>
          <h1>Handbrew-Archiv</h1>
        </header>
      } @else {
        <header class="cd-page-head">
          <h1>Handbrew</h1>
          <a matIconButton routerLink="/handbrews/archiv" aria-label="Archiv">
            <mat-icon svgIcon="inventory_2" />
          </a>
          <button matIconButton aria-label="Neuer Kaffee" (click)="create()">
            <mat-icon svgIcon="add" />
          </button>
        </header>
      }

      @if (list.hasValue()) {
        <div class="cd-grid">
          @for (h of list.value(); track h.id) {
            <app-handbrew-card
              [handbrew]="h"
              [archived]="archived()"
              (newPull)="recordPull(h)"
              (rate)="rate(h, $event)"
              (edit)="edit(h)"
              (archive)="archive(h)"
              (restore)="restore(h)" />
          } @empty {
            <div class="cd-state">
              @if (archived()) {
                <mat-icon svgIcon="inventory_2" />
                <p>Das Archiv ist leer. Hier landen Bohnen, die du gerade nicht trinkst.</p>
              } @else {
                <mat-icon svgIcon="water_drop" />
                <h2>Noch kein Handbrew</h2>
                <p>Leg deine erste Bohne für den Filter an.</p>
                <button matButton="filled" (click)="create()">Handbrew anlegen</button>
              }
            </div>
          }
        </div>
      } @else {
        <cd-list-state [failed]="!!list.error()" (retry)="list.reload()" />
      }
    </section>
  `,
})
export class HandbrewsComponent {
  readonly archived = input(false, {transform: (value: unknown) => value === true});

  private readonly api = inject(HandbrewsApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(SnackBarService);

  protected readonly list = resource({
    params: () => ({archived: this.archived()}),
    loader: async ({params}) => {
      const rows = await (params.archived ? this.api.getArchived() : this.api.getAll());
      return rows.sort(byLastUse((h) => h.handbrew_pulls));
    },
  });

  protected create(): void {
    this.dialog
      .open<CoffeeDialog, CoffeeDialogData, CoffeeEntries>(CoffeeDialog, {
        ...FORM_DIALOG,
        data: {method: 'handbrew'},
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        const created = saved.handbrew;
        if (created) {
          if (this.list.hasValue()) this.list.update((rows) => [created, ...(rows ?? [])]);
          else this.list.reload();
        }
        this.snackBar.open('Kaffee angelegt');
      });
  }

  protected edit(handbrew: Handbrew): void {
    this.dialog
      .open<CoffeeDialog, CoffeeDialogData, CoffeeEntries>(CoffeeDialog, {
        ...FORM_DIALOG,
        data: {method: 'handbrew', coffee: handbrew},
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.patch(handbrew.id, (h) => ({...h, ...saved.handbrew}));
        this.snackBar.open('Kaffee gespeichert');
      });
  }

  protected recordPull(handbrew: Handbrew): void {
    this.dialog
      .open<NewHandbrewPullDialog, HandbrewPullDialogData, HandbrewPull>(NewHandbrewPullDialog, {
        ...FORM_DIALOG,
        data: {handbrew},
      })
      .afterClosed()
      .subscribe((pull) => {
        if (!pull) return;
        this.patch(handbrew.id, (h) => ({...h, handbrew_pulls: [...(h.handbrew_pulls ?? []), pull]}));
        this.snackBar.openWithAction('Aufguss gespeichert', 'Bewerten', () => this.rate(handbrew, pull));
      });
  }

  protected rate(handbrew: Handbrew, pull: HandbrewPull): void {
    const data: RatingDialogData<HandbrewPull> = {
      name: handbrew.name,
      pull,
      save: (scores) => this.api.ratePull(pull, scores),
    };
    this.dialog
      .open<RatingDialog, typeof data, HandbrewPull>(RatingDialog, {...RATING_DIALOG, data})
      .afterClosed()
      .subscribe((rated) => {
        if (!rated) return;
        this.patch(handbrew.id, (h) => ({
          ...h,
          handbrew_pulls: h.handbrew_pulls?.map((p) => (p.id === rated.id ? rated : p)),
        }));
        this.snackBar.open('Bewertung gespeichert');
      });
  }

  protected archive(handbrew: Handbrew): Promise<void> {
    return this.move(handbrew, true, `„${handbrew.name}“ archiviert`);
  }

  protected restore(handbrew: Handbrew): Promise<void> {
    return this.move(handbrew, false, `„${handbrew.name}“ wiederhergestellt`);
  }

  private async move(handbrew: Handbrew, archived: boolean, message: string): Promise<void> {
    try {
      await this.api.setArchived(handbrew.id, archived);
      this.list.update((rows) => rows?.filter((h) => h.id !== handbrew.id));
      this.snackBar.openWithUndo(message, () => this.undoMove(handbrew, !archived));
    } catch {
      this.snackBar.open('Hat nicht geklappt. Bitte noch mal versuchen.');
    }
  }

  private async undoMove(handbrew: Handbrew, archived: boolean): Promise<void> {
    try {
      await this.api.setArchived(handbrew.id, archived);
      this.list.reload();
    } catch {
      this.snackBar.open('Rückgängig hat nicht geklappt. Bitte noch mal versuchen.');
    }
  }

  private patch(id: number, change: (handbrew: Handbrew) => Handbrew): void {
    this.list.update((rows) => rows?.map((h) => (h.id === id ? change(h) : h)));
  }
}
