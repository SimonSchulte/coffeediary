import {inject, Injectable} from '@angular/core';
import {SnackBarService} from './snack-bar.service';

/** Teilt einen Link über das Teilen-Menü des Geräts, sonst über die Zwischenablage. */
@Injectable({providedIn: 'root'})
export class ShareService {
  private readonly snackBar = inject(SnackBarService);

  async share(url: string, title = 'Coffee Diary'): Promise<void> {
    try {
      if (navigator.share) await navigator.share({title, url});
      else {
        await navigator.clipboard.writeText(url);
        this.snackBar.open('Link kopiert');
      }
    } catch (error: unknown) {
      const cancelled = error instanceof DOMException && error.name === 'AbortError';
      if (!cancelled) this.snackBar.open(`Teilen geht hier nicht. Der Link: ${url}`);
    }
  }
}
