
# DevFetch

**A Roblox platform information API for Luau developers.**

DevFetch provides a simple interface for retrieving Roblox platform information through a reusable Luau module and Node.js proxy.

## Features

- User profile lookup
- Experience information
- Group information
- User avatar thumbnails
- Experience icons
- Request caching
- Cache expiration
- Bounded cache storage
- Request rate limiting
- Optional API key authentication
- Input validation
- Error handling

## Requirements

- Roblox Studio
- Node.js 20+
- HTTP requests enabled in your Roblox experience
- A publicly accessible HTTPS proxy for published games

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/cokedupp/DevFetch.git
cd DevFetch
```

### 2. Install proxy dependencies

```bash
cd proxy
npm install
```

### 3. Configure environment variables

Set the following environment variables on your proxy host:

```env
PORT=3000
DEVFETCH_API_KEY=your-secret-key
RATE_LIMIT=120
```

The API key is optional.

For local development, you can set environment variables in your terminal or use your hosting provider's environment configuration.

### 4. Start the proxy

```bash
npm start
```

The server will run on port 3000 by default.

### 5. Install the Roblox module

Create this structure in Roblox Studio:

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
    APIKey = "your-secret-key"
})
```

If API key authentication is disabled on the proxy, omit `APIKey`.

Keep the module and credentials server-side.

## Quick Start

### Get a user

```lua
local user, err = DevFetch.GetUser(1)

if user then
    print(user.name)
    print(user.displayName)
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
| `GetUser(userId)` | Retrieves user information |
| `GetGame(universeId)` | Retrieves experience information |
| `GetGroup(groupId)` | Retrieves group information |
| `GetUserThumbnail(userId)` | Retrieves a user headshot |
| `GetGameIcon(universeId)` | Retrieves an experience icon |

## Configuration

```lua
DevFetch.Configure({
    BaseURL = "https://your-proxy-domain.com",
    APIKey = "your-secret-key"
})
```

`BaseURL` is required before making requests.

`APIKey` is optional when authentication is disabled on the proxy.

## Return Values

Every request returns two values.

Successful request:

```lua
data, nil
```

Failed request:

```lua
nil, error
```

Common errors:

| Error | Meaning |
|---|---|
| `INVALID_ID` | Invalid Roblox ID |
| `NOT_CONFIGURED` | BaseURL has not been configured |
| `UNAUTHORIZED` | Invalid API key |
| `RATE_LIMITED` | Proxy rate limit exceeded |
| `NOT_FOUND` | Resource not found |
| `UPSTREAM_TIMEOUT` | Roblox API timed out |
| `UPSTREAM_UNAVAILABLE` | Roblox API unavailable |
| `INVALID_JSON` | Invalid proxy response |
| `REQUEST_FAILED` | HTTP request failed |

## Proxy Endpoints

| Endpoint | Description |
|---|---|
| `/` | Proxy health check |
| `/v1/users/:id` | User information |
| `/v1/games/:id` | Experience information |
| `/v1/groups/:id` | Group information |
| `/v1/thumbnails/users/:id` | User thumbnail |
| `/v1/thumbnails/games/:id` | Game icon |

## Proxy Configuration

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Server port |
| `DEVFETCH_API_KEY` | Empty | Optional authentication |
| `RATE_LIMIT` | `120` | Requests per minute per identity |
| `TRUST_PROXY` | Disabled | Trusted reverse proxy configuration |

## Security

- Use HTTPS for production.
- Never expose API keys in LocalScripts.
- Never commit secrets to GitHub.
- Keep the proxy restricted to predefined endpoints.
- Configure trusted proxies correctly when hosting behind a reverse proxy.
- Use shared storage if deploying multiple proxy instances.
- Respect Roblox API rate limits and terms.

## Limitations

- Roblox API availability may change.
- Some resources may be private or inaccessible.
- Thumbnail generation may not be immediately complete.
- Published experiences need an accessible proxy.
- The included cache and rate limiter are in-memory and single-process.
- The current API uses synchronous Luau requests.

## Contributing

Contributions are welcome!

1. Fork the repository.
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
