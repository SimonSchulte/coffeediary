import {DatePipe, DecimalPipe} from '@angular/common';
import {ChangeDetectionStrategy, Component, computed, input, output} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatMenuModule} from '@angular/material/menu';
import {RouterLink} from '@angular/router';
import {Aeropress, AEROPRESS_WATER_ML, AeropressPull} from '../models/aeropress';
import {latestPull} from '../models/pulls';
import {latestRatedPull, ownRating, pullScore, scoreBreakdown} from '../models/rating';
import {Glass} from '../ui/glass.component';

@Component({
  selector: 'app-aeropress-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, MatButtonModule, MatIconModule, MatMenuModule, RouterLink, Glass],
  template: `
    <article class="cd-card">
      <div class="cd-card-body">
        <cd-glass filter [amount]="last() ? water : null" />
        <div>
          <h2>{{ aeropress().name }}</h2>
          <p class="cd-roaster">{{ aeropress().vendor }}</p>
          @if (rated(); as pull) {
            <p class="cd-score">
              {{ score() | number: '1.1-1' }}<small>von 5@if (pull !== last()) { am {{ pull.created_at | date: 'd. MMM' }}}</small>
            </p>
            @if (breakdown(); as names) {
              <p class="cd-breakdown">{{ names }}</p>
            }
          }
          @if (last(); as pull) {
            <p class="cd-recipe-line">
              {{ pull.beans_g | number }} g auf {{ water }} ml,
              <span>Mahlgrad {{ pull.grinder_setting | number }}</span>
            </p>
            <p class="cd-last">
              Letzter Bezug am <span>{{ pull.created_at | date: 'd. MMM' }}</span>:
              {{ pull.bloom_min ? (pull.bloom_min | number) + ' min Blooming' : 'ohne Blooming' }}
            </p>
            @if (!archived() && !ownRating(pull)) {
              <button matButton="outlined" class="cd-rate" (click)="rate.emit(pull)">Jetzt bewerten</button>
            }
          } @else {
            <p class="cd-last">Noch kein Bezug</p>
          }
        </div>
        @if (!archived()) {
          <button matIconButton class="cd-card-more" [matMenuTriggerFor]="menu"
                  [attr.aria-label]="'Weitere Aktionen für ' + aeropress().name">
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
          <a matButton routerLink="/aeropress/pulls" [queryParams]="{aeropressId: aeropress().id}">
            {{ count() }} {{ count() === 1 ? 'Bezug' : 'Bezüge' }}
          </a>
        }
      </div>
    </article>
  `,
})
export class AeropressCardComponent {
  readonly aeropress = input.required<Aeropress>();
  readonly archived = input(false);

  readonly newPull = output<void>();
  readonly rate = output<AeropressPull>();
  readonly edit = output<void>();
  readonly archive = output<void>();
  readonly restore = output<void>();

  protected readonly water = AEROPRESS_WATER_ML;
  protected readonly count = computed(() => this.aeropress().aeropress_pulls?.length ?? 0);
  protected readonly last = computed(() => latestPull(this.aeropress().aeropress_pulls));
  protected readonly rated = computed(() => latestRatedPull(this.aeropress().aeropress_pulls));
  protected readonly score = computed(() => pullScore(this.rated() ?? {}));
  protected readonly breakdown = computed(() => scoreBreakdown(this.rated() ?? {}));
  protected readonly ownRating = ownRating;
}
