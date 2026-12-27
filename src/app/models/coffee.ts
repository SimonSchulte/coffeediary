import type {Aeropress} from './aeropress';
import type {Espresso, EspressoRecipe} from './espresso';
import type {Handbrew} from './handbrew';

export type BrewMethod = 'espresso' | 'handbrew' | 'aeropress';

export const BREW_METHODS: {key: BrewMethod; label: string}[] = [
  {key: 'espresso', label: 'Espresso'},
  {key: 'handbrew', label: 'Handbrew'},
  {key: 'aeropress', label: 'AeroPress'},
];

/** Was sich alle Zubereitungen einer Bohne teilen. Steckt in jedem Listeneintrag. */
export interface Coffee {
  coffee_id: number;
  name: string;
  vendor: string;
  /** Zubereitungen, für die es diesen Kaffee schon gibt (auch archivierte). */
  methods: BrewMethod[];
}

export interface CoffeeInput {
  name: string;
  vendor: string;
  methods: BrewMethod[];
  espresso: EspressoRecipe | null;
}

/** Antwort nach dem Speichern: der Eintrag je Zubereitung, `null` wo es keinen gibt. */
export interface CoffeeEntries {
  espresso: Espresso | null;
  handbrew: Handbrew | null;
  aeropress: Aeropress | null;
}
