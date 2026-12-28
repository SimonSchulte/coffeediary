import {ChangeDetectionStrategy, Component, inject, input, resource} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatDialog} from '@angular/material/dialog';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink} from '@angular/router';
import {EspressosApi} from '../backend/espressos.api';
import {CoffeeEntries} from '../models/coffee';
import {Espresso, EspressoPull} from '../models/espresso';
import {byLastUse} from '../models/pulls';
import CoffeeDialog, {CoffeeDialogData} from '../coffees/coffee-dialog.component';
import {SnackBarService} from '../services/snack-bar.service';
import {FORM_DIALOG, RATING_DIALOG} from '../ui/dialog-options';
import RatingDialog, {RatingDialogData} from '../ui/rating-dialog.component';
import {ListState} from '../ui/list-state.component';
import {EspressoCardComponent} from './espresso-card.component';
import NewExtractionDialog, {EspressoPullDialogData} from './new-extraction-dialog.component';

/** Aktive Espressi bzw. – mit `archived` aus den Routendaten – das Archiv. */
@Component({
  selector: 'app-espressos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, RouterLink, ListState, EspressoCardComponent],
  template: `
    <section class="cd-page">
      @if (archived()) {
        <header class="cd-page-head cd-page-head--back">
          <a matIconButton routerLink="/espressos" aria-label="Zurück zu Espresso">
            <mat-icon svgIcon="arrow_back" />
          </a>
          <h1>Espresso-Archiv</h1>
        </header>
      } @else {
        <header class="cd-page-head">
          <h1>Espresso</h1>
          <a matIconButton routerLink="/espressos/archiv" aria-label="Archiv">
            <mat-icon svgIcon="inventory_2" />
          </a>
          <button matIconButton aria-label="Neuer Kaffee" (click)="create()">
            <mat-icon svgIcon="add" />
          </button>
        </header>
      }

      @if (list.hasValue()) {
        <div class="cd-grid">
          @for (e of list.value(); track e.id) {
            <app-espresso-card
              [espresso]="e"
              [archived]="archived()"
              (newPull)="recordPull(e)"
              (rate)="rate(e, $event)"
              (edit)="edit(e)"
              (archive)="archive(e)"
              (restore)="restore(e)" />
          } @empty {
            <div class="cd-state">
              @if (archived()) {
                <mat-icon svgIcon="inventory_2" />
                <p>Das Archiv ist leer. Hier landen Espressi, die du gerade nicht trinkst.</p>
              } @else {
                <mat-icon svgIcon="local_cafe" />
                <h2>Noch kein Espresso</h2>
                <p>Leg deine erste Bohne mit Mahlgrad und Rezept an.</p>
                <button matButton="filled" (click)="create()">Espresso anlegen</button>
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
export class EspressosComponent {
  readonly archived = input(false, {transform: (value: unknown) => value === true});

  private readonly api = inject(EspressosApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(SnackBarService);

  protected readonly list = resource({
    params: () => ({archived: this.archived()}),
    loader: async ({params}) => {
      const rows = await (params.archived ? this.api.getArchived() : this.api.getAll());
      return rows.sort(byLastUse((e) => e.espresso_pulls));
    },
  });

  protected create(): void {
    this.dialog
      .open<CoffeeDialog, CoffeeDialogData, CoffeeEntries>(CoffeeDialog, {
        ...FORM_DIALOG,
        data: {method: 'espresso'},
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        const created = saved.espresso;
        if (created) {
          if (this.list.hasValue()) this.list.update((rows) => [created, ...(rows ?? [])]);
          else this.list.reload();
        }
        this.snackBar.open('Kaffee angelegt');
      });
  }

  protected edit(espresso: Espresso): void {
    this.dialog
      .open<CoffeeDialog, CoffeeDialogData, CoffeeEntries>(CoffeeDialog, {
        ...FORM_DIALOG,
        data: {method: 'espresso', coffee: espresso},
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.patch(espresso.id, (e) => ({...e, ...saved.espresso}));
        this.snackBar.open('Kaffee gespeichert');
      });
  }

  protected recordPull(espresso: Espresso): void {
    this.dialog
      .open<NewExtractionDialog, EspressoPullDialogData, EspressoPull>(NewExtractionDialog, {
        ...FORM_DIALOG,
        data: {espresso},
      })
      .afterClosed()
      .subscribe((pull) => {
        if (!pull) return;
        this.patch(espresso.id, (e) => ({...e, espresso_pulls: [...(e.espresso_pulls ?? []), pull]}));
        this.snackBar.openWithAction('Bezug gespeichert', 'Bewerten', () => this.rate(espresso, pull));
      });
  }

  protected rate(espresso: Espresso, pull: EspressoPull): void {
    const data: RatingDialogData<EspressoPull> = {
      name: espresso.name,
      pull,
      save: (scores) => this.api.ratePull(pull, scores),
    };
    this.dialog
      .open<RatingDialog, typeof data, EspressoPull>(RatingDialog, {...RATING_DIALOG, data})
      .afterClosed()
      .subscribe((rated) => {
        if (!rated) return;
        this.patch(espresso.id, (e) => ({
          ...e,
          espresso_pulls: e.espresso_pulls?.map((p) => (p.id === rated.id ? rated : p)),
        }));
        this.snackBar.open('Bewertung gespeichert');
      });
  }

  protected archive(espresso: Espresso): Promise<void> {
    return this.move(espresso, true, `„${espresso.name}“ archiviert`);
  }

  protected restore(espresso: Espresso): Promise<void> {
    return this.move(espresso, false, `„${espresso.name}“ wiederhergestellt`);
  }

  private async move(espresso: Espresso, archived: boolean, message: string): Promise<void> {
    try {
      await this.api.setArchived(espresso.id, archived);
      this.list.update((rows) => rows?.filter((e) => e.id !== espresso.id));
      this.snackBar.openWithUndo(message, () => this.undoMove(espresso, !archived));
    } catch {
      this.snackBar.open('Hat nicht geklappt. Bitte noch mal versuchen.');
    }
  }

  private async undoMove(espresso: Espresso, archived: boolean): Promise<void> {
    try {
      await this.api.setArchived(espresso.id, archived);
      this.list.reload();
    } catch {
      this.snackBar.open('Rückgängig hat nicht geklappt. Bitte noch mal versuchen.');
    }
  }

  private patch(id: number, change: (espresso: Espresso) => Espresso): void {
    this.list.update((rows) => rows?.map((e) => (e.id === id ? change(e) : e)));
  }
}
