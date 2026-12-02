const CACHE_TTL_MS = 10_000; // same order of magnitude as server cache

interface CacheEntry {
  data: unknown;
  expiry: number;
}

export const apiCache: Record<string, CacheEntry> = {};

// Requests on their way. Every view in the terminal history asks for its data
// when the terminal is shown again; they all share one request per URL.
const inFlight = new Map<string, Promise<unknown>>();

async function load(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("API request failed");
  return res.json();
}

export async function fetchCached(
  url: string,
  force = false,
): Promise<unknown> {
  const cached = apiCache[url];
  if (!force && cached && cached.expiry > Date.now()) return cached.data;

  const pending = inFlight.get(url);
  if (!force && pending) return pending;

  const request = load(url);
  inFlight.set(url, request);
  // Dropped if the data was invalidated or refreshed in the meantime.
  const isCurrent = () => inFlight.get(url) === request;
  try {
    const data = await request;
    if (isCurrent())
      apiCache[url] = { data, expiry: Date.now() + CACHE_TTL_MS };
    return data;
  } finally {
    if (isCurrent()) inFlight.delete(url);
  }
}

export function invalidateCache(url: string) {
  delete apiCache[url];
  inFlight.delete(url);
}
