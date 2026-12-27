import {DatePipe, DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, input, output} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatMenuModule} from '@angular/material/menu';
import {RouterLink} from '@angular/router';
import {Espresso, EspressoPull} from '../models/espresso';
import {latestPull} from '../models/pulls';
import {latestRatedPull, ownRating, pullScore, scoreBreakdown} from '../models/rating';
import {Glass} from '../ui/glass.component';

@Component({
  selector: 'app-espresso-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, MatButtonModule, MatIconModule, MatMenuModule, RouterLink, Glass],
  template: `
    <article class="cd-card">
      <div class="cd-card-body">
        <cd-glass [amount]="target()" />
        <div>
          <h2>{{ espresso().name }}</h2>
          <p class="cd-roaster">{{ espresso().vendor }}</p>
          @if (rated(); as pull) {
            <p class="cd-score">
              {{ score() | number: '1.1-1' }}<small>von 5@if (pull !== last()) { am {{ pull.created_at | date: 'd. MMM' }}}</small>
            </p>
            @if (breakdown(); as names) {
              <p class="cd-breakdown">{{ names }}</p>
            }
          }
          <p class="cd-recipe-line">
            {{ espresso().gramms | number }} g auf {{ target() | number: '1.0-1' }} g
            <span>in {{ espresso().runtime | number }} s,</span>&ngsp;
            <span>Mahlgrad {{ espresso().grinder_setting | number }}</span>
          </p>
          @if (last(); as pull) {
            <p class="cd-last">
              Letzter Bezug am <span>{{ pull.created_at | date: 'd. MMM' }}</span>: {{ pull.output | number }} g in
              {{ pull.runtime | number }} s
            </p>
            @if (!archived() && !ownRating(pull)) {
              <button matButton="outlined" class="cd-rate" (click)="rate.emit(pull)">Jetzt bewerten</button>
            }
          }
        </div>
        @if (!archived()) {
          <button matIconButton class="cd-card-more" [matMenuTriggerFor]="menu"
                  [attr.aria-label]="'Weitere Aktionen für ' + espresso().name">
            <mat-icon svgIcon="more_vert" />
          </button>
          <mat-menu #menu="matMenu">
            <button mat-menu-item (click)="edit.emit()">
              <mat-icon svgIcon="edit" />
              Bearbeiten
            </button>
            <button mat-menu-item (click)="archive.emit()">
              <mat-icon svgIcon="archive" />
              Archivieren
            </button>
          </mat-menu>
        }
      </div>
      <div class="cd-card-actions">
        @if (archived()) {
          <button matButton="outlined" (click)="restore.emit()">
            <mat-icon svgIcon="unarchive" />
            Wiederherstellen
          </button>
        } @else {
          <button matButton="filled" (click)="newPull.emit()">Bezug erfassen</button>
        }
        @if (count()) {
          <a matButton routerLink="/extractions" [queryParams]="{espressoId: espresso().id}">
            {{ count() }} {{ count() === 1 ? 'Bezug' : 'Bezüge' }}
          </a>
        }
      </div>
    </article>
  `,
})
export class EspressoCardComponent {
  readonly espresso = input.required<Espresso>();
  readonly archived = input(false);

  readonly newPull = output<void>();
  readonly rate = output<EspressoPull>();
  readonly edit = output<void>();
  readonly archive = output<void>();
  readonly restore = output<void>();

  protected readonly count = computed(() => this.espresso().espresso_pulls?.length ?? 0);
  protected readonly last = computed(() => latestPull(this.espresso().espresso_pulls));
  protected readonly rated = computed(() => latestRatedPull(this.espresso().espresso_pulls));
  protected readonly score = computed(() => pullScore(this.rated() ?? {}));
  protected readonly breakdown = computed(() => scoreBreakdown(this.rated() ?? {}));
  protected readonly ownRating = ownRating;
  protected readonly target = computed(() => this.espresso().gramms * this.espresso().ratio);
}
