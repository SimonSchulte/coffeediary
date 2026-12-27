import {ChangeDetectionStrategy, Component} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import {RouterLink, RouterLinkActive} from '@angular/router';

/** Hauptnavigation in Daumenreichweite. */
@Component({
  selector: 'app-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, RouterLink, RouterLinkActive],
  template: `
    <nav aria-label="Hauptnavigation">
      <a routerLink="/espressos" routerLinkActive="active" ariaCurrentWhenActive="page"
         [class.active]="extractions.isActive">
        <mat-icon svgIcon="local_cafe" />
        Espresso
      </a>
      <a routerLink="/handbrews" routerLinkActive="active" ariaCurrentWhenActive="page">
        <mat-icon svgIcon="water_drop" />
        Handbrew
      </a>
      <span hidden routerLink="/extractions" routerLinkActive #extractions="routerLinkActive"></span>
    </nav>
  `,
  styles: `
    :host {
      position: sticky;
      bottom: 0;
      z-index: 10;
      background: var(--cd-espresso);
    }

    nav {
      display: flex;
      justify-content: center;
      gap: 8px;
      max-width: 480px;
      height: calc(var(--cd-nav-height) + env(safe-area-inset-bottom));
      margin: 0 auto;
      padding: 8px 12px calc(8px + env(safe-area-inset-bottom));
    }

    a {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      border-radius: 16px;
      font-weight: 600;
      color: #dcbf9f;
      text-decoration: none;

      &.active {
        background: #4b2a1c;
        color: var(--cd-crema-light);
      }

      &:focus-visible {
        outline-color: var(--cd-crema-light);
      }
    }
  `,
})
export class AppNav {}
