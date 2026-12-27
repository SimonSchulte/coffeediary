import {MaybeRating} from './rating';

export interface EspressoRecipe {
  gramms: number;
  ratio: number;
  grinder_setting: number;
  runtime: number;
}

export interface Espresso extends EspressoRecipe {
  id: number;
  name: string;
  vendor: string;
  archived?: boolean;
  created_at?: string;
  espresso_pulls?: EspressoPull[];
}

export interface EspressoPull extends MaybeRating {
  id: number;
  espresso_id: number;
  created_at: string;
  runtime: number;
  output: number;
  grinder_setting: number;
  gramms: number;
}

export type NewEspressoInput = Omit<Espresso, 'id' | 'created_at' | 'espresso_pulls'>;

export type NewEspressoPullInput = Omit<EspressoPull, 'id' | 'created_at'>;
