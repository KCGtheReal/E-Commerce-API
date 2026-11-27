import type { CacheScope } from '../../contracts/firebase-api.js';

interface CacheEntry<T> {
  readonly scope: Exclude<CacheScope, 'all'>;
  readonly value: T;
  readonly expiresAt: number;
}

export interface CacheStats {
  readonly enabled: boolean;
  readonly entries: number;
  readonly maxEntries: number;
  readonly hits: number;
  readonly misses: number;
  readonly coalesced: number;
  readonly evictions: number;
  readonly invalidations: number;
}

export interface CacheFetchResult<T> {
  readonly value: T;
  readonly cached: boolean;
}

export class SingleflightTtlCache {
  private readonly store = new Map<string, CacheEntry<unknown>>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;
  private coalesced = 0;
  private evictions = 0;
  private invalidations = 0;

  constructor(maxEntries = 500) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  public getStats(): CacheStats {
    this.purgeExpired();
    return {
      enabled: this.maxEntries > 0,
      entries: this.store.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
      coalesced: this.coalesced,
      evictions: this.evictions,
      invalidations: this.invalidations,
    };
  }

  public get size(): number {
    this.purgeExpired();
    return this.store.size;
  }

  public async getOrFetch<T>(
    key: string,
    scope: Exclude<CacheScope, 'all'>,
    ttlSeconds: number,
    fetcher: () => Promise<T>,
    options: { fresh?: boolean } = {},
  ): Promise<CacheFetchResult<T>> {
    const now = Date.now();
    const bypassCache = options.fresh === true || ttlSeconds <= 0;

    if (!bypassCache) {
      const existing = this.store.get(key);
      if (existing) {
        if (existing.expiresAt > now) {
          // Promote to MRU position
          this.store.delete(key);
          this.store.set(key, existing);
          this.hits += 1;
          return { value: existing.value as T, cached: true };
        }
        this.store.delete(key);
      }
    }

    if (!options.fresh) {
      const activePromise = this.inflight.get(key);
      if (activePromise) {
        this.coalesced += 1;
        const value = (await activePromise) as T;
        return { value, cached: false };
      }
    }

    this.misses += 1;

    const work = (async (): Promise<T> => {
      const result = await fetcher();
      if (ttlSeconds > 0) {
        this.set(key, scope, result, ttlSeconds);
      }
      return result;
    })();

    if (!options.fresh) {
      this.inflight.set(key, work);
    }

    try {
      const value = await work;
      return { value, cached: false };
    } finally {
      if (!options.fresh && this.inflight.get(key) === work) {
        this.inflight.delete(key);
      }
    }
  }

  public set<T>(
    key: string,
    scope: Exclude<CacheScope, 'all'>,
    value: T,
    ttlSeconds: number,
  ): void {
    if (ttlSeconds <= 0) {
      return;
    }

    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      this.purgeExpired();
      while (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey === undefined) break;
        this.store.delete(oldestKey);
        this.evictions += 1;
      }
    }

    this.store.set(key, {
      scope,
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  public invalidate(scopes: readonly CacheScope[] = ['all']): number {
    if (scopes.length === 0 || scopes.includes('all')) {
      const cleared = this.store.size;
      this.store.clear();
      this.invalidations += cleared;
      return cleared;
    }

    const scopeSet = new Set<CacheScope>(scopes);
    // Derived caches depend on core catalog/settings scopes
    if (scopeSet.has('categories') || scopeSet.has('products') || scopeSet.has('settings')) {
      scopeSet.add('bootstrap');
      scopeSet.add('home');
    }

    let cleared = 0;
    for (const [key, entry] of this.store.entries()) {
      if (scopeSet.has(entry.scope)) {
        this.store.delete(key);
        cleared += 1;
      }
    }

    this.invalidations += cleared;
    return cleared;
  }

  private purgeExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.store.entries()) {
      if (entry.expiresAt <= now) {
        this.store.delete(key);
      }
    }
  }
}
