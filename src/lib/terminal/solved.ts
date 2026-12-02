/**
 * Challenges solved since the page loaded. The terminal history keeps old
 * views on screen, so they need to hear about a flag accepted elsewhere.
 */
const solvedIds = new Set<string>();
const listeners = new Set<() => void>();

export const isSolvedNow = (challengeId: string) => solvedIds.has(challengeId);

export function markSolved(challengeId: string) {
  solvedIds.add(challengeId);
  listeners.forEach((listener) => listener());
}

export function subscribeSolved(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
