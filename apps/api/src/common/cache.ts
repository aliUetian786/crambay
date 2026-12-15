/**
 * Small in-memory cache for data that is read far more often than it changes (catalog lists,
 * settings, public feeds). Three ideas combined:
 *  - TTL: an entry is served until it is `ttlMs` old, so staleness is bounded.
 *  - LRU bound: at most `max` entries, the least recently used one is dropped first.
 *  - Single-flight: concurrent misses for the same key share ONE loader call (no thundering herd
 *    when a page fires several identical requests at once, or right after a cold start).
 *
 * It is per process. On serverless every warm instance has its own copy, which is fine for data
 * where a few seconds of staleness is acceptable. Never use it for authorisation decisions.
 */
export class TtlCache<V> {
  private readonly entries = new Map<string, { value: V; expires: number }>();
  private readonly inflight = new Map<string, Promise<V>>();

  constructor(
    private readonly ttlMs: number,
    private readonly max = 200,
  ) {}

  async get(key: string, load: () => Promise<V>): Promise<V> {
    const hit = this.entries.get(key);
    if (hit && hit.expires > Date.now()) {
      // refresh LRU position
      this.entries.delete(key);
      this.entries.set(key, hit);
      return hit.value;
    }
    const pending = this.inflight.get(key);
    if (pending) return pending;

    const p = load()
      .then((value) => {
        this.entries.delete(key);
        this.entries.set(key, { value, expires: Date.now() + this.ttlMs });
        if (this.entries.size > this.max) this.entries.delete(this.entries.keys().next().value as string);
        return value;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  /** Drop one key, or everything when no key is given. Call after the underlying data changes. */
  invalidate(key?: string) {
    if (key === undefined) this.entries.clear();
    else this.entries.delete(key);
  }
}

/**
 * Coalesce concurrent identical calls without keeping any result afterwards: while a call for `key`
 * is in flight, others get the same promise; once it settles the next call hits the source again.
 * Safe for freshness-critical reads (e.g. the per-request user lookup).
 */
export class SingleFlight<V> {
  private readonly inflight = new Map<string, Promise<V>>();

  run(key: string, load: () => Promise<V>): Promise<V> {
    const existing = this.inflight.get(key);
    if (existing) return existing;
    const p = load().finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }
}
