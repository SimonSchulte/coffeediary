import {Location} from '@angular/common';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {computed, inject, Injectable, Injector, signal} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {API_BASE_URL} from '../backend/api.config';
import {invitationToken} from '../models/invitation';
import {PushService} from './push.service';

export interface User {
  email: string;
  name: string | null;
  picture: string | null;
  role: 'admin' | 'member';
}

/** Minimaler Ausschnitt der Google-Identity-Services-API (Script lädt erst der Login-Screen). */
interface GoogleIdentity {
  accounts: {
    id: {
      initialize(config: {
        client_id: string;
        callback: (response: {credential: string}) => void;
        auto_select?: boolean;
      }): void;
      renderButton(parent: HTMLElement, options: Record<string, unknown>): void;
      disableAutoSelect(): void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

/**
 * Login per Google: Das Google-ID-Token wird an den Worker geschickt, der die E-Mail gegen die Allow-List
 * prüft und ein Session-Cookie setzt.
 */
@Injectable({providedIn: 'root'})
export class AuthService {
  private http = inject(HttpClient);
  private api = inject(API_BASE_URL);
  private injector = inject(Injector);
  private location = inject(Location);

  readonly user = signal<User | null>(null);
  readonly loggedIn = computed(() => this.user() !== null);
  /** Blendet nur die Oberfläche ein; durchgesetzt wird die Rolle im Worker. */
  readonly isAdmin = computed(() => this.user()?.role === 'admin');
  readonly error = signal<string | null>(null);

  /** Token des Einladungslinks, über den die App geöffnet wurde; kann neue Leute freischalten. */
  invitation(): string | null {
    return invitationToken(this.location.path());
  }

  private readonly session = signal<'checking' | 'offline' | 'checked'>('checking');
  /** `checking` verhindert ein Aufblitzen des Login-Screens, `offline` heißt: Session unbekannt. */
  readonly status = computed(() => {
    const session = this.session();
    if (session !== 'checked') return session;
    return this.loggedIn() ? 'loggedIn' : 'loggedOut';
  });

  private initialized?: Promise<GoogleIdentity>;

  constructor() {
    // Erst nach der Konstruktion anfragen: der authInterceptor injiziert diesen Service selbst.
    queueMicrotask(() => this.checkSession());
  }

  async checkSession(): Promise<void> {
    this.session.set('checking');
    try {
      this.user.set(await firstValueFrom(this.http.get<User>(`${this.api}/me`)));
      this.session.set('checked');
    } catch (error: unknown) {
      // Nur 401/403 heißt „nicht angemeldet“ – alles andere ist ein Netz- oder Serverproblem.
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      this.session.set(status === 401 || status === 403 ? 'checked' : 'offline');
    }
  }

  async renderGoogleButton(parent: HTMLElement): Promise<void> {
    const google = await this.initGoogle();
    google.accounts.id.renderButton(parent, {
      type: 'standard',
      theme: 'filled_black',
      size: 'large',
      shape: 'pill',
      text: 'signin_with',
      locale: 'de',
    });
  }

  async signOut(): Promise<void> {
    await this.injector.get(PushService).disable().catch(() => undefined);
    await firstValueFrom(this.http.post(`${this.api}/auth/logout`, null)).catch(() => undefined);
    window.google?.accounts.id.disableAutoSelect();
    this.user.set(null);
  }

  /** Vom Interceptor aufgerufen, wenn die API mit 401 antwortet (Session abgelaufen). */
  sessionExpired(): void {
    this.user.set(null);
  }

  private initGoogle(): Promise<GoogleIdentity> {
    this.initialized ??= Promise.all([
      firstValueFrom(this.http.get<{googleClientId: string}>(`${this.api}/auth/config`)),
      loadGoogleScript(),
    ]).then(([config, google]) => {
      google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: ({credential}) => this.loginWithIdToken(credential),
      });
      return google;
    });
    return this.initialized;
  }

  private async loginWithIdToken(idToken: string): Promise<void> {
    this.error.set(null);
    const invitation = this.invitation();
    try {
      const {user} = await firstValueFrom(
        this.http.post<{user: User}>(`${this.api}/auth/google`, {idToken, invitation}),
      );
      this.user.set(user);
    } catch (error: unknown) {
      const status = (error as {status?: number}).status;
      this.error.set(
        status === 403
          ? invitation
            ? 'Diese Einladung schaltet dich nicht frei, vielleicht ist sie abgelaufen. Frag nach einem neuen Link.'
            : 'Für diese E-Mail-Adresse ist kein Zugang freigeschaltet.'
          : 'Anmeldung fehlgeschlagen. Bitte erneut versuchen.',
      );
    }
  }
}

function loadGoogleScript(): Promise<GoogleIdentity> {
  return new Promise((resolve, reject) => {
    if (window.google) return resolve(window.google);
    const fail = () => reject(new Error('Google-Login konnte nicht geladen werden'));
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => (window.google ? resolve(window.google) : fail());
    script.onerror = fail;
    document.head.append(script);
  });
}
