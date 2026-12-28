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
import {EspressosApi} from '../backend/espressos.api';
import {Espresso, EspressoPull, EspressoRecipe} from '../models/espresso';
import {scoreBreakdown} from '../models/rating';
import InviteDialog, {InviteDialogData} from '../invitations/invite-dialog.component';
import {InvitedPull} from '../invitations/invited-pull.directive';
import {SnackBarService} from '../services/snack-bar.service';
import {FORM_DIALOG, RATING_DIALOG} from '../ui/dialog-options';
import RatingDialog, {RatingDialogData} from '../ui/rating-dialog.component';
import {PullScore} from '../ui/pull-score.component';
import {ListState} from '../ui/list-state.component';
import NewExtractionDialog, {EspressoPullDialogData} from './new-extraction-dialog.component';

@Component({
  selector: 'app-extraction-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, MatButtonModule, MatIconModule, MatMenuModule, RouterLink, InvitedPull, ListState, PullScore],
  template: `
    <section class="cd-page">
      <header class="cd-page-head cd-page-head--back">
        <a matIconButton [routerLink]="data.hasValue() && data.value().espresso.archived ? '/espressos/archiv' : '/espressos'"
           aria-label="Zurück">
          <mat-icon svgIcon="arrow_back" />
        </a>
        <h1>{{ data.hasValue() ? data.value().espresso.name : 'Bezüge' }}</h1>
      </header>

      @if (data.hasValue()) {
        @if (data.value().pulls.length) {
          <ol class="cd-log">
            @for (pull of data.value().pulls; track pull.id) {
              <li [cdInvited]="pull.id === bezug()">
                <div>
                  <time [attr.datetime]="pull.created_at">{{ pull.created_at | date: 'd. MMM y, HH:mm' }}</time>
                  <p>
                    {{ pull.gramms | number }} g auf {{ pull.output | number }} g in {{ pull.runtime | number }} s,
                    Ratio 1:{{ pull.output / pull.gramms | number: '1.1-2' }}, <span>Mahlgrad {{ pull.grinder_setting | number }}</span>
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
                  <button mat-menu-item (click)="useAsRecipe(pull)">
                    <mat-icon svgIcon="bookmark_added" />
                    Als Rezept übernehmen
                  </button>
                </mat-menu>
              </li>
            }
          </ol>
        } @else {
          <div class="cd-state">
            <mat-icon svgIcon="history" />
            <p>Noch kein Bezug mit diesem Espresso.</p>
          </div>
        }
      } @else {
        <cd-list-state [failed]="!!data.error()" (retry)="data.reload()" />
      }
    </section>
  `,
})
export class ExtractionOverviewComponent {
  /** Kommt aus dem Query-Parameter gleichen Namens. */
  readonly espressoId = input.required({transform: numberAttribute});
  /** Bezug, zu dem ein Einladungslink geführt hat. */
  readonly bezug = input(undefined, {transform: numberAttribute});

  private readonly dialog = inject(MatDialog);
  private readonly api = inject(EspressosApi);
  private readonly snackBar = inject(SnackBarService);

  protected readonly breakdown = scoreBreakdown;

  protected readonly data = resource({
    params: () => this.espressoId(),
    loader: async ({params: id}) => {
      const [espresso, pulls] = await Promise.all([
        this.api.getById(id),
        this.api.getAllExtractions(id),
      ]);
      return {espresso, pulls};
    },
  });

  protected correct(pull: EspressoPull): void {
    this.dialog
      .open<NewExtractionDialog, EspressoPullDialogData, EspressoPull>(NewExtractionDialog, {
        ...FORM_DIALOG,
        data: {espresso: this.data.value()!.espresso, pull},
      })
      .afterClosed()
      .subscribe((saved) => {
        if (!saved) return;
        this.replace(saved);
        this.snackBar.open('Bezug korrigiert');
      });
  }

  private replace(pull: EspressoPull): void {
    this.data.update(
      (data) => data && {...data, pulls: data.pulls.map((p) => (p.id === pull.id ? pull : p))},
    );
  }

  protected invite(pull: EspressoPull): void {
    const data: InviteDialogData = {
      name: this.data.value()!.espresso.name,
      resource: 'espressos',
      entryId: pull.espresso_id,
      pullId: pull.id,
    };
    this.dialog.open(InviteDialog, {...FORM_DIALOG, autoFocus: 'dialog', data});
  }

  protected rate(pull: EspressoPull): void {
    const data: RatingDialogData<EspressoPull> = {
      name: this.data.value()!.espresso.name,
      pull,
      save: (scores) => this.api.ratePull(pull, scores),
    };
    this.dialog
      .open<RatingDialog, typeof data, EspressoPull>(RatingDialog, {...RATING_DIALOG, data})
      .afterClosed()
      .subscribe((rated) => {
        if (!rated) return;
        this.replace(rated);
        this.snackBar.open('Bewertung gespeichert');
      });
  }

  protected async useAsRecipe(pull: EspressoPull): Promise<void> {
    const {gramms, ratio, grinder_setting, runtime} = this.data.value()!.espresso;
    const recipe: EspressoRecipe = {
      gramms: pull.gramms,
      ratio: Math.round((pull.output / pull.gramms) * 100) / 100,
      grinder_setting: pull.grinder_setting,
      runtime: pull.runtime,
    };
    if (await this.setRecipe(recipe)) {
      this.snackBar.openWithUndo('Rezept übernommen', () =>
        this.setRecipe({gramms, ratio, grinder_setting, runtime}),
      );
    }
  }

  private async setRecipe(recipe: EspressoRecipe): Promise<boolean> {
    try {
      await this.api.updateDefaultRecipe(this.espressoId(), recipe);
      this.data.update(
        (data) => data && {...data, espresso: {...data.espresso, ...recipe} as Espresso},
      );
      return true;
    } catch {
      this.snackBar.open('Hat nicht geklappt. Bitte noch mal versuchen.');
      return false;
    }
  }
}
