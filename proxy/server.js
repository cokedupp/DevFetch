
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
app.use(express.json({ limit: "10kb" }));

// Trust only the configured number of reverse-proxy hops.
const TRUST_PROXY_HOPS = Number(process.env.TRUST_PROXY_HOPS) || 0;

if (TRUST_PROXY_HOPS > 0) {
    app.set("trust proxy", TRUST_PROXY_HOPS);
}

// ------------------------------------
// Cache
// ------------------------------------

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

// ------------------------------------
// Rate Limiting
// ------------------------------------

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

// ------------------------------------
// Authentication
// ------------------------------------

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

// ------------------------------------
// Health Check
// ------------------------------------

app.get("/", (req, res) => {
    res.json({
        name: "DevFetch",
        version: "1.1.0",
        status: "online"
    });
});

app.use(authenticate);
app.use(rateLimit);

// ------------------------------------
// Validation
// ------------------------------------

function validateId(id) {
    if (!/^\d+$/.test(id) || Number(id) <= 0) {
        throw new Error("INVALID_ID");
    }
}

function validateUsername(username) {
    if (
        typeof username !== "string" ||
        username.length < 3 ||
        username.length > 20 ||
        !/^[a-zA-Z0-9_]+$/.test(username)
    ) {
        throw new Error("INVALID_USERNAME");
    }
}

// ------------------------------------
// Roblox API Requests
// ------------------------------------

async function fetchRoblox(url, options = {}) {
    const cacheKey = options.cacheKey || url;

    const cached = cacheGet(cacheKey);

    if (cached !== null) {
        return cached;
    }

    let response;

    try {
        response = await fetch(url, {
            method: options.method || "GET",
            headers: {
                "Content-Type": "application/json",
                "User-Agent": "DevFetch/1.1.0"
            },
            body: options.body
                ? JSON.stringify(options.body)
                : undefined,
            signal: AbortSignal.timeout(8000)
        });
    } catch (error) {
        if (
            error.name === "TimeoutError" ||
            error.name === "AbortError"
        ) {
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

    cacheSet(cacheKey, data);

    return data;
}

// ------------------------------------
// Route Handler
// ------------------------------------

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
                INVALID_USERNAME: 400,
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

// ------------------------------------
// Users
// ------------------------------------

route("/v1/users/:id", async (req) => {
    const { id } = req.params;

    validateId(id);

    return fetchRoblox(
        `https://users.roblox.com/v1/users/${id}`
    );
});

// Find user by username
route("/v1/users/username/:username", async (req) => {
    const username = req.params.username;

    validateUsername(username);

    const result = await fetchRoblox(
        "https://users.roblox.com/v1/usernames/users",
        {
            method: "POST",
            body: {
                usernames: [username],
                excludeBannedUsers: true
            },
            cacheKey: `username:${username.toLowerCase()}`
        }
    );

    if (!result.data || !result.data[0]) {
        throw new Error("NOT_FOUND");
    }

    return result.data[0];
});

// ------------------------------------
// Games
// ------------------------------------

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

// ------------------------------------
// Groups
// ------------------------------------

route("/v1/groups/:id", async (req) => {
    const { id } = req.params;

    validateId(id);

    return fetchRoblox(
        `https://groups.roblox.com/v1/groups/${id}`
    );
});

// ------------------------------------
// User Thumbnail
// ------------------------------------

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

// ------------------------------------
// Game Icon
// ------------------------------------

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

// ------------------------------------
// Start Server
// ------------------------------------

app.listen(PORT, () => {
    console.log(`[DevFetch] Running on port ${PORT}`);
    console.log("[DevFetch] Version 1.1.0");
});
