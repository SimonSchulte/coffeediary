import {HttpErrorResponse} from '@angular/common/http';
import {ChangeDetectionStrategy, Component, computed, effect, inject, input, resource} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {Router, RouterLink} from '@angular/router';
import {InvitationsApi} from '../backend/invitations.api';
import {InvitationTarget} from '../models/invitation';
import {ListState} from '../ui/list-state.component';

const LOG_PAGES = {
  espressos: {path: '/extractions', idParam: 'espressoId'},
  handbrews: {path: '/handbrews/pulls', idParam: 'handbrewId'},
  aeropresses: {path: '/aeropress/pulls', idParam: 'aeropressId'},
};

/** Ziel eines Einladungslinks: leitet zum Verlauf weiter, wo der Bezug hervorgehoben ist. */
@Component({
  selector: 'app-invitation',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatIconModule, RouterLink, ListState],
  template: `
    <section class="cd-page">
      @if (gone()) {
        <div class="cd-state" role="alert">
          <mat-icon svgIcon="local_cafe" />
          <p>Diesen Bezug gibt es nicht mehr.</p>
          <a matButton="filled" routerLink="/espressos">Zum Tagebuch</a>
        </div>
      } @else {
        <cd-list-state [failed]="!!target.error()" (retry)="target.reload()" />
      }
    </section>
  `,
})
export class InvitationComponent {
  /** Kommt aus dem Pfad. */
  readonly token = input.required<string>();

  private readonly api = inject(InvitationsApi);
  private readonly router = inject(Router);

  protected readonly target = resource({
    params: () => this.token(),
    loader: ({params: token}) => this.api.get(token),
  });

  protected readonly gone = computed(() => {
    const error = this.target.error();
    const cause = error instanceof HttpErrorResponse ? error : error?.cause;
    return cause instanceof HttpErrorResponse && cause.status === 404;
  });

  constructor() {
    effect(() => {
      if (this.target.hasValue()) this.open(this.target.value());
    });
  }

  private open({resource, entryId, pullId}: InvitationTarget): void {
    const {path, idParam} = LOG_PAGES[resource];
    void this.router.navigate([path], {
      queryParams: {[idParam]: entryId, bezug: pullId},
      replaceUrl: true,
    });
  }
}
