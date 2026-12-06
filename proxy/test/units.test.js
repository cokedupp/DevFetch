"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { TtlCache } = require("../src/cache");
const { RateLimiter } = require("../src/rateLimiter");
const { createKeyChecker } = require("../src/auth");
const { createRobloxClient } = require("../src/roblox");
const { loadConfig } = require("../src/config");
const {
    parseId,
    parseIdList,
    parseUsername,
    parseThumbnailOptions
} = require("../src/validate");

function clock(start = 0) {
    let t = start;
    const now = () => t;
    now.advance = (ms) => { t += ms; };
    return now;
}

const json = (body, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { "content-type": "application/json" }
    });

// ---------------------------------------------------------------- cache

test("cache: fresh, stale, then gone", () => {
    const now = clock();
    const cache = new TtlCache({ ttlMs: 100, staleMs: 100, max: 10, now });

    cache.set("a", 1);
    assert.deepEqual(cache.get("a"), { value: 1, fresh: true });

    now.advance(150);
    assert.deepEqual(cache.get("a"), { value: 1, fresh: false });

    now.advance(100);
    assert.equal(cache.get("a"), null);
    assert.equal(cache.size, 0);
});

test("cache: evicts least recently used at capacity", () => {
    const cache = new TtlCache({ ttlMs: 1000, max: 2, now: clock() });

    cache.set("a", 1);
    cache.set("b", 2);
    cache.get("a"); // a is now most recent
    cache.set("c", 3);

    assert.equal(cache.get("b"), null);
    assert.equal(cache.get("a").value, 1);
    assert.equal(cache.get("c").value, 3);
});

test("cache: ttl of 0 disables caching", () => {
    const cache = new TtlCache({ ttlMs: 0, max: 5, now: clock() });
    cache.set("a", 1);
    assert.equal(cache.get("a"), null);
});

// ---------------------------------------------------------- rate limiter

test("rate limiter: blocks after the limit and resets next window", () => {
    const now = clock();
    const limiter = new RateLimiter({ limit: 2, windowMs: 1000, now });

    assert.equal(limiter.consume("x").allowed, true);
    assert.equal(limiter.consume("x").allowed, true);
    assert.equal(limiter.consume("x").allowed, false);
    assert.equal(limiter.consume("y").allowed, true);

    now.advance(1000);
    assert.equal(limiter.consume("x").allowed, true);
});

test("rate limiter: reports remaining and reset", () => {
    const limiter = new RateLimiter({ limit: 5, windowMs: 60_000, now: clock() });
    const result = limiter.consume("x");

    assert.equal(result.remaining, 4);
    assert.equal(result.resetSeconds, 60);
});

test("rate limiter: full table evicts oldest instead of rejecting", () => {
    const limiter = new RateLimiter({
        limit: 5, windowMs: 1000, maxEntries: 2, now: clock()
    });

    limiter.consume("a");
    limiter.consume("b");

    assert.equal(limiter.consume("c").allowed, true);
    assert.equal(limiter.buckets.size, 2);
    assert.equal(limiter.buckets.has("a"), false);
});

// ------------------------------------------------------------------ auth

test("auth: accepts only the exact key", () => {
    const check = createKeyChecker("secret");

    assert.equal(check("secret"), true);
    assert.equal(check("secreT"), false);
    assert.equal(check("secret-but-longer"), false);
    assert.equal(check(undefined), false);
    assert.equal(check(["secret"]), false);
    assert.equal(createKeyChecker(""), null);
});

// ---------------------------------------------------------------- config

test("config: defaults and validation", () => {
    const config = loadConfig({});

    assert.equal(config.port, 3000);
    assert.equal(config.rateLimit, 120);
    assert.equal(config.trustProxy, false);

    assert.throws(() => loadConfig({ RATE_LIMIT: "abc" }), /RATE_LIMIT/);
    assert.throws(() => loadConfig({ PORT: "99999" }), /PORT/);
    assert.equal(loadConfig({ TRUST_PROXY: "1" }).trustProxy, 1);
    assert.equal(loadConfig({ TRUST_PROXY_HOPS: "2" }).trustProxy, 2);
    assert.equal(loadConfig({ TRUST_PROXY_HOPS: "0" }).trustProxy, 0);
    assert.equal(loadConfig({ TRUST_PROXY: "1", TRUST_PROXY_HOPS: "3" }).trustProxy, 1);
});

// ------------------------------------------------------------ validation

test("validate: ids", () => {
    assert.equal(parseId("123"), 123);
    assert.equal(parseId("007"), 7);

    for (const bad of ["0", "-1", "1.5", "abc", "", "12345678901234567890", undefined]) {
        assert.throws(() => parseId(bad), { code: "INVALID_ID" });
    }
});

test("validate: id lists dedupe and enforce limits", () => {
    assert.deepEqual(parseIdList("1,2,2, 3"), [1, 2, 3]);
    assert.deepEqual(parseIdList(["1", "2,3"]), [1, 2, 3]);

    assert.throws(() => parseIdList(""), { code: "INVALID_IDS" });
    assert.throws(() => parseIdList(undefined), { code: "INVALID_IDS" });
    assert.throws(() => parseIdList("1,x"), { code: "INVALID_ID" });

    const tooMany = Array.from({ length: 101 }, (_, i) => i + 1).join(",");
    assert.throws(() => parseIdList(tooMany), { code: "INVALID_IDS" });
});

test("validate: usernames", () => {
    assert.equal(parseUsername("Roblox"), "Roblox");
    assert.equal(parseUsername("a_b_c"), "a_b_c");

    for (const bad of ["ab", "has space", "x".repeat(21), "bad!", undefined]) {
        assert.throws(() => parseUsername(bad), { code: "INVALID_USERNAME" });
    }
});

test("validate: thumbnail options", () => {
    assert.deepEqual(parseThumbnailOptions({}, "headshot"), {
        size: "150x150", format: "Png", circular: false
    });

    assert.equal(
        parseThumbnailOptions({ size: "420x420", circular: "true" }, "headshot").circular,
        true
    );

    assert.throws(() => parseThumbnailOptions({ size: "9x9" }, "headshot"), { code: "INVALID_SIZE" });
    assert.throws(() => parseThumbnailOptions({ format: "Gif" }, "headshot"), { code: "INVALID_FORMAT" });
});

// --------------------------------------------------------- roblox client

function makeClient(fetchImpl, overrides = {}) {
    const now = clock();
    const cache = new TtlCache({ ttlMs: 1000, staleMs: 5000, max: 50, now });

    const client = createRobloxClient({
        cache,
        timeoutMs: 1000,
        retries: 1,
        version: "test",
        fetchImpl,
        sleep: async () => {},
        ...overrides
    });

    return { client, cache, now };
}

test("roblox: caches successful responses", async () => {
    let calls = 0;
    const { client } = makeClient(async () => { calls++; return json({ id: 1 }); });

    const a = {}, b = {};
    assert.deepEqual(await client.get("https://x/1", { ctx: a }), { id: 1 });
    assert.deepEqual(await client.get("https://x/1", { ctx: b }), { id: 1 });

    assert.equal(calls, 1);
    assert.equal(a.cache, "MISS");
    assert.equal(b.cache, "HIT");
});

test("roblox: identical in-flight requests share one fetch", async () => {
    let calls = 0;

    const { client } = makeClient(async () => {
        calls++;
        await new Promise((r) => setTimeout(r, 20));
        return json({ ok: true });
    });

    await Promise.all([1, 2, 3, 4, 5].map(() => client.get("https://x/same")));

    assert.equal(calls, 1);
});

test("roblox: retries transient failures once", async () => {
    let calls = 0;

    const { client } = makeClient(async () => {
        calls++;
        return calls === 1 ? json({}, 503) : json({ ok: true });
    });

    assert.deepEqual(await client.get("https://x/retry"), { ok: true });
    assert.equal(calls, 2);
});

test("roblox: does not retry 404", async () => {
    let calls = 0;
    const { client } = makeClient(async () => { calls++; return json({}, 404); });

    await assert.rejects(client.get("https://x/nf"), { code: "NOT_FOUND" });
    assert.equal(calls, 1);
});

test("roblox: 400 maps to NOT_FOUND only when asked", async () => {
    const { client } = makeClient(async () => json({}, 400));

    await assert.rejects(client.get("https://x/a", { notFoundOn400: true }), { code: "NOT_FOUND" });
    await assert.rejects(client.get("https://x/b"), { code: "ROBLOX_API_400" });
});

test("roblox: maps timeout, rate limit and bad json", async () => {
    const timeout = Object.assign(new Error("t"), { name: "TimeoutError" });

    await assert.rejects(
        makeClient(async () => { throw timeout; }, { retries: 0 }).client.get("https://x/t"),
        { code: "UPSTREAM_TIMEOUT", status: 504 }
    );

    await assert.rejects(
        makeClient(async () => json({}, 429), { retries: 0 }).client.get("https://x/r"),
        { code: "UPSTREAM_RATE_LIMITED" }
    );

    await assert.rejects(
        makeClient(async () => new Response("<html>", { status: 200 })).client.get("https://x/j"),
        { code: "UPSTREAM_INVALID_JSON" }
    );
});

test("roblox: serves stale data when Roblox is down", async () => {
    let down = false;

    const { client, now } = makeClient(async () =>
        down ? json({}, 503) : json({ v: "old" })
    );

    await client.get("https://x/stale");

    now.advance(2000); // past the fresh window, inside the stale window
    down = true;

    const ctx = {};
    assert.deepEqual(await client.get("https://x/stale", { ctx }), { v: "old" });
    assert.equal(ctx.cache, "STALE");
});

test("roblox: does not serve stale data for NOT_FOUND", async () => {
    let gone = false;

    const { client, now } = makeClient(async () =>
        gone ? json({}, 404) : json({ v: 1 })
    );

    await client.get("https://x/gone");
    now.advance(2000);
    gone = true;

    await assert.rejects(client.get("https://x/gone"), { code: "NOT_FOUND" });
});

test("roblox: POST bodies are part of the cache key", async () => {
    let calls = 0;
    const { client } = makeClient(async () => { calls++; return json({ data: [] }); });

    await client.post("https://x/p", { name: "a" });
    await client.post("https://x/p", { name: "a" });
    await client.post("https://x/p", { name: "b" });

    assert.equal(calls, 2);
});

test("roblox: cacheKey override makes keys case-insensitive", async () => {
    let calls = 0;
    const { client } = makeClient(async () => { calls++; return json({ data: [{ id: 1 }] }); });

    await client.post("https://x/u", { usernames: ["Roblox"] }, { cacheKey: "username:roblox" });
    await client.post("https://x/u", { usernames: ["ROBLOX"] }, { cacheKey: "username:roblox" });

    assert.equal(calls, 1);
});
