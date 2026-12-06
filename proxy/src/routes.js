"use strict";

const express = require("express");

const { E } = require("./errors");
const {
    parseId,
    parseIdList,
    parseUsername,
    parseThumbnailOptions
} = require("./validate");

const USERS = "https://users.roblox.com";
const GAMES = "https://games.roblox.com";
const GROUPS = "https://groups.roblox.com";
const FRIENDS = "https://friends.roblox.com";
const THUMBS = "https://thumbnails.roblox.com";
const ECONOMY = "https://economy.roblox.com";
const APIS = "https://apis.roblox.com";

// Everything interpolated here is already validated (integer ids, a size from
// a fixed whitelist, Png/Webp), so a hand-built query string is safe. It keeps
// the commas in id lists literal, which is what Roblox documents.
function thumbUrl(path, idParam, ids, { size, format, circular }) {
    return (
        `${THUMBS}/v1/${path}?${idParam}=${ids.join(",")}` +
        `&size=${size}&format=${format}&isCircular=${circular}`
    );
}

function first(result) {
    if (!result || !Array.isArray(result.data) || result.data.length === 0) {
        throw E.notFound();
    }

    return result.data[0];
}

function list(result) {
    if (!result || !Array.isArray(result.data)) throw E.notFound();

    return result.data;
}

function createRoutes({ roblox }) {
    const router = express.Router();

    /**
     * Wraps a handler: runs it, adds the X-Cache header and the standard
     * { success, data } envelope. Thrown ApiErrors reach the app's error
     * handler (Express 5 forwards rejected promises automatically).
     */
    const handle = (fn) => async (req, res) => {
        const ctx = {};
        const data = await fn(req, ctx);

        if (ctx.cache) res.set("X-Cache", ctx.cache);

        res.json({ success: true, data });
    };

    // Single-entity lookups: Roblox answers 400 for ids that don't exist.
    const getEntity = (url, ctx) =>
        roblox.get(url, { ctx, notFoundOn400: true });

    // ---------------------------------------------------------------
    // Users
    // ---------------------------------------------------------------

    router.get("/v1/users", handle(async (req, ctx) => {
        const ids = parseIdList(req.query.ids);

        const result = await roblox.post(
            `${USERS}/v1/users`,
            { userIds: ids, excludeBannedUsers: false },
            { ctx }
        );

        return list(result);
    }));

    const byUsername = handle(async (req, ctx) => {
        const username = parseUsername(req.params.username);

        const result = await roblox.post(
            `${USERS}/v1/usernames/users`,
            // Same as DevFetch 1.1.0: banned accounts are not returned.
            { usernames: [username], excludeBannedUsers: true },
            { ctx, cacheKey: `username:${username.toLowerCase()}` }
        );

        return first(result);
    });

    // /v1/users/username/:username is the DevFetch 1.1.0 route; the
    // by-username form is kept as an alias. Both must be registered before
    // the /v1/users/:id/... routes so a user named "groups" still resolves.
    router.get("/v1/users/username/:username", byUsername);
    router.get("/v1/users/by-username/:username", byUsername);

    router.get("/v1/users/:id", handle(async (req, ctx) => {
        const id = parseId(req.params.id);

        return getEntity(`${USERS}/v1/users/${id}`, ctx);
    }));

    for (const kind of ["friends", "followers", "followings"]) {
        router.get(`/v1/users/:id/${kind}/count`, handle(async (req, ctx) => {
            const id = parseId(req.params.id);

            return getEntity(`${FRIENDS}/v1/users/${id}/${kind}/count`, ctx);
        }));
    }

    router.get("/v1/users/:id/groups", handle(async (req, ctx) => {
        const id = parseId(req.params.id);

        const result = await getEntity(
            `${GROUPS}/v2/users/${id}/groups/roles`,
            ctx
        );

        return list(result);
    }));

    router.get("/v1/users/:id/avatar", handle(async (req, ctx) => {
        const id = parseId(req.params.id);
        const options = parseThumbnailOptions(req.query, "avatar");

        const result = await roblox.get(
            thumbUrl("users/avatar", "userIds", [id], options),
            { ctx }
        );

        return first(result);
    }));

    /**
     * One call that returns everything about a user. Saves a Roblox server
     * four HTTP requests. Only the user itself is required: if friends,
     * followers, followings or the headshot fail, those fields are null.
     */
    router.get("/v1/users/:id/profile", handle(async (req, ctx) => {
        const id = parseId(req.params.id);
        const sub = () => ({});

        const [user, friends, followers, followings, headshot] =
            await Promise.allSettled([
                getEntity(`${USERS}/v1/users/${id}`, ctx),
                getEntity(`${FRIENDS}/v1/users/${id}/friends/count`, sub()),
                getEntity(`${FRIENDS}/v1/users/${id}/followers/count`, sub()),
                getEntity(`${FRIENDS}/v1/users/${id}/followings/count`, sub()),
                roblox.get(
                    thumbUrl("users/avatar-headshot", "userIds", [id], {
                        size: "150x150",
                        format: "Png",
                        circular: false
                    }),
                    { ctx: sub() }
                )
            ]);

        if (user.status === "rejected") throw user.reason;

        const value = (settled, pick) =>
            settled.status === "fulfilled" ? pick(settled.value) : null;

        return {
            user: user.value,
            friendCount: value(friends, (r) => r.count),
            followerCount: value(followers, (r) => r.count),
            followingCount: value(followings, (r) => r.count),
            headshot: value(headshot, (r) => (r.data && r.data[0]) || null)
        };
    }));

    // ---------------------------------------------------------------
    // Games
    // ---------------------------------------------------------------

    router.get("/v1/games", handle(async (req, ctx) => {
        const ids = parseIdList(req.query.ids);

        const result = await roblox.get(
            `${GAMES}/v1/games?universeIds=${ids.join(",")}`,
            { ctx }
        );

        return list(result);
    }));

    router.get("/v1/games/:id", handle(async (req, ctx) => {
        const id = parseId(req.params.id);

        const result = await roblox.get(
            `${GAMES}/v1/games?universeIds=${id}`,
            { ctx }
        );

        return first(result);
    }));

    router.get("/v1/games/:id/votes", handle(async (req, ctx) => {
        const id = parseId(req.params.id);

        const result = await roblox.get(
            `${GAMES}/v1/games/votes?universeIds=${id}`,
            { ctx }
        );

        return first(result);
    }));

    const gameIcon = handle(async (req, ctx) => {
        const id = parseId(req.params.id);
        const options = parseThumbnailOptions(req.query, "gameIcon");

        const result = await roblox.get(
            thumbUrl("games/icons", "universeIds", [id], options),
            { ctx }
        );

        return first(result);
    });

    router.get("/v1/games/:id/icon", gameIcon);
    router.get("/v1/thumbnails/games/:id", gameIcon); // v1.0 route, kept

    router.get("/v1/places/:id/universe", handle(async (req, ctx) => {
        const id = parseId(req.params.id);

        const result = await getEntity(
            `${APIS}/universes/v1/places/${id}/universe`,
            ctx
        );

        if (!result || !result.universeId) throw E.notFound();

        return result;
    }));

    // ---------------------------------------------------------------
    // Groups
    // ---------------------------------------------------------------

    router.get("/v1/groups/:id", handle(async (req, ctx) => {
        const id = parseId(req.params.id);

        return getEntity(`${GROUPS}/v1/groups/${id}`, ctx);
    }));

    router.get("/v1/groups/:id/roles", handle(async (req, ctx) => {
        const id = parseId(req.params.id);

        return getEntity(`${GROUPS}/v1/groups/${id}/roles`, ctx);
    }));

    router.get("/v1/groups/:id/icon", handle(async (req, ctx) => {
        const id = parseId(req.params.id);
        const options = parseThumbnailOptions(req.query, "groupIcon");

        const result = await roblox.get(
            thumbUrl("groups/icons", "groupIds", [id], options),
            { ctx }
        );

        return first(result);
    }));

    // ---------------------------------------------------------------
    // Assets
    // ---------------------------------------------------------------

    router.get("/v1/assets/:id", handle(async (req, ctx) => {
        const id = parseId(req.params.id);

        return getEntity(`${ECONOMY}/v2/assets/${id}/details`, ctx);
    }));

    // ---------------------------------------------------------------
    // User thumbnails (v1.0 route + batch)
    // ---------------------------------------------------------------

    router.get("/v1/thumbnails/users", handle(async (req, ctx) => {
        const ids = parseIdList(req.query.ids);
        const options = parseThumbnailOptions(req.query, "headshot");

        const result = await roblox.get(
            thumbUrl("users/avatar-headshot", "userIds", ids, options),
            { ctx }
        );

        return list(result);
    }));

    router.get("/v1/thumbnails/users/:id", handle(async (req, ctx) => {
        const id = parseId(req.params.id);
        const options = parseThumbnailOptions(req.query, "headshot");

        const result = await roblox.get(
            thumbUrl("users/avatar-headshot", "userIds", [id], options),
            { ctx }
        );

        return first(result);
    }));

    return router;
}

module.exports = { createRoutes };
