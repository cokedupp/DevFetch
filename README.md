
# DevFetch

**A Roblox platform information API for Luau developers.**

DevFetch is a reusable Roblox Luau library backed by a lightweight Node.js proxy. It provides a simple interface for retrieving publicly available Roblox platform information.

## Features

- User profile lookup
- Username lookup
- Experience information
- Group information
- User avatar thumbnails
- Experience icons
- Input validation
- Response caching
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

```bash
git clone https://github.com/cokedupp/DevFetch.git
cd DevFetch
```

### 2. Install the proxy

```bash
cd proxy
npm install
```

### 3. Configure environment variables

Configure these variables on your hosting provider:

```env
PORT=3000
DEVFETCH_API_KEY=your_secret_key
RATE_LIMIT=120
```

The API key is optional.

### 4. Start the proxy

```bash
npm start
```

The server runs on port 3000 by default.

### 5. Install the Roblox module

Create the following structure in Roblox Studio:

```text
ServerScriptService
└── Packages
    └── DevFetch
```

Create a ModuleScript named `DevFetch`.

Copy the contents of:

```text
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

## API Reference

| Method | Description |
|---|---|
| `GetUser(userId)` | Retrieves a user by ID |
| `GetUserByUsername(username)` | Retrieves a user by username |
| `GetGame(universeId)` | Retrieves experience information |
| `GetGroup(groupId)` | Retrieves group information |
| `GetUserThumbnail(userId)` | Retrieves a user headshot |
| `GetGameIcon(universeId)` | Retrieves an experience icon |

## Proxy Endpoints

| Endpoint | Method | Description |
|---|---|---|
| `/` | GET | Health check |
| `/v1/users/:id` | GET | User information |
| `/v1/users/username/:username` | GET | Username lookup |
| `/v1/games/:id` | GET | Experience information |
| `/v1/groups/:id` | GET | Group information |
| `/v1/thumbnails/users/:id` | GET | User thumbnail |
| `/v1/thumbnails/games/:id` | GET | Game icon |

## Return Values

All Luau methods return two values:

```lua
data, nil
```

On success, or:

```lua
nil, error
```

On failure.

### Common errors

| Error | Meaning |
|---|---|
| `INVALID_ID` | Invalid Roblox ID |
| `INVALID_USERNAME` | Invalid username |
| `NOT_CONFIGURED` | BaseURL not configured |
| `UNAUTHORIZED` | Invalid API key |
| `RATE_LIMITED` | Proxy rate limit exceeded |
| `NOT_FOUND` | Resource not found |
| `UPSTREAM_TIMEOUT` | Roblox API timed out |
| `UPSTREAM_UNAVAILABLE` | Roblox API unavailable |
| `INVALID_JSON` | Invalid proxy response |
| `REQUEST_FAILED` | HTTP request failed |

## Configuration

```lua
DevFetch.Configure({
    BaseURL = "https://your-proxy-domain.com",
    APIKey = "your_secret_key"
})
```

`BaseURL` is required before making requests.

`APIKey` is optional when authentication is disabled on the proxy.

## Proxy Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Server port |
| `DEVFETCH_API_KEY` | Empty | Optional authentication |
| `RATE_LIMIT` | `120` | Requests per minute per identity |
| `TRUST_PROXY_HOPS` | `0` | Number of trusted reverse proxy hops |

## Security

- Use HTTPS in production.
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
- Thumbnail generation may not be immediately complete.
- The proxy must be publicly accessible to published games.
- Cache and rate limiter storage are currently in-memory.
- The current Luau API uses synchronous requests.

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

GitHub: https://github.com/cokedupp/DevFetch
