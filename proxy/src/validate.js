"use strict";

const { E } = require("./errors");

const MAX_BATCH = 100;

// Sizes Roblox's thumbnail API actually accepts, per thumbnail type.
const SIZES = {
    headshot: ["48x48", "50x50", "60x60", "75x75", "100x100", "150x150", "180x180", "352x352", "420x420", "720x720"],
    avatar: ["30x30", "48x48", "60x60", "75x75", "100x100", "140x140", "150x150", "150x200", "180x180", "250x250", "352x352", "420x420", "720x720"],
    gameIcon: ["50x50", "128x128", "150x150", "256x256", "420x420", "512x512"],
    groupIcon: ["150x150", "420x420"]
};

const DEFAULT_SIZE = {
    headshot: "150x150",
    avatar: "420x420",
    gameIcon: "512x512",
    groupIcon: "150x150"
};

/** Returns a positive safe integer (as a number) or throws INVALID_ID. */
function parseId(value) {
    if (typeof value !== "string" || !/^\d{1,16}$/.test(value)) {
        throw E.invalidId();
    }

    const id = Number(value);

    if (!Number.isSafeInteger(id) || id <= 0) throw E.invalidId();

    return id;
}

/** Parses "1,2,3" (or a repeated ?ids=1&ids=2) into a de-duplicated list. */
function parseIdList(raw, max = MAX_BATCH) {
    const text = Array.isArray(raw) ? raw.join(",") : raw;

    if (typeof text !== "string" || text.trim() === "") throw E.invalidIds();

    const ids = [
        ...new Set(
            text
                .split(",")
                .map((part) => part.trim())
                .filter(Boolean)
                .map(parseId)
        )
    ];

    if (ids.length === 0 || ids.length > max) throw E.invalidIds();

    return ids;
}

function parseUsername(value) {
    if (typeof value !== "string" || !/^[A-Za-z0-9_]{3,20}$/.test(value)) {
        throw E.invalidUsername();
    }

    return value;
}

/** Validates ?size= ?format= ?circular= for a thumbnail type. */
function parseThumbnailOptions(query, type) {
    const size = query.size === undefined ? DEFAULT_SIZE[type] : query.size;

    if (typeof size !== "string" || !SIZES[type].includes(size)) {
        throw E.invalidSize();
    }

    const format = query.format === undefined ? "Png" : query.format;

    if (format !== "Png" && format !== "Webp") throw E.invalidFormat();

    return { size, format, circular: query.circular === "true" };
}

module.exports = {
    MAX_BATCH,
    SIZES,
    parseId,
    parseIdList,
    parseUsername,
    parseThumbnailOptions
};
