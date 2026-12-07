/** Squad status of a player (field `squad` in Strapi). */
export type PlayerStatus = 'Kader' | 'Aktiv' | 'Ehemalig';

export interface Player {
  /** Strapi documentId, unique also for players with the same name. */
  id: string;
  firstName: string;
  lastName: string;
  position: string;
  squad: PlayerStatus;
  memberSinceYear: number | null;
  /** Last year in the club (former players). */
  leftYear: number | null;
  imageUrl: string | null;
  games: number;
  goals: number;
}

/** Most games first, alphabetically (last, then first name) when equal. */
export function byGamesThenName(a: Player, b: Player): number {
  return (
    b.games - a.games ||
    a.lastName.localeCompare(b.lastName, 'de', { sensitivity: 'base' }) ||
    a.firstName.localeCompare(b.firstName, 'de', { sensitivity: 'base' })
  );
}
