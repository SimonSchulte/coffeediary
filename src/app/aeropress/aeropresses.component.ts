import {ChangeDetectionStrategy, Component, inject, input, resource} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatDialog} from '@angular/material/dialog';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink} from '@angular/router';
import {AeropressesApi} from '../backend/aeropresses.api';
import {CoffeeEntries} from '../models/coffee';
import {Aeropress, AeropressPull} from '../models/aeropress';
import {byLastUse} from '../models/pulls';
import CoffeeDialog, {CoffeeDialogData} from '../coffees/coffee-dialog.component';
import {SnackBarService} from '../services/snack-bar.service';
import {FORM_DIALOG, RATING_DIALOG} from '../ui/dialog-options';
import RatingDialog, {RatingDialogData} from '../ui/rating-dialog.component';
import {AeropressIcon} from '../ui/aeropress-icon.component';
import {ListState} from '../ui/list-state.component';
import {AeropressCardComponent} from './aeropress-card.component';
import NewAeropressPullDialog, {AeropressPullDialogData} from './new-aeropress-pull-dialog.component';

/** Aktive AeroPress-Kaffees bzw. – mit `archived` aus den Routendaten – das Archiv. */
@Component({
  selector: 'app-aeropresses',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AeropressIcon, MatButtonModule, MatIconModule, RouterLink, ListState, AeropressCardComponent],
  template: `
    <section class="cd-page">
      @if (archived()) {
        <header class="cd-page-head cd-page-head--back">
          <a matIconButton routerLink="/aeropress" aria-label="Zurück zu AeroPress">
            <mat-icon svgIcon="arrow_back" />
          </a>
          <h1>AeroPress-Archiv</h1>
        </header>
      } @else {
        <header class="cd-page-head">
          <h1>AeroPress</h1>
          <a matIconButton routerLink="/aeropress/archiv" aria-label="Archiv">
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
            <app-aeropress-card
              [aeropress]="h"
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
                <cd-aeropress-icon />
                <h2>Noch kein Kaffee</h2>
                <p>Leg deine erste Bohne für die AeroPress an.</p>
                <button matButton="filled" (click)="create()">Kaffee anlegen</button>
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
export class AeropressesComponent {
  readonly archived = input(false, {transform: (value: unknown) => value === true});

  private readonly api = inject(AeropressesApi);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(SnackBarService);

  protected readonly list = resource({
    params: () => ({archived: this.archived()}),
    loader: async ({params}) => {
      const rows = await (params.archived ? this.api.getArchived() : this.api.getAll());
      return rows.sort(byLastUse((h) => h.aeropress_pulls));
    },
  });

  protected create(): void {
    this.dialog
      .open<CoffeeDialog, CoffeeDialogData, CoffeeEntries>(CoffeeDialog, {
        ...FORM_DIALOG,
        data: {method: 'aeropress'},
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        const created = saved.aeropress;
        if (created) {
          if (this.list.hasValue()) this.list.update((rows) => [created, ...(rows ?? [])]);
          else this.list.reload();
        }
        this.snackBar.open('Kaffee angelegt');
      });
  }

  protected edit(aeropress: Aeropress): void {
    this.dialog
      .open<CoffeeDialog, CoffeeDialogData, CoffeeEntries>(CoffeeDialog, {
        ...FORM_DIALOG,
        data: {method: 'aeropress', coffee: aeropress},
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.patch(aeropress.id, (h) => ({...h, ...saved.aeropress}));
        this.snackBar.open('Kaffee gespeichert');
      });
  }

  protected recordPull(aeropress: Aeropress): void {
    this.dialog
      .open<NewAeropressPullDialog, AeropressPullDialogData, AeropressPull>(NewAeropressPullDialog, {
        ...FORM_DIALOG,
        data: {aeropress},
      })
      .afterClosed()
      .subscribe((pull) => {
        if (!pull) return;
        this.patch(aeropress.id, (h) => ({...h, aeropress_pulls: [...(h.aeropress_pulls ?? []), pull]}));
        this.snackBar.openWithAction('Bezug gespeichert', 'Bewerten', () => this.rate(aeropress, pull));
      });
  }

  protected rate(aeropress: Aeropress, pull: AeropressPull): void {
    const data: RatingDialogData<AeropressPull> = {
      name: aeropress.name,
      pull,
      save: (scores) => this.api.ratePull(pull, scores),
    };
    this.dialog
      .open<RatingDialog, typeof data, AeropressPull>(RatingDialog, {...RATING_DIALOG, data})
      .afterClosed()
      .subscribe((rated) => {
        if (!rated) return;
        this.patch(aeropress.id, (h) => ({
          ...h,
          aeropress_pulls: h.aeropress_pulls?.map((p) => (p.id === rated.id ? rated : p)),
        }));
        this.snackBar.open('Bewertung gespeichert');
      });
  }

  protected archive(aeropress: Aeropress): Promise<void> {
    return this.move(aeropress, true, `„${aeropress.name}“ archiviert`);
  }

  protected restore(aeropress: Aeropress): Promise<void> {
    return this.move(aeropress, false, `„${aeropress.name}“ wiederhergestellt`);
  }

  private async move(aeropress: Aeropress, archived: boolean, message: string): Promise<void> {
    try {
      await this.api.setArchived(aeropress.id, archived);
      this.list.update((rows) => rows?.filter((h) => h.id !== aeropress.id));
      this.snackBar.openWithUndo(message, () => this.undoMove(aeropress, !archived));
    } catch {
      this.snackBar.open('Hat nicht geklappt. Bitte noch mal versuchen.');
    }
  }

  private async undoMove(aeropress: Aeropress, archived: boolean): Promise<void> {
    try {
      await this.api.setArchived(aeropress.id, archived);
      this.list.reload();
    } catch {
      this.snackBar.open('Rückgängig hat nicht geklappt. Bitte noch mal versuchen.');
    }
  }

  private patch(id: number, change: (aeropress: Aeropress) => Aeropress): void {
    this.list.update((rows) => rows?.map((h) => (h.id === id ? change(h) : h)));
  }
}
