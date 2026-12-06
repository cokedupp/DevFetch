
# Changelog

All notable changes to DevFetch are documented here.

This project follows Semantic Versioning.

## [1.0.1] - 2026-12-05

### Fixed
- Fixed invalid ID requests returning HTTP 500.
- Fixed expired cache entries remaining in memory.
- Fixed unlimited cache growth.
- Fixed rate limiter entries accumulating indefinitely.
- Improved Roblox API response handling.
- Added explicit upstream timeout handling.
- Added handling for invalid upstream JSON.
- Improved HTTP error responses.
- Fixed missing BaseURL configuration handling.
- Improved API key configuration validation.

### Improved
- Added cache eviction using an LRU-style policy.
- Added bounded cache storage.
- Added bounded rate limiter storage.
- Improved error codes and status mapping.
- Improved proxy logging.
- Improved configuration validation.
- Updated package metadata.

### Documentation
- Updated installation instructions.
- Clarified API key configuration.
- Documented production deployment requirements.
- Added proxy configuration information.
- Added security notes.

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
