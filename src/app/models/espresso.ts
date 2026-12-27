import {Coffee} from './coffee';
import {Rated} from './rating';

export interface EspressoRecipe {
  gramms: number;
  ratio: number;
  grinder_setting: number;
  runtime: number;
}

export interface Espresso extends EspressoRecipe, Coffee {
  id: number;
  archived?: boolean;
  created_at?: string;
  espresso_pulls?: EspressoPull[];
}

export interface EspressoPull extends Rated {
  id: number;
  espresso_id: number;
  created_at: string;
  runtime: number;
  output: number;
  grinder_setting: number;
  gramms: number;
}

export type NewEspressoPullInput = Omit<EspressoPull, 'id' | 'created_at'>;
