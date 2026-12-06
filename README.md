# DevFetch

**A Roblox platform information API for Luau developers.**

DevFetch is a reusable Roblox Luau library backed by a lightweight Node.js proxy. It provides a simple interface for retrieving publicly available Roblox platform information.

## Features

- User profile lookup
- Username lookup
- Batch lookups (users, experiences, thumbnails)
- One-call user profile (user, friend/follower counts, headshot)
- Friend, follower and following counts
- User groups and group roles
- Experience information, votes and icons
- Place ID to universe ID conversion
- Group information and icons
- Asset details
- User avatar thumbnails (headshot and full body) with size and format options
- Input validation
- Response caching, with stale data served if Roblox is down
- Request rate limiting
- Optional API key authentication
- Consistent error responses

## Requirements

- Roblox Studio
- Node.js 20 or newer
- HTTP requests enabled in your Roblox experience
- A publicly accessible HTTPS proxy for published games

## Installation

### 1. Clone the repository

```
git clone https://github.com/cokedupp/DevFetch.git
cd DevFetch
```

### 2. Install the proxy

```
cd proxy
npm install
```

### 3. Configure environment variables

Configure these variables on your hosting provider (see `proxy/.env.example` for the full list):

```
PORT=3000
DEVFETCH_API_KEY=your_secret_key
RATE_LIMIT=120
TRUST_PROXY_HOPS=1
```

The API key is optional, but strongly recommended: without it anyone who finds your proxy URL can use it.

On hosted platforms (Render, Railway, Fly and similar), set `TRUST_PROXY_HOPS=1`. Without it the proxy sees every request as coming from the platform's load balancer, so all of your game servers share one rate limit.

### 4. Start the proxy

```
npm start
```

The server runs on port 3000 by default.

Or with Docker:

```
docker build -t devfetch .
docker run -p 3000:3000 -e DEVFETCH_API_KEY=your_secret_key devfetch
```

### 5. Install the Roblox module

Create the following structure in Roblox Studio:

```
ServerScriptService
└── Packages
    └── DevFetch
```

Create a ModuleScript named `DevFetch`.

Copy the contents of:

```
src/DevFetch.lua
```

into that ModuleScript.

### 6. Configure DevFetch

```lua
local DevFetch = require(
    game.ServerScriptService.Packages.DevFetch
)

DevFetch.Configure({
    BaseURL = "https://your-proxy-domain.com",
    APIKey = "your_secret_key"
})
```

Keep the module and API key server-side.

Enable HTTP requests in your Roblox experience settings.

## Quick Start

### Get a user by ID

```lua
local user, err = DevFetch.GetUser(1)

if user then
    print(user.name)
    print(user.displayName)
    print(user.id)
else
    warn(err)
end
```

### Get a user by username

```lua
local user, err =
    DevFetch.GetUserByUsername("Roblox")

if user then
    print("User ID:", user.id)
    print("Username:", user.name)
    print("Display name:", user.displayName)
else
    warn(err)
end
```

### Get a full profile in one request

```lua
local profile, err = DevFetch.GetUserProfile(1)

if profile then
    print(profile.user.displayName)
    print(profile.friendCount, profile.followerCount, profile.followingCount)
    print(profile.headshot and profile.headshot.imageUrl)
else
    warn(err)
end
```

`friendCount`, `followerCount`, `followingCount` and `headshot` are `nil` if Roblox could not provide them.

### Look up many users at once

```lua
local users, err = DevFetch.GetUsers({ 1, 156, 261 })

if users then
    for _, user in users do
        print(user.id, user.name)
    end
end
```

Lists of any length work. DevFetch sends them in chunks of 100.

### Get a game

```lua
local gameInfo, err = DevFetch.GetGame(123456)

if gameInfo then
    print(gameInfo.name)
    print(gameInfo.description)
    print(gameInfo.playing)
    print(gameInfo.visits)
else
    warn(err)
end
```

`GetGame` takes a universe ID. To convert from a place ID:

```lua
local universe = DevFetch.GetUniverseFromPlace(game.PlaceId)
```

### Get a group

```lua
local group, err = DevFetch.GetGroup(123456)

if group then
    print(group.name)
    print(group.memberCount)
else
    warn(err)
end
```

### Get a user thumbnail

```lua
local thumbnail, err =
    DevFetch.GetUserThumbnail(1)

if thumbnail then
    print(thumbnail.imageUrl)
else
    warn(err)
end

-- Options are optional.
local large = DevFetch.GetUserThumbnail(1, {
    Size = "420x420",
    Format = "Webp",
    Circular = true,
})
```

### Get a game icon

```lua
local icon, err = DevFetch.GetGameIcon(123456)

if icon then
    print(icon.imageUrl)
else
    warn(err)
end
```

More in the [`examples`](examples) folder.

## API Reference

| Method                                       | Description                                           |
| -------------------------------------------- | ----------------------------------------------------- |
| `Configure(options)`                         | Sets the proxy URL, API key and client options        |
| `Ping()`                                     | Checks that the proxy is reachable                    |
| `ClearCache()`                               | Empties the local cache                               |
| `GetUser(userId)`                            | Retrieves a user by ID                                |
| `GetUsers(userIds)`                          | Retrieves many users at once                          |
| `GetUserByUsername(username)`                | Retrieves a user by username                          |
| `GetUserIdFromName(username)`                | Returns just the user ID for a username               |
| `GetUserProfile(userId)`                     | User, counts and headshot in one request              |
| `GetFriendCount(userId)`                     | `{ count }`                                           |
| `GetFollowerCount(userId)`                   | `{ count }`                                           |
| `GetFollowingCount(userId)`                  | `{ count }`                                           |
| `GetUserGroups(userId)`                      | Groups a user is in, with their role in each          |
| `GetGame(universeId)`                        | Retrieves experience information                      |
| `GetGames(universeIds)`                      | Retrieves many experiences at once                    |
| `GetGameVotes(universeId)`                   | `{ upVotes, downVotes }`                              |
| `GetUniverseFromPlace(placeId)`              | `{ universeId }`                                      |
| `GetGroup(groupId)`                          | Retrieves group information                           |
| `GetGroupRoles(groupId)`                     | Retrieves a group's roles                             |
| `GetAsset(assetId)`                          | Retrieves asset details                               |
| `GetUserThumbnail(userId, options)`          | Retrieves a user headshot                             |
| `GetUserAvatar(userId, options)`             | Retrieves a full-body avatar render                   |
| `GetUserThumbnails(userIds, options)`        | Retrieves many headshots at once                      |
| `GetGameIcon(universeId, options)`           | Retrieves an experience icon                          |
| `GetGroupIcon(groupId, options)`             | Retrieves a group icon                                |

Thumbnail `options` are all optional: `{ Size = "150x150", Format = "Png" or "Webp", Circular = true }`.

`GetUserByName` still works as an alias for `GetUserByUsername`.

## Proxy Endpoints

| Endpoint                           | Method | Description                          |
| ---------------------------------- | ------ | ------------------------------------ |
| `/`                                | GET    | Health check                         |
| `/health`                          | GET    | Health check (JSON envelope)         |
| `/v1/users/:id`                    | GET    | User information                     |
| `/v1/users?ids=1,2,3`              | GET    | Many users (up to 100)               |
| `/v1/users/username/:username`     | GET    | Username lookup                      |
| `/v1/users/:id/profile`            | GET    | User, counts and headshot            |
| `/v1/users/:id/friends/count`      | GET    | Friend count                         |
| `/v1/users/:id/followers/count`    | GET    | Follower count                       |
| `/v1/users/:id/followings/count`   | GET    | Following count                      |
| `/v1/users/:id/groups`             | GET    | User's groups and roles              |
| `/v1/users/:id/avatar`             | GET    | Full-body avatar                     |
| `/v1/games/:id`                    | GET    | Experience information               |
| `/v1/games?ids=1,2,3`              | GET    | Many experiences (up to 100)         |
| `/v1/games/:id/votes`              | GET    | Votes                                |
| `/v1/games/:id/icon`               | GET    | Experience icon                      |
| `/v1/places/:id/universe`          | GET    | Place ID to universe ID              |
| `/v1/groups/:id`                   | GET    | Group information                    |
| `/v1/groups/:id/roles`             | GET    | Group roles                          |
| `/v1/groups/:id/icon`              | GET    | Group icon                           |
| `/v1/assets/:id`                   | GET    | Asset details                        |
| `/v1/thumbnails/users/:id`         | GET    | User thumbnail                       |
| `/v1/thumbnails/users?ids=1,2,3`   | GET    | Many user thumbnails (up to 100)     |
| `/v1/thumbnails/games/:id`         | GET    | Game icon                            |

Thumbnail endpoints accept `?size=`, `?format=Png|Webp` and `?circular=true`.

Every response includes an `X-Cache` header (`HIT`, `MISS` or `STALE`) and `RateLimit-*` headers.

`/v1/users/by-username/:username` is also accepted as an alias.

## Return Values

All Luau methods return two values:

```
data, nil
```

On success, or:

```
nil, error
```

On failure.

### Common errors

All error codes are also available as `DevFetch.Errors`.

| Error                   | Meaning                                    |
| ----------------------- | ------------------------------------------ |
| `INVALID_ID`            | Invalid Roblox ID                          |
| `INVALID_IDS`           | Empty or invalid list of IDs               |
| `INVALID_USERNAME`      | Invalid username                           |
| `INVALID_SIZE`          | Unsupported thumbnail size                 |
| `INVALID_FORMAT`        | Unsupported thumbnail format               |
| `NOT_CONFIGURED`        | BaseURL not configured                     |
| `HTTP_DISABLED`         | HTTP requests are not enabled in Studio    |
| `UNAUTHORIZED`          | Invalid API key                            |
| `RATE_LIMITED`          | Proxy rate limit exceeded                  |
| `NOT_FOUND`             | Resource not found                         |
| `ROUTE_NOT_FOUND`       | Unknown proxy endpoint                     |
| `BAD_REQUEST`           | Malformed request URL                      |
| `UPSTREAM_TIMEOUT`      | Roblox API timed out                       |
| `UPSTREAM_UNAVAILABLE`  | Roblox API unavailable                     |
| `UPSTREAM_RATE_LIMITED` | Roblox rate limited the proxy              |
| `INVALID_JSON`          | Invalid proxy response                     |
| `REQUEST_FAILED`        | HTTP request failed                        |

## Configuration

```lua
DevFetch.Configure({
    BaseURL = "https://your-proxy-domain.com",
    APIKey = "your_secret_key",
    CacheTTL = 30,
    Retries = 2,
    RetryDelay = 0.5,
    Debug = false,
})
```

`BaseURL` is required before making requests.

`APIKey` is optional when authentication is disabled on the proxy. It can be a string or a Secret from `HttpService:GetSecret()`.

`CacheTTL` is the local cache time in seconds. Set it to `0` to turn the cache off.

`Retries` and `RetryDelay` control how many times transient failures (HTTP 429 and 5xx) are retried, and the starting delay between attempts.

Identical requests made at the same moment share a single HTTP request.

## Proxy Environment Variables

| Variable              | Default  | Description                                           |
| --------------------- | -------- | ----------------------------------------------------- |
| `PORT`                | `3000`   | Server port                                           |
| `DEVFETCH_API_KEY`    | Empty    | Optional authentication                               |
| `RATE_LIMIT`          | `120`    | Requests per minute per client IP                     |
| `RATE_WINDOW_MS`      | `60000`  | Rate limit window                                     |
| `AUTH_FAIL_LIMIT`     | `20`     | Wrong-key attempts per IP per window                  |
| `TRUST_PROXY_HOPS`    | `0`      | Number of trusted reverse proxy hops                  |
| `CACHE_TTL_MS`        | `60000`  | How long cached responses stay fresh                  |
| `CACHE_STALE_MS`      | `300000` | How long old data may be served if Roblox is down     |
| `CACHE_MAX`           | `2000`   | Maximum cached responses                              |
| `UPSTREAM_TIMEOUT_MS` | `8000`   | Roblox request timeout                                |
| `UPSTREAM_RETRIES`    | `1`      | Retries for transient Roblox failures                 |
| `LOG_REQUESTS`        | `false`  | Log each request                                      |

`TRUST_PROXY` is also accepted as a name for `TRUST_PROXY_HOPS`. Invalid values stop the server at startup with a clear message.

## Security

- Use HTTPS in production.
- Set `DEVFETCH_API_KEY`.
- Never expose API keys in LocalScripts.
- Never commit real secrets to GitHub.
- Keep DevFetch server-side.
- Do not expose arbitrary URL forwarding.
- Configure trusted proxies carefully.
- Use shared storage for multi-instance deployments.
- Respect Roblox API limits and platform rules.

## Limitations

- Roblox API availability and rate limits may change.
- Some resources may be private or inaccessible.
- Thumbnail generation may not be immediately complete (`state` can be `Pending`).
- The proxy must be publicly accessible to published games.
- Cache and rate limiter storage are currently in-memory.
- The current Luau API uses synchronous requests.
- Roblox responses are passed through unchanged, so a field Roblox renames will change DevFetch's output.

## Testing

```
cd proxy
npm install
npm test
```

## Contributing

Contributions, bug reports, and feature requests are welcome!

1. Fork this repository.
2. Create a feature branch.
3. Make your changes.
4. Test your changes.
5. Submit a pull request.

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

MIT License.

---

Made for Roblox developers.

GitHub: [https://github.com/cokedupp/DevFetch](https://github.com/cokedupp/DevFetch)
