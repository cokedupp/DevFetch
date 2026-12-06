"use strict";

const { E } = require("./errors");

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Talks to Roblox. Handles caching, de-duplication of identical in-flight
 * requests, timeouts, a bounded retry for transient failures, and serving
 * stale data when Roblox is down.
 */
function createRobloxClient({
    cache,
    timeoutMs,
    retries,
    version,
    fetchImpl = globalThis.fetch,
    sleep = defaultSleep
}) {
    const inflight = new Map();

    function classify(error) {
        if (error.name === "TimeoutError" || error.name === "AbortError") {
            return E.timeout();
        }

        return E.unavailable();
    }

    async function attempt(url, { method, body, notFoundOn400 }) {
        let response;

        try {
            response = await fetchImpl(url, {
                method,
                headers: {
                    "User-Agent": `DevFetch/${version}`,
                    Accept: "application/json",
                    ...(body ? { "Content-Type": "application/json" } : {})
                },
                body: body ? JSON.stringify(body) : undefined,
                signal: AbortSignal.timeout(timeoutMs)
            });
        } catch (error) {
            throw classify(error);
        }

        if (response.status === 404) throw E.notFound();
        if (response.status === 400 && notFoundOn400) throw E.notFound();
        if (response.status === 429) throw E.upstreamRateLimited();
        if (response.status >= 500) throw E.unavailable();
        if (!response.ok) throw E.upstream(response.status);

        try {
            return await response.json();
        } catch {
            throw E.upstreamInvalidJson();
        }
    }

    const retryable = (error) =>
        error.code === "UPSTREAM_TIMEOUT" ||
        error.code === "UPSTREAM_UNAVAILABLE" ||
        error.code === "UPSTREAM_RATE_LIMITED";

    async function fetchWithRetry(url, options) {
        let lastError;

        for (let i = 0; i <= retries; i++) {
            try {
                return await attempt(url, options);
            } catch (error) {
                lastError = error;

                if (!retryable(error) || i === retries) break;

                // 250ms, 500ms, 1s ... plus a little jitter
                await sleep(250 * 2 ** i + Math.floor(Math.random() * 100));
            }
        }

        throw lastError;
    }

    /**
     * @param {string} url
     * @param {{ method?: string, body?: object, notFoundOn400?: boolean, cacheKey?: string,
     *           ctx?: { cache?: string } }} [options]
     */
    async function request(url, options = {}) {
        const { method = "GET", body, notFoundOn400 = false, ctx = {}, cacheKey } = options;
        const key = cacheKey || `${method} ${url} ${body ? JSON.stringify(body) : ""}`;

        const hit = cache.get(key);

        if (hit && hit.fresh) {
            ctx.cache = "HIT";
            return hit.value;
        }

        let promise = inflight.get(key);

        if (!promise) {
            promise = fetchWithRetry(url, { method, body, notFoundOn400 })
                .then((data) => {
                    cache.set(key, data);
                    return data;
                })
                .finally(() => inflight.delete(key));

            inflight.set(key, promise);
        }

        try {
            const data = await promise;
            ctx.cache = "MISS";
            return data;
        } catch (error) {
            // Roblox is struggling: an old answer beats an error.
            if (hit && retryable(error)) {
                ctx.cache = "STALE";
                return hit.value;
            }

            throw error;
        }
    }

    return {
        get: (url, options) => request(url, { ...options, method: "GET" }),
        post: (url, body, options) =>
            request(url, { ...options, method: "POST", body })
    };
}

module.exports = { createRobloxClient };
