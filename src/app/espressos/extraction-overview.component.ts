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
import {MatIconModule} from '@angular/material/icon';
import {MatMenuModule} from '@angular/material/menu';
import {RouterLink} from '@angular/router';
import {EspressosApi} from '../backend/espressos.api';
import {Espresso, EspressoPull, EspressoRecipe} from '../models/espresso';
import {SnackBarService} from '../services/snack-bar.service';
import {ListState} from '../ui/list-state.component';

@Component({
  selector: 'app-extraction-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, MatButtonModule, MatIconModule, MatMenuModule, RouterLink, ListState],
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
              <li>
                <div>
                  <time [attr.datetime]="pull.created_at">{{ pull.created_at | date: 'd. MMM y, HH:mm' }}</time>
                  <p>
                    {{ pull.gramms | number }} g auf {{ pull.output | number }} g in {{ pull.runtime | number }} s,
                    Mahlgrad {{ pull.grinder_setting | number }}
                  </p>
                </div>
                <strong aria-label="Ratio">1:{{ pull.output / pull.gramms | number: '1.1-2' }}</strong>
                <button matIconButton [matMenuTriggerFor]="menu" aria-label="Weitere Aktionen">
                  <mat-icon svgIcon="more_vert" />
                </button>
                <mat-menu #menu="matMenu">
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

  private readonly api = inject(EspressosApi);
  private readonly snackBar = inject(SnackBarService);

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
