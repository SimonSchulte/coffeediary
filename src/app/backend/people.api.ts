import {HttpClient} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {NewPersonInput, Person} from '../models/person';
import {API_BASE_URL} from './api.config';

/** Zugänge verwalten; der Worker lässt das nur für Admins zu. */
@Injectable({providedIn: 'root'})
export class PeopleApi {
  private http = inject(HttpClient);
  private url = `${inject(API_BASE_URL)}/users`;

  getAll(): Promise<Person[]> {
    return firstValueFrom(this.http.get<Person[]>(this.url));
  }

  invite(person: NewPersonInput): Promise<Person> {
    return firstValueFrom(this.http.post<Person>(this.url, person));
  }

  update(email: string, changes: Partial<Omit<Person, 'email'>>): Promise<Person> {
    return firstValueFrom(this.http.patch<Person>(this.url, {...changes, email}));
  }
}
