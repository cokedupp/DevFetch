"use strict";

const express = require("express");

const { ApiError, E } = require("./errors");
const { TtlCache } = require("./cache");
const { RateLimiter } = require("./rateLimiter");
const { createKeyChecker } = require("./auth");
const { createRobloxClient } = require("./roblox");
const { createRoutes } = require("./routes");

function setRateHeaders(res, result) {
    res.set({
        "RateLimit-Limit": String(result.limit),
        "RateLimit-Remaining": String(result.remaining),
        "RateLimit-Reset": String(result.resetSeconds)
    });

    if (!result.allowed) res.set("Retry-After", String(result.resetSeconds));
}

/**
 * Builds the Express app. Nothing here listens on a port, so tests can
 * inject a fake `fetchImpl` and a fake clock.
 */
function createApp(config, { fetchImpl, now } = {}) {
    const app = express();
    const startedAt = Date.now();

    app.disable("x-powered-by");

    // Only set TRUST_PROXY behind a reverse proxy you control; otherwise
    // clients can spoof their IP and dodge the rate limiter.
    if (config.trustProxy) app.set("trust proxy", config.trustProxy);

    const cache = new TtlCache({
        ttlMs: config.cacheTtlMs,
        staleMs: config.cacheStaleMs,
        max: config.cacheMax,
        now
    });

    const roblox = createRobloxClient({
        cache,
        timeoutMs: config.upstreamTimeoutMs,
        retries: config.upstreamRetries,
        version: config.version,
        fetchImpl
    });

    const checkKey = createKeyChecker(config.apiKey);

    const limiter = new RateLimiter({
        limit: config.rateLimit,
        windowMs: config.rateWindowMs,
        maxEntries: config.rateMaxEntries,
        now
    });

    const authFailures = new RateLimiter({
        limit: config.authFailLimit,
        windowMs: config.rateWindowMs,
        maxEntries: config.rateMaxEntries,
        now
    });

    app.locals.cache = cache;
    app.locals.roblox = roblox;

    app.use((req, res, next) => {
        res.set("X-Content-Type-Options", "nosniff");
        next();
    });

    if (config.logRequests) {
        app.use((req, res, next) => {
            const started = process.hrtime.bigint();

            res.on("finish", () => {
                const ms = Number(process.hrtime.bigint() - started) / 1e6;

                console.log(
                    `[DevFetch] ${req.method} ${req.path} ${res.statusCode} ` +
                    `${ms.toFixed(1)}ms ${res.get("X-Cache") || "-"}`
                );
            });

            next();
        });
    }

    // ------------------------------------------------------------
    // Public routes (no key needed, not rate limited)
    // ------------------------------------------------------------

    // Kept exactly as in v1.0 so existing uptime checks keep working.
    app.get("/", (req, res) => {
        res.json({
            name: "DevFetch",
            version: config.version,
            status: "online"
        });
    });

    app.get("/health", (req, res) => {
        res.json({
            success: true,
            data: {
                status: "ok",
                version: config.version,
                uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000)
            }
        });
    });

    // ------------------------------------------------------------
    // Authentication
    // ------------------------------------------------------------

    app.use((req, res, next) => {
        if (!checkKey) {
            req.clientId = `ip:${req.ip}`;
            return next();
        }

        if (checkKey(req.get("x-api-key"))) {
            // One bucket per game server (IP), not one for the whole key:
            // a busy game has hundreds of servers sharing a single key.
            req.clientId = `key:${req.ip}`;
            return next();
        }

        // Wrong or missing key: count it against the IP so the key can't be
        // brute forced, and so bad requests can't drain the real bucket.
        const result = authFailures.consume(req.ip);

        if (!result.allowed) {
            setRateHeaders(res, result);
            return next(E.rateLimited());
        }

        next(E.unauthorized());
    });

    // ------------------------------------------------------------
    // Rate limiting (after auth, so a spoofed key can't pick its bucket)
    // ------------------------------------------------------------

    app.use((req, res, next) => {
        const result = limiter.consume(req.clientId);

        setRateHeaders(res, result);

        if (!result.allowed) return next(E.rateLimited());

        next();
    });

    app.use(createRoutes({ roblox }));

    app.use((req, res, next) => {
        next(new ApiError("ROUTE_NOT_FOUND", 404));
    });

    // eslint-disable-next-line no-unused-vars
    app.use((error, req, res, next) => {
        if (res.headersSent) return next(error);

        const known = error instanceof ApiError;

        // Express itself throws 4xx errors for things like a malformed
        // percent-encoding in the URL (/v1/users/%E0%A4%A). That's the
        // client's fault, not a 500.
        const clientError =
            !known &&
            Number.isInteger(error.status) &&
            error.status >= 400 &&
            error.status < 500;

        const status = known ? error.status : clientError ? error.status : 500;
        const code = known ? error.code : clientError ? "BAD_REQUEST" : "INTERNAL_ERROR";

        if (status >= 500) {
            console.error("[DevFetch]", code, known ? "" : error);
        }

        res.status(status).json({ success: false, error: code });
    });

    return app;
}

module.exports = { createApp };
