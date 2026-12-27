import {HttpClient} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {firstValueFrom} from 'rxjs';
import {Coffee, CoffeeEntries, CoffeeInput} from '../models/coffee';
import {API_BASE_URL} from './api.config';

/** Der geteilte Kaffee: Name, Rösterei und für welche Zubereitungen es ihn gibt. */
@Injectable({providedIn: 'root'})
export class CoffeesApi {
  private http = inject(HttpClient);
  private url = `${inject(API_BASE_URL)}/coffees`;

  /** Alle Kaffees nach Name, auch wenn sie überall archiviert sind. */
  getAll(): Promise<Coffee[]> {
    return firstValueFrom(this.http.get<Coffee[]>(this.url));
  }

  /** Gibt es die Bohne schon bei einer anderen Zubereitung, verbindet der Server beide. */
  create(coffee: CoffeeInput): Promise<CoffeeEntries> {
    return firstValueFrom(this.http.post<CoffeeEntries>(this.url, coffee));
  }

  update(id: number, coffee: CoffeeInput): Promise<CoffeeEntries> {
    return firstValueFrom(this.http.patch<CoffeeEntries>(`${this.url}/${id}`, coffee));
  }
}
