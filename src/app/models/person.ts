/** Jemand mit (aktuellem oder früherem) Zugang zur App. */
export interface Person {
  email: string;
  name: string | null;
  role: 'admin' | 'member';
  active: boolean;
}

export type NewPersonInput = Omit<Person, 'active'>;
