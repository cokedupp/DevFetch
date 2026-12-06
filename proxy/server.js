
const express = require("express");
const crypto = require("node:crypto");

const app = express();

const PORT = Number(process.env.PORT) || 3000;
const API_KEY = process.env.DEVFETCH_API_KEY || "";

const CACHE_TTL = 60 * 1000;
const CACHE_MAX = 1000;

const RATE_WINDOW = 60 * 1000;
const RATE_LIMIT = Number(process.env.RATE_LIMIT) || 120;
const RATE_MAX_ENTRIES = 10000;

const cache = new Map();
const requests = new Map();

app.disable("x-powered-by");

// Only configure this when your hosting provider uses a
// trusted reverse proxy. Do not blindly trust forwarded IPs.
if (process.env.TRUST_PROXY) {
    app.set("trust proxy", process.env.TRUST_PROXY);
}

// -------------------------
// Cache
// -------------------------

function pruneCache() {
    const now = Date.now();

    for (const [key, entry] of cache) {
        if (entry.expires <= now) {
            cache.delete(key);
        }
    }
}

function cacheGet(key) {
    const entry = cache.get(key);

    if (!entry) return null;

    if (entry.expires <= Date.now()) {
        cache.delete(key);
        return null;
    }

    // Refresh insertion order for LRU behavior.
    cache.delete(key);
    cache.set(key, entry);

    return entry.data;
}

function cacheSet(key, data) {
    pruneCache();

    cache.delete(key);

    while (cache.size >= CACHE_MAX) {
        const oldestKey = cache.keys().next().value;

        if (oldestKey === undefined) break;

        cache.delete(oldestKey);
    }

    cache.set(key, {
        data,
        expires: Date.now() + CACHE_TTL
    });
}

// -------------------------
// Rate Limiting
// -------------------------

let requestCounter = 0;

function cleanRateLimits() {
    const now = Date.now();

    for (const [key, entry] of requests) {
        if (now - entry.start >= RATE_WINDOW) {
            requests.delete(key);
        }
    }
}

function rateLimit(req, res, next) {
    requestCounter++;

    if (requestCounter % 256 === 0) {
        cleanRateLimits();
    }

    const identity = req.headers["x-api-key"]
        ? crypto.createHash("sha256")
            .update(req.headers["x-api-key"])
            .digest("hex")
        : req.ip;

    let entry = requests.get(identity);

    if (!entry || Date.now() - entry.start >= RATE_WINDOW) {
        if (!entry && requests.size >= RATE_MAX_ENTRIES) {
            cleanRateLimits();

            if (requests.size >= RATE_MAX_ENTRIES) {
                return res.status(503).json({
                    success: false,
                    error: "RATE_LIMITER_FULL"
                });
            }
        }

        entry = {
            start: Date.now(),
            count: 0
        };

        requests.set(identity, entry);
    }

    entry.count++;

    if (entry.count > RATE_LIMIT) {
        return res.status(429).json({
            success: false,
            error: "RATE_LIMITED"
        });
    }

    next();
}

// -------------------------
// Authentication
// -------------------------

function authenticate(req, res, next) {
    if (!API_KEY) return next();

    const suppliedKey = req.headers["x-api-key"];

    if (
        typeof suppliedKey !== "string" ||
        suppliedKey.length !== API_KEY.length ||
        !crypto.timingSafeEqual(
            Buffer.from(suppliedKey),
            Buffer.from(API_KEY)
        )
    ) {
        return res.status(401).json({
            success: false,
            error: "UNAUTHORIZED"
        });
    }

    next();
}

// Health check is intentionally public.
app.get("/", (req, res) => {
    res.json({
        name: "DevFetch",
        version: "1.0.1",
        status: "online"
    });
});

app.use(authenticate);
app.use(rateLimit);

// -------------------------
// Utilities
// -------------------------

function validId(id) {
    return /^\d+$/.test(id) && Number(id) > 0;
}

function validateId(id) {
    if (!validId(id)) {
        const error = new Error("INVALID_ID");
        throw error;
    }
}

async function fetchRoblox(url) {
    const cached = cacheGet(url);

    if (cached !== null) {
        return cached;
    }

    let response;

    try {
        response = await fetch(url, {
            headers: {
                "User-Agent": "DevFetch/1.0.1"
            },
            signal: AbortSignal.timeout(8000)
        });
    } catch (error) {
        if (error.name === "TimeoutError" ||
            error.name === "AbortError") {
            throw new Error("UPSTREAM_TIMEOUT");
        }

        throw new Error("UPSTREAM_UNAVAILABLE");
    }

    if (response.status === 404) {
        throw new Error("NOT_FOUND");
    }

    if (response.status === 429) {
        throw new Error("UPSTREAM_RATE_LIMITED");
    }

    if (response.status >= 500) {
        throw new Error("UPSTREAM_UNAVAILABLE");
    }

    if (!response.ok) {
        throw new Error(`ROBLOX_API_${response.status}`);
    }

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error("UPSTREAM_INVALID_JSON");
    }

    cacheSet(url, data);

    return data;
}

// -------------------------
// Route Handler
// -------------------------

function route(path, handler) {
    app.get(path, async (req, res) => {
        try {
            const result = await handler(req);

            res.json({
                success: true,
                data: result
            });
        } catch (error) {
            const code = error.message;

            const status = {
                INVALID_ID: 400,
                NOT_FOUND: 404,
                UPSTREAM_TIMEOUT: 504,
                UPSTREAM_RATE_LIMITED: 502,
                UPSTREAM_UNAVAILABLE: 502,
                UPSTREAM_INVALID_JSON: 502
            }[code] || (
                code.startsWith("ROBLOX_API_") ? 502 : 500
            );

            if (status >= 500) {
                console.error("[DevFetch]", code);
            }

            res.status(status).json({
                success: false,
                error: code
            });
        }
    });
}

// -------------------------
// User Endpoint
// -------------------------

route("/v1/users/:id", async (req) => {
    const { id } = req.params;
    validateId(id);

    return fetchRoblox(
        `https://users.roblox.com/v1/users/${id}`
    );
});

// -------------------------
// Game Endpoint
// -------------------------

route("/v1/games/:id", async (req) => {
    const { id } = req.params;
    validateId(id);

    const result = await fetchRoblox(
        `https://games.roblox.com/v1/games?universeIds=${id}`
    );

    if (!result.data || !result.data[0]) {
        throw new Error("NOT_FOUND");
    }

    return result.data[0];
});

// -------------------------
// Group Endpoint
// -------------------------

route("/v1/groups/:id", async (req) => {
    const { id } = req.params;
    validateId(id);

    return fetchRoblox(
        `https://groups.roblox.com/v1/groups/${id}`
    );
});

// -------------------------
// User Thumbnail
// -------------------------

route("/v1/thumbnails/users/:id", async (req) => {
    const { id } = req.params;
    validateId(id);

    const result = await fetchRoblox(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${id}&size=150x150&format=Png&isCircular=false`
    );

    if (!result.data || !result.data[0]) {
        throw new Error("NOT_FOUND");
    }

    return result.data[0];
});

// -------------------------
// Game Icon
// -------------------------

route("/v1/thumbnails/games/:id", async (req) => {
    const { id } = req.params;
    validateId(id);

    const result = await fetchRoblox(
        `https://thumbnails.roblox.com/v1/games/icons?universeIds=${id}&size=512x512&format=Png&isCircular=false`
    );

    if (!result.data || !result.data[0]) {
        throw new Error("NOT_FOUND");
    }

    return result.data[0];
});

// -------------------------
// Start Server
// -------------------------

app.listen(PORT, () => {
    console.log(`[DevFetch] Running on port ${PORT}`);
    console.log(`[DevFetch] Version 1.0.1`);
});
