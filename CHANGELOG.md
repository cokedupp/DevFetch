# Changelog

All notable changes to DevFetch are documented here.

This project follows Semantic Versioning.

## [1.2.0]

### Added
- Added batch lookups: GetUsers, GetGames and GetUserThumbnails (up to 100 per request, larger lists are chunked automatically).
- Added GetUserProfile, which returns a user, friend/follower/following counts and a headshot in one request.
- Added GetFriendCount, GetFollowerCount and GetFollowingCount.
- Added GetUserGroups and GetGroupRoles.
- Added GetGameVotes and GetUniverseFromPlace.
- Added GetAsset.
- Added GetUserAvatar (full body) and GetGroupIcon.
- Added thumbnail Size, Format and Circular options.
- Added GetUserIdFromName, Ping, ClearCache and DevFetch.Errors.
- Added /health endpoint and X-Cache, RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset and Retry-After headers.
- Added local response caching, request de-duplication and retries with backoff to the Luau module.
- Added Roblox Secret support for the API key.
- Added stale-if-error caching: expired data is served if Roblox is unavailable.
- Added a test suite, Dockerfile and .env.example.

### Fixed
- Fixed the rate limiter being bypassable by sending a different random x-api-key on every request.
- Fixed all game servers sharing one rate limit bucket when an API key is used. Limits are now per client IP.
- Fixed wrong API keys not being throttled. They are now limited per IP.
- Fixed the API key comparison leaking the key length.
- Fixed a flood of unique IPs filling the rate limiter and returning RATE_LIMITER_FULL to everyone.
- Fixed the cache scanning every entry on every write.
- Fixed Roblox 400 responses for nonexistent users, groups and assets being reported as upstream errors. They now return NOT_FOUND.
- Fixed malformed URL encoding returning HTTP 500. It now returns HTTP 400 BAD_REQUEST.
- Fixed unknown routes returning HTML. They now return JSON ROUTE_NOT_FOUND.
- Fixed invalid IDs longer than 16 digits being accepted.

### Improved
- Split the proxy into small modules.
- Identical simultaneous Roblox requests now share one upstream call.
- Transient upstream failures are retried once.
- Configuration is validated at startup.
- Added graceful shutdown.
- Added a startup warning when no API key is set.
- Detects "HTTP requests are not enabled" and returns HTTP_DISABLED.

### Maintained
- Preserved every 1.1.0 route and Luau function, including GetUserByUsername and /v1/users/username/:username.
- Preserved TRUST_PROXY_HOPS (TRUST_PROXY is also accepted).
- Preserved username lookup behavior: banned users are excluded and caching is case-insensitive.
- Preserved the { success, data } and { success, error } response format.

### Removed
- Removed the unused JSON body parser. No route accepts a request body.

## [1.1.0]

### Added
- Added GetUserByUsername(username).
- Added Roblox username lookup endpoint.
- Added username validation.
- Added username response caching.
- Added POST request support to the internal Roblox request handler.

### Improved
- Improved upstream request handling.
- Improved error reporting.
- Added invalid username HTTP 400 responses.
- Updated package metadata.
- Updated API documentation.

### Maintained
- Preserved existing user lookup.
- Preserved game information lookup.
- Preserved group information lookup.
- Preserved user thumbnail lookup.
- Preserved game icon lookup.
- Preserved API key authentication.
- Preserved response caching and rate limiting.

## [1.0.1] - 2026-12-05

### Fixed
- Fixed invalid ID requests returning HTTP 500.
- Fixed expired cache entries remaining in memory.
- Fixed unlimited cache growth.
- Improved rate limiter cleanup.
- Improved Roblox API response handling.
- Added upstream timeout handling.
- Improved configuration validation.

### Improved
- Added bounded cache storage.
- Added LRU-style cache eviction.
- Improved proxy logging.
- Improved API key configuration.

### Documentation
- Updated installation instructions.
- Added security documentation.
- Added proxy configuration details.
- Added CHANGELOG.md.

## [1.0.0] - Initial Release

### Added
- Roblox user information lookup.
- Roblox experience information lookup.
- Roblox group information lookup.
- User avatar thumbnail lookup.
- Experience icon lookup.
- Luau client module.
- Node.js proxy server.
- Basic response caching.
- Basic rate limiting.
- Optional API key authentication.
- Initial README documentation.
