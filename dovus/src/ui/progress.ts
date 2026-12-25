import { readTournament, type Tournament } from '../game/tournament';

/** Oyuncunun telefonda saklanan ilerlemesi. */
export interface Progress {
  /** Süren veya kazanılmış son turnuva. */
  tournament: Tournament | null;
}

const KEY = 'alti-guc-turnuva';

export function readProgress(text: string | null): Progress {
  try {
    return { tournament: readTournament(JSON.parse(text ?? 'null')) };
  } catch {
    return { tournament: null };
  }
}

// Gizli sekmede kayıt tutulamayabilir; turnuva o açılış boyunca sürer.
export function loadProgress(): Progress {
  try {
    return readProgress(localStorage.getItem(KEY));
  } catch {
    return { tournament: null };
  }
}

export function saveProgress({ tournament }: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(tournament));
  } catch {
    // Kaydedilemedi.
  }
}
