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
import {HandbrewsApi} from '../backend/handbrews.api';
import {HandbrewPull} from '../models/handbrew';
import {scoreBreakdown} from '../models/rating';
import InviteDialog, {InviteDialogData} from '../invitations/invite-dialog.component';
import {InvitedPull} from '../invitations/invited-pull.directive';
import {SnackBarService} from '../services/snack-bar.service';
import {FORM_DIALOG, RATING_DIALOG} from '../ui/dialog-options';
import RatingDialog, {RatingDialogData} from '../ui/rating-dialog.component';
import {PullScore} from '../ui/pull-score.component';
import {ListState} from '../ui/list-state.component';
import NewHandbrewPullDialog, {HandbrewPullDialogData} from './new-handbrew-pull-dialog.component';

@Component({
  selector: 'app-handbrew-pulls-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, MatButtonModule, MatIconModule, MatMenuModule, RouterLink, InvitedPull, ListState, PullScore],
  template: `
    <section class="cd-page">
      <header class="cd-page-head cd-page-head--back">
        <a matIconButton [routerLink]="data.hasValue() && data.value().handbrew.archived ? '/handbrews/archiv' : '/handbrews'"
           aria-label="Zurück">
          <mat-icon svgIcon="arrow_back" />
        </a>
        <h1>{{ data.hasValue() ? data.value().handbrew.name : 'Aufgüsse' }}</h1>
      </header>

      @if (data.hasValue()) {
        @if (data.value().pulls.length) {
          <ol class="cd-log">
            @for (pull of data.value().pulls; track pull.id) {
              <li [cdInvited]="pull.id === bezug()">
                <div>
                  <time [attr.datetime]="pull.created_at">{{ pull.created_at | date: 'd. MMM y, HH:mm' }}</time>
                  <p>
                    {{ pull.beans_g | number }} g auf {{ pull.output_ml | number }} ml, {{ pull.infusions }} × {{ pull.infusion_ml | number }} ml,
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
            <p>Noch kein Aufguss mit dieser Bohne.</p>
          </div>
        }
      } @else {
        <cd-list-state [failed]="!!data.error()" (retry)="data.reload()" />
      }
    </section>
  `,
})
export class HandbrewPullsOverviewComponent {
  /** Kommt aus dem Query-Parameter gleichen Namens. */
  readonly handbrewId = input.required({transform: numberAttribute});
  /** Bezug, zu dem ein Einladungslink geführt hat. */
  readonly bezug = input(undefined, {transform: numberAttribute});

  private readonly dialog = inject(MatDialog);
  private readonly api = inject(HandbrewsApi);
  private readonly snackBar = inject(SnackBarService);

  protected readonly breakdown = scoreBreakdown;

  protected readonly data = resource({
    params: () => this.handbrewId(),
    loader: async ({params: id}) => {
      const [handbrew, pulls] = await Promise.all([this.api.getById(id), this.api.getAllPulls(id)]);
      return {handbrew, pulls};
    },
  });

  protected correct(pull: HandbrewPull): void {
    this.dialog
      .open<NewHandbrewPullDialog, HandbrewPullDialogData, HandbrewPull>(NewHandbrewPullDialog, {
        ...FORM_DIALOG,
        data: {handbrew: this.data.value()!.handbrew, pull},
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.replace(saved);
        this.snackBar.open('Aufguss korrigiert');
      });
  }

  private replace(pull: HandbrewPull): void {
    this.data.update(
      (data) => data && {...data, pulls: data.pulls.map((p) => (p.id === pull.id ? pull : p))},
    );
  }

  protected invite(pull: HandbrewPull): void {
    const data: InviteDialogData = {
      name: this.data.value()!.handbrew.name,
      resource: 'handbrews',
      entryId: pull.handbrew_id,
      pullId: pull.id,
    };
    this.dialog.open(InviteDialog, {...FORM_DIALOG, autoFocus: 'dialog', data});
  }

  protected rate(pull: HandbrewPull): void {
    const data: RatingDialogData<HandbrewPull> = {
      name: this.data.value()!.handbrew.name,
      pull,
      save: (scores) => this.api.ratePull(pull, scores),
    };
    this.dialog
      .open<RatingDialog, typeof data, HandbrewPull>(RatingDialog, {...RATING_DIALOG, data})
      .afterClosed()
      .subscribe((rated) => {
        if (!rated) return;
        this.replace(rated);
        this.snackBar.open('Bewertung gespeichert');
      });
  }
}
