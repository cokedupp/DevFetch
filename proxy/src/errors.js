"use strict";

/**
 * An error that maps directly to an HTTP status and a stable error code.
 * The code is what Lua clients see in the `error` field.
 */
class ApiError extends Error {
    constructor(code, status = 500) {
        super(code);
        this.name = "ApiError";
        this.code = code;
        this.status = status;
    }
}

const E = {
    invalidId: () => new ApiError("INVALID_ID", 400),
    invalidIds: () => new ApiError("INVALID_IDS", 400),
    invalidUsername: () => new ApiError("INVALID_USERNAME", 400),
    invalidSize: () => new ApiError("INVALID_SIZE", 400),
    invalidFormat: () => new ApiError("INVALID_FORMAT", 400),
    notFound: () => new ApiError("NOT_FOUND", 404),
    unauthorized: () => new ApiError("UNAUTHORIZED", 401),
    rateLimited: () => new ApiError("RATE_LIMITED", 429),
    timeout: () => new ApiError("UPSTREAM_TIMEOUT", 504),
    unavailable: () => new ApiError("UPSTREAM_UNAVAILABLE", 502),
    upstreamRateLimited: () => new ApiError("UPSTREAM_RATE_LIMITED", 502),
    upstreamInvalidJson: () => new ApiError("UPSTREAM_INVALID_JSON", 502),
    upstream: (status) => new ApiError(`ROBLOX_API_${status}`, 502)
};

module.exports = { ApiError, E };
