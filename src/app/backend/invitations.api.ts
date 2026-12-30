import {HttpClient} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {InvitationTarget, NewInvitation} from '../models/invitation';
import {API_BASE_URL} from './api.config';

@Injectable({providedIn: 'root'})
export class InvitationsApi {
  private http = inject(HttpClient);
  private api = inject(API_BASE_URL);

  create({resource, entryId, pullId}: InvitationTarget): Promise<NewInvitation> {
    return firstValueFrom(
      this.http.post<NewInvitation>(
        `${this.api}/${resource}/${entryId}/pulls/${pullId}/invitation`,
        null,
      ),
    );
  }

  get(token: string): Promise<InvitationTarget> {
    return firstValueFrom(this.http.get<InvitationTarget>(`${this.api}/invitations/${token}`));
  }

  /** Schickt den Personen eine Push-Nachricht; liefert, wie viele erreicht wurden. */
  async notify(token: string, people: number[]): Promise<number> {
    const {reached} = await firstValueFrom(
      this.http.post<{reached: number}>(`${this.api}/invitations/${token}/notify`, {people}),
    );
    return reached;
  }
}
