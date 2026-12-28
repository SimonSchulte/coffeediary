import {HttpClient} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {Handbrew, HandbrewPull, NewHandbrewPullInput} from '../models/handbrew';
import {PullRating, Scores} from '../models/rating';
import {API_BASE_URL} from './api.config';

@Injectable({providedIn: 'root'})
export class HandbrewsApi {
  private http = inject(HttpClient);
  private url = `${inject(API_BASE_URL)}/handbrews`;

  getAll(): Promise<Handbrew[]> {
    return firstValueFrom(this.http.get<Handbrew[]>(this.url, {params: {archived: 0}}));
  }

  getArchived(): Promise<Handbrew[]> {
    return firstValueFrom(this.http.get<Handbrew[]>(this.url, {params: {archived: 1}}));
  }

  async setArchived(id: number, archived: boolean): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.url}/${id}`, {archived}));
  }

  getById(id: number): Promise<Handbrew> {
    return firstValueFrom(this.http.get<Handbrew>(`${this.url}/${id}`));
  }

  delete(id: number): Promise<Handbrew[]> {
    return firstValueFrom(this.http.delete<Handbrew[]>(`${this.url}/${id}`));
  }

  createHandbrewPull(pull: NewHandbrewPullInput): Promise<HandbrewPull[]> {
    return firstValueFrom(
      this.http.post<HandbrewPull[]>(`${this.url}/${pull.handbrew_id}/pulls`, pull),
    );
  }

  getAllPulls(handbrew_id: number): Promise<HandbrewPull[]> {
    return firstValueFrom(this.http.get<HandbrewPull[]>(`${this.url}/${handbrew_id}/pulls`));
  }

  /** Korrigiert die Werte eines Eintrags; Datum und Noten bleiben. */
  async updatePull(pull: HandbrewPull, values: NewHandbrewPullInput): Promise<HandbrewPull> {
    const saved = await firstValueFrom(
      this.http.patch<HandbrewPull>(`${this.url}/${pull.handbrew_id}/pulls/${pull.id}`, values),
    );
    return {...pull, ...saved};
  }

  /** Speichert die Noten der angemeldeten Person; liefert den Bezug mit den Noten aller Personen. */
  async ratePull(pull: HandbrewPull, scores: Scores): Promise<HandbrewPull> {
    const ratings = await firstValueFrom(
      this.http.put<PullRating[]>(
        `${this.url}/${pull.handbrew_id}/pulls/${pull.id}/rating`,
        scores,
      ),
    );
    return {...pull, ratings};
  }
}
