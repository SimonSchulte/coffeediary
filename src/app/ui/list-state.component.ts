import {ChangeDetectionStrategy, Component, input, output} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';

/** Lade- bzw. Fehlerzustand einer Liste. Ein Fehler sieht nie aus wie „keine Daten“. */
@Component({
  selector: 'cd-list-state',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (failed()) {
      <div class="cd-state" role="alert">
        <mat-icon svgIcon="cloud_off" />
        <h2>Laden fehlgeschlagen</h2>
        <p>Der Server ist gerade nicht erreichbar. Deine Einträge sind sicher gespeichert.</p>
        <button matButton="filled" (click)="retry.emit()">Erneut versuchen</button>
      </div>
    } @else {
      <div class="cd-grid" role="status" aria-label="Lädt">
        <div class="cd-skeleton"></div>
        <div class="cd-skeleton"></div>
      </div>
    }
  `,
})
export class ListState {
  readonly failed = input.required<boolean>();
  readonly retry = output<void>();
}
