import {Coffee} from './coffee';
import {Rated} from './rating';

export interface Handbrew extends Coffee {
  id: number;
  archived?: boolean;
  created_at?: string;
  handbrew_pulls?: HandbrewPull[];
}

export interface HandbrewPull extends Rated {
  id: number;
  handbrew_id: number;
  created_at: string;
  grinder_setting: number;
  beans_g: number;
  infusions: number;
  infusion_ml: number;
  /** Wassermenge insgesamt. */
  output_ml: number;
}

export type NewHandbrewPullInput = Omit<HandbrewPull, 'id' | 'created_at'>;
