import {HttpClient} from '@angular/common/http';
import {inject, Injectable, signal} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {API_BASE_URL} from '../backend/api.config';
import {SnackBarService} from './snack-bar.service';

/** Merkt sich, wer Push auf diesem Gerät eingeschaltet hat: Das Abo gehört dem Browser, nicht der Person. */
const OWNER_KEY = 'push-owner';

/** Push-Nachrichten auf diesem Gerät; verschickt werden sie vom Worker, angezeigt von `public/sw.js`. */
@Injectable({providedIn: 'root'})
export class PushService {
  private readonly http = inject(HttpClient);
  private readonly url = `${inject(API_BASE_URL)}/push`;
  private readonly snackBar = inject(SnackBarService);

  private readonly owner = signal(readOwner());
  readonly busy = signal(false);

  isOn(email: string | undefined): boolean {
    return this.owner() !== null && this.owner() === email && permission() === 'granted';
  }

  async enable(email: string): Promise<void> {
    if (this.busy()) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      this.snackBar.open(
        isAppleMobile()
          ? 'Leg die App zuerst über „Teilen“ auf den Home-Bildschirm und öffne sie dort.'
          : 'Dieser Browser kann keine Benachrichtigungen.',
      );
      return;
    }
    this.busy.set(true);
    try {
      // Zuerst fragen: Safari erlaubt das nur direkt nach dem Antippen.
      if ((await Notification.requestPermission()) !== 'granted') {
        this.snackBar.open('Benachrichtigungen sind für diese App im Browser nicht erlaubt.');
        return;
      }
      const {publicKey} = await firstValueFrom(this.http.get<{publicKey: string}>(this.url));
      await navigator.serviceWorker.register('/sw.js');
      const {pushManager} = await navigator.serviceWorker.ready;
      // Ein altes Abo kann zu einem anderen Schlüssel gehören.
      await (await pushManager.getSubscription())?.unsubscribe();
      const subscription = await pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey,
      });
      const {endpoint, keys} = subscription.toJSON();
      await firstValueFrom(this.http.put(this.url, {endpoint, keys}));
      this.setOwner(email);
      this.snackBar.open('Benachrichtigungen sind an');
    } catch {
      this.snackBar.open('Hat nicht geklappt. Bitte noch mal versuchen.');
    } finally {
      this.busy.set(false);
    }
  }

  /** Auch ohne Verbindung ist danach Ruhe: Ohne Abo im Browser kommt nichts mehr an. */
  async disable(): Promise<void> {
    if (this.owner() === null) return;
    const registration = await navigator.serviceWorker?.getRegistration();
    const subscription = await registration?.pushManager?.getSubscription();
    this.setOwner(null);
    if (!subscription) return;
    await subscription.unsubscribe();
    const body = {endpoint: subscription.endpoint};
    await firstValueFrom(this.http.delete(this.url, {body})).catch(() => undefined);
  }

  private setOwner(email: string | null): void {
    if (email === null) localStorage.removeItem(OWNER_KEY);
    else localStorage.setItem(OWNER_KEY, email);
    this.owner.set(email);
  }
}

function readOwner(): string | null {
  try {
    return localStorage.getItem(OWNER_KEY);
  } catch {
    return null;
  }
}

function permission(): NotificationPermission {
  return 'Notification' in window ? Notification.permission : 'denied';
}

function isAppleMobile(): boolean {
  return /iPhone|iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}
