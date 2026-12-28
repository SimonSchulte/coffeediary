export type PullResource = 'espressos' | 'handbrews' | 'aeropresses';

/** Der Bezug, zu dem ein Einladungslink führt. */
export interface InvitationTarget {
  resource: PullResource;
  entryId: number;
  pullId: number;
}

/** Jemand, den eine Push-Nachricht erreicht. */
export interface Invitee {
  id: number;
  name: string;
}

export interface NewInvitation {
  token: string;
  /** Der Link schaltet 24 Stunden lang auch Leute ohne Zugang frei. */
  grantsAccess: boolean;
  people: Invitee[];
}

export function invitationPath(token: string): string {
  return `/einladung/${token}`;
}

/** Token aus einem Pfad wie `/einladung/<token>`, sonst `null`. */
export function invitationToken(path: string): string | null {
  return path.match(/^\/einladung\/([\w-]+)/)?.[1] ?? null;
}
