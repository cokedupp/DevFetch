"use strict";

/**
 * Small LRU cache with a fresh window (ttl) and a stale window.
 *
 *   age < ttl               -> fresh  (serve it)
 *   ttl <= age < ttl+stale  -> stale  (only serve if upstream fails)
 *   older                   -> gone
 *
 * Map keeps insertion order, so re-inserting on read gives LRU for free.
 * Expired entries are swept every SWEEP_EVERY writes instead of on every
 * write (the old version scanned the whole map each time).
 */
const SWEEP_EVERY = 128;

class TtlCache {
    constructor({ ttlMs, staleMs = 0, max = 1000, now = Date.now }) {
        this.ttlMs = ttlMs;
        this.staleMs = staleMs;
        this.max = max;
        this.now = now;
        this.map = new Map();
        this.writes = 0;
    }

    get size() {
        return this.map.size;
    }

    /** @returns {{ value: any, fresh: boolean } | null} */
    get(key) {
        const entry = this.map.get(key);
        if (!entry) return null;

        const age = this.now() - entry.stored;

        if (age >= this.ttlMs + this.staleMs) {
            this.map.delete(key);
            return null;
        }

        this.map.delete(key);
        this.map.set(key, entry);

        return { value: entry.value, fresh: age < this.ttlMs };
    }

    set(key, value) {
        if (this.ttlMs <= 0) return;

        this.writes++;
        if (this.writes % SWEEP_EVERY === 0) this.sweep();

        this.map.delete(key);

        while (this.map.size >= this.max) {
            const oldest = this.map.keys().next().value;
            if (oldest === undefined) break;
            this.map.delete(oldest);
        }

        this.map.set(key, { value, stored: this.now() });
    }

    sweep() {
        const limit = this.ttlMs + this.staleMs;
        const now = this.now();

        for (const [key, entry] of this.map) {
            if (now - entry.stored >= limit) this.map.delete(key);
        }
    }

    clear() {
        this.map.clear();
    }
}

module.exports = { TtlCache };
