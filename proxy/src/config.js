"use strict";

const { version } = require("../package.json");

function int(env, name, fallback, min, max) {
    const raw = env[name];
    if (raw === undefined || raw === "") return fallback;

    const value = Number(raw);

    if (!Number.isInteger(value) || value < min || value > max) {
        throw new Error(
            `${name} must be an integer between ${min} and ${max} (got "${raw}")`
        );
    }

    return value;
}

function parseTrustProxy(raw) {
    if (raw === undefined || raw === "") return false;
    if (raw === "true") return true;
    if (raw === "false") return false;
    if (/^\d+$/.test(raw)) return Number(raw);
    return raw; // subnet list, e.g. "loopback, 10.0.0.0/8"
}

/**
 * Reads and validates all configuration up front so a typo in an
 * environment variable fails at boot instead of at 3am.
 */
function loadConfig(env = process.env) {
    return {
        version,
        port: int(env, "PORT", 3000, 0, 65535),
        apiKey: env.DEVFETCH_API_KEY || "",
        // TRUST_PROXY_HOPS is the name used by DevFetch 1.1.0; TRUST_PROXY also works.
        trustProxy: parseTrustProxy(
            env.TRUST_PROXY !== undefined && env.TRUST_PROXY !== ""
                ? env.TRUST_PROXY
                : env.TRUST_PROXY_HOPS
        ),

        // Requests per window for each client (api key bucket or IP).
        rateLimit: int(env, "RATE_LIMIT", 120, 1, 1_000_000),
        rateWindowMs: int(env, "RATE_WINDOW_MS", 60_000, 1000, 3_600_000),
        rateMaxEntries: 10_000,

        // Wrong API key attempts per IP per window.
        authFailLimit: int(env, "AUTH_FAIL_LIMIT", 20, 1, 10_000),

        cacheTtlMs: int(env, "CACHE_TTL_MS", 60_000, 0, 86_400_000),
        // How long an expired entry may still be served if Roblox is down.
        cacheStaleMs: int(env, "CACHE_STALE_MS", 5 * 60_000, 0, 86_400_000),
        cacheMax: int(env, "CACHE_MAX", 2000, 1, 1_000_000),

        upstreamTimeoutMs: int(env, "UPSTREAM_TIMEOUT_MS", 8000, 500, 60_000),
        upstreamRetries: int(env, "UPSTREAM_RETRIES", 1, 0, 5),

        logRequests: env.LOG_REQUESTS === "true"
    };
}

module.exports = { loadConfig };
