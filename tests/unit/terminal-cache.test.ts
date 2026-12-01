import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchCached, invalidateCache } from "@/lib/terminal/cache";

const URL = "/api/test";
const respond = (data: unknown, ok = true) =>
  ({ ok, json: async () => data }) as Response;

/** A fetch whose responses are released by hand, in any order. */
function manualFetch() {
  const release: ((response: Response) => void)[] = [];
  const mock = vi.fn(
    () => new Promise<Response>((resolve) => release.push(resolve)),
  );
  vi.stubGlobal("fetch", mock);
  return { mock, release };
}

beforeEach(() => invalidateCache(URL));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("fetchCached", () => {
  it("shares one request between simultaneous callers", async () => {
    const { mock, release } = manualFetch();
    const calls = Array.from({ length: 80 }, () => fetchCached(URL));
    release[0](respond("data"));
    expect(new Set(await Promise.all(calls))).toEqual(new Set(["data"]));
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("reuses the answer until it expires", async () => {
    vi.useFakeTimers();
    const mock = vi.fn(async () => respond("data"));
    vi.stubGlobal("fetch", mock);
    await fetchCached(URL);
    await fetchCached(URL);
    expect(mock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_001);
    await fetchCached(URL);
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it("asks again after a failure", async () => {
    const mock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(respond(null, false))
      .mockResolvedValueOnce(respond("data"));
    vi.stubGlobal("fetch", mock);
    await expect(fetchCached(URL)).rejects.toThrow("Failed to fetch");
    await expect(fetchCached(URL)).rejects.toThrow("API request failed");
    expect(await fetchCached(URL)).toBe("data");
  });

  it("does not answer with data requested before an invalidation", async () => {
    const { mock, release } = manualFetch();
    const before = fetchCached(URL);
    invalidateCache(URL);
    const after = fetchCached(URL);
    expect(mock).toHaveBeenCalledTimes(2);
    release[1](respond("new"));
    expect(await after).toBe("new");
    release[0](respond("old"));
    expect(await before).toBe("old");
    expect(await fetchCached(URL)).toBe("new");
  });

  it("always sends a new request on a manual refresh", async () => {
    const { mock, release } = manualFetch();
    const first = fetchCached(URL);
    const forced = fetchCached(URL, true);
    expect(mock).toHaveBeenCalledTimes(2);
    release[1](respond("new"));
    release[0](respond("old"));
    await Promise.all([first, forced]);
    expect(await fetchCached(URL)).toBe("new");
  });
});
