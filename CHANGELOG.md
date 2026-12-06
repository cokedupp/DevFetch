
# Changelog

All notable changes to DevFetch are documented here.

This project follows Semantic Versioning.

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
