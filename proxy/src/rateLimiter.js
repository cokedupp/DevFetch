"use strict";

/**
 * Fixed-window rate limiter.
 *
 * Differences from the original:
 *  - When full it evicts the oldest bucket instead of returning 503 to
 *    everybody (a flood of fake IPs could otherwise lock out real users).
 *  - Sweeps on a timer-free schedule (at most once per window).
 *  - `consume()` is separate from the Express glue so it is unit testable.
 */
class RateLimiter {
    constructor({ limit, windowMs, maxEntries = 10_000, now = Date.now }) {
        this.limit = limit;
        this.windowMs = windowMs;
        this.maxEntries = maxEntries;
        this.now = now;
        this.buckets = new Map();
        this.lastSweep = now();
    }

    consume(identity) {
        const now = this.now();

        if (now - this.lastSweep >= this.windowMs) this.sweep(now);

        let bucket = this.buckets.get(identity);

        if (!bucket || now - bucket.start >= this.windowMs) {
            if (!bucket && this.buckets.size >= this.maxEntries) {
                const oldest = this.buckets.keys().next().value;
                if (oldest !== undefined) this.buckets.delete(oldest);
            }

            // delete first so the Map order stays "oldest window first"
            this.buckets.delete(identity);
            bucket = { start: now, count: 0 };
            this.buckets.set(identity, bucket);
        }

        bucket.count++;

        return {
            allowed: bucket.count <= this.limit,
            limit: this.limit,
            remaining: Math.max(0, this.limit - bucket.count),
            resetSeconds: Math.max(
                1,
                Math.ceil((bucket.start + this.windowMs - now) / 1000)
            )
        };
    }

    sweep(now = this.now()) {
        this.lastSweep = now;

        for (const [key, bucket] of this.buckets) {
            if (now - bucket.start >= this.windowMs) this.buckets.delete(key);
        }
    }
}

module.exports = { RateLimiter };
