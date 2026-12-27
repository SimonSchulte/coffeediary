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
import {RouterLink} from '@angular/router';
import {HandbrewsApi} from '../backend/handbrews.api';
import {HandbrewPull} from '../models/handbrew';
import {totalRating} from '../models/rating';
import {SnackBarService} from '../services/snack-bar.service';
import {RATING_DIALOG} from '../ui/dialog-options';
import RatingDialog, {RatingDialogData} from '../ui/rating-dialog.component';
import {ListState} from '../ui/list-state.component';

@Component({
  selector: 'app-handbrew-pulls-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, MatButtonModule, MatIconModule, RouterLink, ListState],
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
              <li>
                <div>
                  <time [attr.datetime]="pull.created_at">{{ pull.created_at | date: 'd. MMM y, HH:mm' }}</time>
                  <p>
                    {{ pull.beans_g | number }} g auf {{ pull.output_ml | number }} ml, {{ pull.infusions }} × {{ pull.infusion_ml | number }} ml,
                    <span>Mahlgrad {{ pull.grinder_setting | number }}</span>
                  </p>
                </div>
                @if (total(pull); as score) {
                  <button matButton class="cd-log-score" (click)="rate(pull)"
                          [attr.aria-label]="'Bewertung ' + (score.value | number: '1.1-1') + ' ändern'">
                    <strong>{{ score.value | number: '1.1-1' }}</strong>
                  </button>
                } @else {
                  <button matButton class="cd-log-score" (click)="rate(pull)">Bewerten</button>
                }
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

  private readonly dialog = inject(MatDialog);
  private readonly api = inject(HandbrewsApi);
  private readonly snackBar = inject(SnackBarService);

  protected readonly data = resource({
    params: () => this.handbrewId(),
    loader: async ({params: id}) => {
      const [handbrew, pulls] = await Promise.all([this.api.getById(id), this.api.getAllPulls(id)]);
      return {handbrew, pulls};
    },
  });

  /** Als Objekt, damit auch die Note 0 im Template als vorhanden gilt. */
  protected total(pull: HandbrewPull): {value: number} | null {
    const value = totalRating(pull);
    return value === null ? null : {value};
  }

  protected rate(pull: HandbrewPull): void {
    const data: RatingDialogData<HandbrewPull> = {
      name: this.data.value()!.handbrew.name,
      pull,
      save: (rating) => this.api.ratePull(pull, rating),
    };
    this.dialog
      .open<RatingDialog, typeof data, HandbrewPull>(RatingDialog, {...RATING_DIALOG, data})
      .afterClosed()
      .subscribe((rated) => {
        if (!rated) return;
        this.data.update(
          (data) =>
            data && {...data, pulls: data.pulls.map((p) => (p.id === rated.id ? rated : p))},
        );
        this.snackBar.open('Bewertung gespeichert');
      });
  }
}
