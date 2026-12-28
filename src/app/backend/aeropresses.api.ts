import {HttpClient} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {Aeropress, AeropressPull, NewAeropressPullInput} from '../models/aeropress';
import {PullRating, Scores} from '../models/rating';
import {API_BASE_URL} from './api.config';

@Injectable({providedIn: 'root'})
export class AeropressesApi {
  private http = inject(HttpClient);
  private url = `${inject(API_BASE_URL)}/aeropresses`;

  getAll(): Promise<Aeropress[]> {
    return firstValueFrom(this.http.get<Aeropress[]>(this.url, {params: {archived: 0}}));
  }

  getArchived(): Promise<Aeropress[]> {
    return firstValueFrom(this.http.get<Aeropress[]>(this.url, {params: {archived: 1}}));
  }

  async setArchived(id: number, archived: boolean): Promise<void> {
    await firstValueFrom(this.http.patch(`${this.url}/${id}`, {archived}));
  }

  getById(id: number): Promise<Aeropress> {
    return firstValueFrom(this.http.get<Aeropress>(`${this.url}/${id}`));
  }

  delete(id: number): Promise<Aeropress[]> {
    return firstValueFrom(this.http.delete<Aeropress[]>(`${this.url}/${id}`));
  }

  createAeropressPull(pull: NewAeropressPullInput): Promise<AeropressPull[]> {
    return firstValueFrom(
      this.http.post<AeropressPull[]>(`${this.url}/${pull.aeropress_id}/pulls`, pull),
    );
  }

  getAllPulls(aeropress_id: number): Promise<AeropressPull[]> {
    return firstValueFrom(this.http.get<AeropressPull[]>(`${this.url}/${aeropress_id}/pulls`));
  }

  /** Korrigiert die Werte eines Eintrags; Datum und Noten bleiben. */
  async updatePull(pull: AeropressPull, values: NewAeropressPullInput): Promise<AeropressPull> {
    const saved = await firstValueFrom(
      this.http.patch<AeropressPull>(`${this.url}/${pull.aeropress_id}/pulls/${pull.id}`, values),
    );
    return {...pull, ...saved};
  }

  /** Speichert die Noten der angemeldeten Person; liefert den Bezug mit den Noten aller Personen. */
  async ratePull(pull: AeropressPull, scores: Scores): Promise<AeropressPull> {
    const ratings = await firstValueFrom(
      this.http.put<PullRating[]>(
        `${this.url}/${pull.aeropress_id}/pulls/${pull.id}/rating`,
        scores,
      ),
    );
    return {...pull, ratings};
  }
}
