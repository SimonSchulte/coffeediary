import {DatePipe, DecimalPipe} from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  numberAttribute,
  resource,
} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatDialog} from '@angular/material/dialog';
import {MatIconModule} from '@angular/material/icon';
import {MatMenuModule} from '@angular/material/menu';
import {RouterLink} from '@angular/router';
import {AeropressesApi} from '../backend/aeropresses.api';
import {AEROPRESS_WATER_ML, AeropressPull} from '../models/aeropress';
import {scoreBreakdown} from '../models/rating';
import InviteDialog, {InviteDialogData} from '../invitations/invite-dialog.component';
import {InvitedPull} from '../invitations/invited-pull.directive';
import {SnackBarService} from '../services/snack-bar.service';
import {FORM_DIALOG, RATING_DIALOG} from '../ui/dialog-options';
import RatingDialog, {RatingDialogData} from '../ui/rating-dialog.component';
import {PullScore} from '../ui/pull-score.component';
import {ListState} from '../ui/list-state.component';
import NewAeropressPullDialog, {AeropressPullDialogData} from './new-aeropress-pull-dialog.component';

@Component({
  selector: 'app-aeropress-pulls-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, MatButtonModule, MatIconModule, MatMenuModule, RouterLink, InvitedPull, ListState, PullScore],
  template: `
    <section class="cd-page">
      <header class="cd-page-head cd-page-head--back">
        <a matIconButton [routerLink]="data.hasValue() && data.value().aeropress.archived ? '/aeropress/archiv' : '/aeropress'"
           aria-label="Zurück">
          <mat-icon svgIcon="arrow_back" />
        </a>
        <h1>{{ data.hasValue() ? data.value().aeropress.name : 'Bezüge' }}</h1>
      </header>

      @if (data.hasValue()) {
        @if (data.value().pulls.length) {
          <ol class="cd-log">
            @for (pull of data.value().pulls; track pull.id) {
              <li [cdInvited]="pull.id === bezug()">
                <div>
                  <time [attr.datetime]="pull.created_at">{{ pull.created_at | date: 'd. MMM y, HH:mm' }}</time>
                  <p>
                    {{ pull.beans_g | number }} g auf {{ water }} ml, <span>{{ pull.bloom_min ? (pull.bloom_min | number) + ' min Blooming' : 'ohne Blooming' }}</span>,
                    <span>Mahlgrad {{ pull.grinder_setting | number }}</span>
                  </p>
                  @if (breakdown(pull); as names) {
                    <small>{{ names }}</small>
                  }
                </div>
                <cd-pull-score [pull]="pull" (rate)="rate(pull)" />
                <button matIconButton [matMenuTriggerFor]="menu" aria-label="Weitere Aktionen">
                  <mat-icon svgIcon="more_vert" />
                </button>
                <mat-menu #menu="matMenu">
                  <button mat-menu-item (click)="invite(pull)">
                    <mat-icon svgIcon="share" />
                    Zum Verkosten einladen
                  </button>
                  <button mat-menu-item (click)="correct(pull)">
                    <mat-icon svgIcon="edit" />
                    Korrigieren
                  </button>
                </mat-menu>
              </li>
            }
          </ol>
        } @else {
          <div class="cd-state">
            <mat-icon svgIcon="history" />
            <p>Noch kein Bezug mit dieser Bohne.</p>
          </div>
        }
      } @else {
        <cd-list-state [failed]="!!data.error()" (retry)="data.reload()" />
      }
    </section>
  `,
})
export class AeropressPullsOverviewComponent {
  /** Kommt aus dem Query-Parameter gleichen Namens. */
  readonly aeropressId = input.required({transform: numberAttribute});
  /** Bezug, zu dem ein Einladungslink geführt hat. */
  readonly bezug = input(undefined, {transform: numberAttribute});

  private readonly dialog = inject(MatDialog);
  private readonly api = inject(AeropressesApi);
  private readonly snackBar = inject(SnackBarService);

  protected readonly water = AEROPRESS_WATER_ML;
  protected readonly breakdown = scoreBreakdown;

  protected readonly data = resource({
    params: () => this.aeropressId(),
    loader: async ({params: id}) => {
      const [aeropress, pulls] = await Promise.all([this.api.getById(id), this.api.getAllPulls(id)]);
      return {aeropress, pulls};
    },
  });

  protected correct(pull: AeropressPull): void {
    this.dialog
      .open<NewAeropressPullDialog, AeropressPullDialogData, AeropressPull>(NewAeropressPullDialog, {
        ...FORM_DIALOG,
        data: {aeropress: this.data.value()!.aeropress, pull},
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.replace(saved);
        this.snackBar.open('Bezug korrigiert');
      });
  }

  private replace(pull: AeropressPull): void {
    this.data.update(
      (data) => data && {...data, pulls: data.pulls.map((p) => (p.id === pull.id ? pull : p))},
    );
  }

  protected invite(pull: AeropressPull): void {
    const data: InviteDialogData = {
      name: this.data.value()!.aeropress.name,
      resource: 'aeropresses',
      entryId: pull.aeropress_id,
      pullId: pull.id,
    };
    this.dialog.open(InviteDialog, {...FORM_DIALOG, autoFocus: 'dialog', data});
  }

  protected rate(pull: AeropressPull): void {
    const data: RatingDialogData<AeropressPull> = {
      name: this.data.value()!.aeropress.name,
      pull,
      save: (scores) => this.api.ratePull(pull, scores),
    };
    this.dialog
      .open<RatingDialog, typeof data, AeropressPull>(RatingDialog, {...RATING_DIALOG, data})
      .afterClosed()
      .subscribe((rated) => {
        if (!rated) return;
        this.replace(rated);
        this.snackBar.open('Bewertung gespeichert');
      });
  }
}
