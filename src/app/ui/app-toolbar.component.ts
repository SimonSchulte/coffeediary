import {ChangeDetectionStrategy, Component, computed, inject} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {MatMenuModule} from '@angular/material/menu';
import {RouterLink} from '@angular/router';
import {AuthService} from '../services/auth.service';
import {PushService} from '../services/push.service';
import {AeropressIcon} from './aeropress-icon.component';

/** Espresso-Kopf mit Crema-Kante; scrollt mit, navigiert wird unten. */
@Component({
  selector: 'app-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AeropressIcon, MatButtonModule, MatIconModule, MatMenuModule, RouterLink],
  template: `
    <header>
      <a class="brand" routerLink="/espressos">Coffee Diary</a>
      @if (auth.user(); as user) {
        <span class="user-name">{{ user.name || user.email }}</span>
        <button matIconButton [matMenuTriggerFor]="userMenu" aria-label="Benutzermenü">
          @if (user.picture) {
            <img [src]="user.picture" alt="" width="32" height="32" referrerpolicy="no-referrer" />
          } @else {
            <mat-icon svgIcon="account_circle" />
          }
        </button>
      }
    </header>
    <svg class="crema" viewBox="0 0 400 16" preserveAspectRatio="none" aria-hidden="true">
      <path class="coffee" d="M0 0H400V6C350 10 310 3 250 6S140 11 90 6 30 4 0 7Z" />
      <path
        class="foam"
        d="M0 7C30 4 40 1 90 6S190 9 250 6 350 10 400 6V11C360 16 300 9 240 12S130 17 80 12 25 10 0 13Z" />
    </svg>
    <mat-menu #userMenu="matMenu">
      @if (auth.isAdmin()) {
        <a mat-menu-item routerLink="/personen">
          <mat-icon svgIcon="group" />
          Personen
        </a>
      }
      <button mat-menu-item [disabled]="push.busy()" (click)="togglePush()">
        <mat-icon [svgIcon]="pushOn() ? 'notifications_off' : 'notifications'" />
        {{ pushOn() ? 'Benachrichtigungen ausschalten' : 'Benachrichtigungen einschalten' }}
      </button>
      <a mat-menu-item href="/datenschutz">
        <mat-icon svgIcon="shield" />
        Datenschutz
      </a>
      <a mat-menu-item href="https://icons8.de" target="_blank" rel="noopener">
        <cd-aeropress-icon matMenuItemIcon class="mat-icon mat-icon-no-color" />
        AeroPress-Icon von Icons8
      </a>
      <button mat-menu-item (click)="auth.signOut()">
        <mat-icon svgIcon="logout" />
        Abmelden
      </button>
    </mat-menu>
  `,
  styles: `
    header {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: calc(56px + env(safe-area-inset-top));
      padding: env(safe-area-inset-top) max(4px, env(safe-area-inset-right)) 0
        max(16px, env(safe-area-inset-left));
      background: var(--cd-espresso);
      color: var(--cd-on-espresso);
    }

    .brand {
      margin-right: auto;
      padding: 10px 0;
      font: 400 1.375rem/1.2 var(--cd-display);
      color: var(--cd-crema-light);
      text-decoration: none;
    }

    .user-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    button {
      --mat-icon-button-icon-color: var(--cd-on-espresso);
    }

    img {
      width: 32px;
      height: 32px;
      margin: -4px;
      border-radius: 50%;
    }

    .crema {
      display: block;
      width: 100%;
      height: 14px;
      margin-top: -1px;
    }

    .coffee {
      fill: var(--cd-espresso);
    }

    .foam {
      fill: var(--cd-crema);
    }

    @media (max-width: 600px) {
      .user-name {
        display: none;
      }
    }
  `,
})
export class AppToolbar {
  protected readonly auth = inject(AuthService);
  protected readonly push = inject(PushService);
  protected readonly pushOn = computed(() => this.push.isOn(this.auth.user()?.email));

  protected async togglePush(): Promise<void> {
    if (this.pushOn()) await this.push.disable();
    else await this.push.enable(this.auth.user()!.email);
  }
}
