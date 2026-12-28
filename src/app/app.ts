import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {MatButtonModule} from '@angular/material/button';
import {MatIconModule} from '@angular/material/icon';
import {RouterOutlet} from '@angular/router';
import {AuthService} from './services/auth.service';
import {AppNav} from './ui/app-nav.component';
import {AppToolbar} from './ui/app-toolbar.component';
import {Glass} from './ui/glass.component';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, MatButtonModule, MatIconModule, AppToolbar, AppNav, Glass],
  template: `
    <app-toolbar />
    <main>
      @switch (auth.status()) {
        @case ('checking') {
          <div class="gate" role="status" aria-label="Lädt">
            <cd-glass [amount]="36" />
          </div>
        }
        @case ('offline') {
          <div class="cd-state gate" role="alert">
            <mat-icon svgIcon="cloud_off" />
            <h2>Keine Verbindung</h2>
            <p>Der Server ist gerade nicht erreichbar. Deine Einträge sind sicher gespeichert.</p>
            <button matButton="filled" (click)="auth.checkSession()">Erneut versuchen</button>
          </div>
        }
        @case ('loggedOut') {
          <div class="gate">
            <cd-glass [amount]="36" />
            @if (auth.invitation()) {
              <h1>Du bist zum Verkosten eingeladen</h1>
              <p>Melde dich mit deinem Google-Konto an, um den Kaffee anzusehen und zu bewerten.</p>
            } @else {
              <h1>Was war noch mal der Mahlgrad?</h1>
              <p>Coffee Diary ist ein Tagebuch für Espresso-, Handbrew- und AeroPress-Rezepte. Melde dich an, um deine Rezepte und Bezüge zu sehen.</p>
            }
            <div #googleButton class="google"></div>
            @if (auth.error() ?? buttonError(); as error) {
              <p class="error" role="alert">{{ error }}</p>
            }
            @if (!auth.invitation()) {
              <p class="contact">Zugang gewünscht? notenspicker[at]gmail.com</p>
            }
            <p class="legal">
              <a href="/datenschutz">Datenschutz</a>
              <a href="/nutzungsbedingungen">Nutzungsbedingungen</a>
            </p>
          </div>
        }
        @case ('loggedIn') {
          <router-outlet />
        }
      }
    </main>
    @if (auth.loggedIn()) {
      <app-nav />
    }
  `,
  styleUrl: './app.scss',
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly buttonError = signal<string | null>(null);
  private readonly googleButton = viewChild<ElementRef<HTMLElement>>('googleButton');

  constructor() {
    effect(() => {
      const el = this.googleButton()?.nativeElement;
      if (el) {
        this.auth
          .renderGoogleButton(el)
          .catch(() =>
            this.buttonError.set('Google-Login konnte nicht geladen werden. Bitte Seite neu laden.'),
          );
      }
    });
  }
}
