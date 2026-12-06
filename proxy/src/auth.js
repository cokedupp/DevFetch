"use strict";

const crypto = require("node:crypto");

function digest(value) {
    return crypto.createHash("sha256").update(value).digest();
}

/**
 * Compares sha256 digests so the comparison is constant time and does not
 * leak the key length (the old version bailed out early on length mismatch).
 */
function createKeyChecker(apiKey) {
    if (!apiKey) return null;

    const expected = digest(apiKey);

    return (supplied) =>
        typeof supplied === "string" &&
        crypto.timingSafeEqual(digest(supplied), expected);
}

module.exports = { createKeyChecker };
