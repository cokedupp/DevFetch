"use strict";

/**
 * Integration tests: real Express app, fake Roblox. Skipped automatically
 * if dependencies haven't been installed (run `npm install` first).
 */
const test = require("node:test");
const assert = require("node:assert/strict");

let createApp;
let hasExpress = true;

try {
    require.resolve("express");
    ({ createApp } = require("../src/app"));
} catch {
    hasExpress = false;
}

const { loadConfig } = require("../src/config");

const json = (body, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" }
    });

/** Fake Roblox: maps URL substrings to responses. */
function fakeRoblox(routes) {
    const seen = [];

    const impl = async (url, init = {}) => {
        seen.push({ url: String(url), method: init.method || "GET", body: init.body });

        for (const [needle, respond] of routes) {
            if (String(url).includes(needle)) {
                return typeof respond === "function" ? respond(url, init) : respond();
            }
        }

        return json({}, 404);
    };

    impl.seen = seen;
    return impl;
}

async function start(env, routes) {
    const fetchImpl = fakeRoblox(routes);
    const app = createApp(loadConfig({ UPSTREAM_RETRIES: "0", ...env }), { fetchImpl });

    const server = await new Promise((resolve) => {
        const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    const base = `http://127.0.0.1:${server.address().port}`;

    return {
        base,
        fetchImpl,
        get: (path, headers) => fetch(base + path, { headers }),
        close: () => new Promise((resolve) => server.close(resolve))
    };
}

const opts = { skip: !hasExpress && "express not installed" };

test("health and root are public", opts, async () => {
    const s = await start({ DEVFETCH_API_KEY: "k" }, []);

    try {
        const root = await (await s.get("/")).json();
        assert.equal(root.status, "online");

        const health = await (await s.get("/health")).json();
        assert.equal(health.success, true);
        assert.equal(health.data.status, "ok");
    } finally { await s.close(); }
});

test("api key is enforced", opts, async () => {
    const s = await start({ DEVFETCH_API_KEY: "secret" }, [
        ["users.roblox.com/v1/users/1", () => json({ id: 1, name: "Roblox" })]
    ]);

    try {
        const missing = await s.get("/v1/users/1");
        assert.equal(missing.status, 401);
        assert.deepEqual(await missing.json(), { success: false, error: "UNAUTHORIZED" });

        const wrong = await s.get("/v1/users/1", { "x-api-key": "nope" });
        assert.equal(wrong.status, 401);

        const ok = await s.get("/v1/users/1", { "x-api-key": "secret" });
        assert.equal(ok.status, 200);
        assert.equal((await ok.json()).data.name, "Roblox");
    } finally { await s.close(); }
});

test("wrong keys are throttled per IP and cannot dodge the limiter", opts, async () => {
    const s = await start({ DEVFETCH_API_KEY: "secret", AUTH_FAIL_LIMIT: "3" }, []);

    try {
        const statuses = [];

        for (let i = 0; i < 5; i++) {
            statuses.push((await s.get("/v1/users/1", { "x-api-key": `guess${i}` })).status);
        }

        assert.deepEqual(statuses, [401, 401, 401, 429, 429]);
    } finally { await s.close(); }
});

test("rate limit applies, with headers", opts, async () => {
    const s = await start({ RATE_LIMIT: "2" }, [
        ["users.roblox.com/v1/users/1", () => json({ id: 1 })]
    ]);

    try {
        const first = await s.get("/v1/users/1");
        assert.equal(first.headers.get("ratelimit-limit"), "2");
        assert.equal(first.headers.get("ratelimit-remaining"), "1");

        await s.get("/v1/users/1");
        const third = await s.get("/v1/users/1");

        assert.equal(third.status, 429);
        assert.ok(third.headers.get("retry-after"));
        assert.equal((await third.json()).error, "RATE_LIMITED");
    } finally { await s.close(); }
});

test("rotating fake api keys does not create new rate buckets", opts, async () => {
    const s = await start({ RATE_LIMIT: "2" }, [
        ["users.roblox.com/v1/users/1", () => json({ id: 1 })]
    ]);

    try {
        const statuses = [];

        for (let i = 0; i < 4; i++) {
            statuses.push((await s.get("/v1/users/1", { "x-api-key": `fake${i}` })).status);
        }

        assert.deepEqual(statuses, [200, 200, 429, 429]);
    } finally { await s.close(); }
});

test("validates ids", opts, async () => {
    const s = await start({}, []);

    try {
        for (const bad of ["abc", "0", "-5", "1.5", "99999999999999999999"]) {
            const res = await s.get(`/v1/users/${bad}`);
            assert.equal(res.status, 400, bad);
            assert.equal((await res.json()).error, "INVALID_ID");
        }
    } finally { await s.close(); }
});

test("user, game and group lookups", opts, async () => {
    const s = await start({}, [
        ["users.roblox.com/v1/users/1", () => json({ id: 1, name: "Roblox" })],
        ["games.roblox.com/v1/games?universeIds=9", () => json({ data: [{ id: 9, name: "Game" }] })],
        ["games.roblox.com/v1/games?universeIds=404", () => json({ data: [] })],
        ["groups.roblox.com/v1/groups/7", () => json({ id: 7, name: "Group" })]
    ]);

    try {
        assert.equal((await (await s.get("/v1/users/1")).json()).data.name, "Roblox");
        assert.equal((await (await s.get("/v1/games/9")).json()).data.name, "Game");
        assert.equal((await (await s.get("/v1/groups/7")).json()).data.name, "Group");

        const missing = await s.get("/v1/games/404");
        assert.equal(missing.status, 404);
        assert.equal((await missing.json()).error, "NOT_FOUND");
    } finally { await s.close(); }
});

test("responses are cached and flagged with X-Cache", opts, async () => {
    const s = await start({}, [
        ["users.roblox.com/v1/users/1", () => json({ id: 1 })]
    ]);

    try {
        const a = await s.get("/v1/users/1");
        const b = await s.get("/v1/users/1");

        assert.equal(a.headers.get("x-cache"), "MISS");
        assert.equal(b.headers.get("x-cache"), "HIT");
        assert.equal(s.fetchImpl.seen.length, 1);
    } finally { await s.close(); }
});

test("username lookup posts to Roblox", opts, async () => {
    const s = await start({}, [
        ["usernames/users", () => json({ data: [{ id: 1, name: "Roblox", requestedUsername: "Roblox" }] })]
    ]);

    try {
        const body = await (await s.get("/v1/users/username/Roblox")).json();
        assert.equal(body.data.id, 1);

        const alias = await (await s.get("/v1/users/by-username/Roblox")).json();
        assert.equal(alias.data.id, 1);

        const call = s.fetchImpl.seen[0];
        assert.equal(call.method, "POST");
        assert.deepEqual(JSON.parse(call.body).usernames, ["Roblox"]);
        assert.equal(JSON.parse(call.body).excludeBannedUsers, true);

        // case-insensitive cache: one upstream call for both spellings
        await s.get("/v1/users/username/ROBLOX");
        assert.equal(s.fetchImpl.seen.filter((c) => c.method === "POST").length, 1);

        assert.equal((await s.get("/v1/users/by-username/a")).status, 400);
    } finally { await s.close(); }
});

test("batch users", opts, async () => {
    const s = await start({}, [
        ["v1/users", () => json({ data: [{ id: 1 }, { id: 2 }] })]
    ]);

    try {
        const body = await (await s.get("/v1/users?ids=1,2")).json();
        assert.equal(body.data.length, 2);
        assert.deepEqual(JSON.parse(s.fetchImpl.seen[0].body).userIds, [1, 2]);

        assert.equal((await s.get("/v1/users")).status, 400);
    } finally { await s.close(); }
});

test("thumbnail size is validated and forwarded", opts, async () => {
    const s = await start({}, [
        ["avatar-headshot", () => json({ data: [{ targetId: 1, state: "Completed", imageUrl: "u" }] })]
    ]);

    try {
        const res = await s.get("/v1/thumbnails/users/1?size=420x420&format=Webp");
        assert.equal(res.status, 200);
        assert.match(s.fetchImpl.seen[0].url, /size=420x420/);
        assert.match(s.fetchImpl.seen[0].url, /format=Webp/);

        assert.equal((await s.get("/v1/thumbnails/users/1?size=1x1")).status, 400);
    } finally { await s.close(); }
});

test("profile tolerates partial upstream failures", opts, async () => {
    const s = await start({}, [
        ["users.roblox.com/v1/users/1", () => json({ id: 1, name: "Roblox" })],
        ["friends/count", () => json({ count: 5 })],
        ["followers/count", () => json({}, 503)],
        ["followings/count", () => json({ count: 2 })],
        ["avatar-headshot", () => json({ data: [{ targetId: 1, imageUrl: "u" }] })]
    ]);

    try {
        const { data } = await (await s.get("/v1/users/1/profile")).json();

        assert.equal(data.user.name, "Roblox");
        assert.equal(data.friendCount, 5);
        assert.equal(data.followerCount, null);
        assert.equal(data.followingCount, 2);
        assert.equal(data.headshot.imageUrl, "u");
    } finally { await s.close(); }
});

test("profile 404s when the user does not exist", opts, async () => {
    const s = await start({}, []);

    try {
        assert.equal((await s.get("/v1/users/5/profile")).status, 404);
    } finally { await s.close(); }
});

test("unknown routes return JSON", opts, async () => {
    const s = await start({}, []);

    try {
        const res = await s.get("/nope");
        assert.equal(res.status, 404);
        assert.deepEqual(await res.json(), { success: false, error: "ROUTE_NOT_FOUND" });
    } finally { await s.close(); }
});

test("malformed percent-encoding is a 400, not a 500", opts, async () => {
    const s = await start({}, []);

    try {
        const res = await s.get("/v1/users/%E0%A4%A");
        assert.equal(res.status, 400);
        assert.deepEqual(await res.json(), { success: false, error: "BAD_REQUEST" });
    } finally { await s.close(); }
});

test("a valid key gets its own bucket per client IP", opts, async () => {
    const s = await start({ DEVFETCH_API_KEY: "k", RATE_LIMIT: "2" }, [
        ["users.roblox.com/v1/users/1", () => json({ id: 1 })]
    ]);

    try {
        const h = { "x-api-key": "k" };
        const statuses = [];

        for (let i = 0; i < 3; i++) statuses.push((await s.get("/v1/users/1", h)).status);

        assert.deepEqual(statuses, [200, 200, 429]);
    } finally { await s.close(); }
});
