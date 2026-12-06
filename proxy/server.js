
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

const API_KEY = process.env.DEVFETCH_API_KEY || "";
const CACHE_TTL = 60 * 1000;
const cache = new Map();

app.disable("x-powered-by");

app.use(express.json({ limit: "10kb" }));

// Basic IP-based rate limiting.
const requests = new Map();
const RATE_WINDOW = 60 * 1000;
const RATE_LIMIT = 60;

app.use((req, res, next) => {
    const now = Date.now();
    const ip = req.ip;

    let entry = requests.get(ip);

    if (!entry || now - entry.start >= RATE_WINDOW) {
        entry = { start: now, count: 0 };
        requests.set(ip, entry);
    }

    entry.count++;

    if (entry.count > RATE_LIMIT) {
        return res.status(429).json({
            success: false,
            error: "RATE_LIMITED"
        });
    }

    next();
});

// Optional API key authentication.
app.use((req, res, next) => {
    if (!API_KEY) return next();

    if (req.headers["x-api-key"] !== API_KEY) {
        return res.status(401).json({
            success: false,
            error: "UNAUTHORIZED"
        });
    }

    next();
});

function validId(id) {
    return /^\d+$/.test(id) && Number(id) > 0;
}

async function fetchRoblox(url) {
    const cached = cache.get(url);

    if (cached && cached.expires > Date.now()) {
        return cached.data;
    }

    const response = await fetch(url, {
        headers: {
            "User-Agent": "DevFetch/1.0"
        },
        signal: AbortSignal.timeout(8000)
    });

    if (!response.ok) {
        throw new Error(`ROBLOX_API_${response.status}`);
    }

    const data = await response.json();

    cache.set(url, {
        data,
        expires: Date.now() + CACHE_TTL
    });

    return data;
}

function route(path, handler) {
    app.get(path, async (req, res) => {
        try {
            const result = await handler(req);

            res.json({
                success: true,
                data: result
            });
        } catch (error) {
            console.error("[DevFetch]", error.message);

            const status = error.message === "NOT_FOUND" ? 404
                : error.message.startsWith("ROBLOX_API_") ? 502
                : 500;

            res.status(status).json({
                success: false,
                error: error.message
            });
        }
    });
}

// User profile
route("/v1/users/:id", async (req) => {
    const { id } = req.params;
    if (!validId(id)) throw new Error("INVALID_ID");

    return fetchRoblox(
        `https://users.roblox.com/v1/users/${id}`
    );
});

// Experience information
route("/v1/games/:id", async (req) => {
    const { id } = req.params;
    if (!validId(id)) throw new Error("INVALID_ID");

    const result = await fetchRoblox(
        `https://games.roblox.com/v1/games?universeIds=${id}`
    );

    if (!result.data || !result.data[0]) {
        throw new Error("NOT_FOUND");
    }

    return result.data[0];
});

// Group information
route("/v1/groups/:id", async (req) => {
    const { id } = req.params;
    if (!validId(id)) throw new Error("INVALID_ID");

    return fetchRoblox(
        `https://groups.roblox.com/v1/groups/${id}`
    );
});

// User avatar thumbnail
route("/v1/thumbnails/users/:id", async (req) => {
    const { id } = req.params;
    if (!validId(id)) throw new Error("INVALID_ID");

    const result = await fetchRoblox(
        `https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${id}&size=150x150&format=Png&isCircular=false`
    );

    if (!result.data || !result.data[0]) {
        throw new Error("NOT_FOUND");
    }

    return result.data[0];
});

// Experience icon
route("/v1/thumbnails/games/:id", async (req) => {
    const { id } = req.params;
    if (!validId(id)) throw new Error("INVALID_ID");

    const result = await fetchRoblox(
        `https://thumbnails.roblox.com/v1/games/icons?universeIds=${id}&size=512x512&format=Png&isCircular=false`
    );

    if (!result.data || !result.data[0]) {
        throw new Error("NOT_FOUND");
    }

    return result.data[0];
});

app.get("/", (req, res) => {
    res.json({
        name: "DevFetch",
        version: "1.0.0",
        status: "online"
    });
});

app.listen(PORT, () => {
    console.log(`[DevFetch] Running on port ${PORT}`);
});
