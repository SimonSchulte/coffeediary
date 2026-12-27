import {Coffee} from './coffee';
import {Rated} from './rating';

/** Bei der AeroPress immer gleich, deshalb kein Eingabefeld und keine Spalte in der Datenbank. */
export const AEROPRESS_WATER_ML = 200;

export interface Aeropress extends Coffee {
  id: number;
  archived?: boolean;
  created_at?: string;
  aeropress_pulls?: AeropressPull[];
}

export interface AeropressPull extends Rated {
  id: number;
  aeropress_id: number;
  created_at: string;
  beans_g: number;
  grinder_setting: number;
  /** Blooming in Minuten, 0 = ohne. */
  bloom_min: number;
}

export type NewAeropressPullInput = Omit<AeropressPull, 'id' | 'created_at'>;
