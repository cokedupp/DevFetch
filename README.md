# DevFetch

**A Roblox platform information API for Luau developers.**

DevFetch provides a simple, reusable Luau interface for retrieving Roblox platform information through a lightweight Node.js proxy.

## Features

- User profile lookup
- Experience information
- Group information
- User avatar thumbnails
- Experience icons
- Consistent HTTP error handling
- Input validation
- Server-side response caching
- Optional API key authentication

## Installation

### Requirements

- Roblox Studio
- HTTP requests enabled
- Node.js 20 or newer
- A publicly hosted DevFetch proxy for published games
- Rojo (optional)

### 1. Install the proxy

Clone this repository:

    git clone https://github.com/YOUR_USERNAME/DevFetch.git

Navigate to the proxy directory:

    cd DevFetch/proxy

Install dependencies:

    npm install

Start the server:

    npm start

The proxy runs on port 3000 by default.

### 2. Install the Roblox module

Create a ModuleScript named `DevFetch` inside:

    ServerScriptService
      Packages
        DevFetch

Copy the contents of `src/DevFetch.lua` into it.

### 3. Configure DevFetch

Require the module and configure your proxy URL:

    local DevFetch = require(
        game.ServerScriptService.Packages.DevFetch
    )

    DevFetch.Configure({
        BaseURL = "https://your-proxy-domain.com"
    })

Enable HTTP Requests in your Roblox experience settings.

### 4. Make your first request

Retrieve a Roblox user using their user ID:

    local user, err = DevFetch.GetUser(1)

    if user then
        print(user.name)
    else
        warn("Failed to retrieve user:", err)
    end

## API Reference

### Users

#### `DevFetch.GetUser(userId)`

Retrieves Roblox user profile information using a user ID.

### Games

#### `DevFetch.GetGame(universeId)`

Retrieves Roblox experience information using a universe ID.

### Groups

#### `DevFetch.GetGroup(groupId)`

Retrieves Roblox group information using a group ID.

### Thumbnails

#### `DevFetch.GetUserThumbnail(userId)`

Retrieves a Roblox user headshot thumbnail.

#### `DevFetch.GetGameIcon(universeId)`

Retrieves a Roblox experience icon.

## Return Values

Every method follows the same return convention:

    data, error

On success:

    data, nil

On failure:

    nil, error

This allows you to handle failed requests consistently across all methods.

## Proxy Configuration

Environment variables:

    PORT=3000
    DEVFETCH_API_KEY=your-secret-key

The API key is optional.

For production deployments, use HTTPS and keep your API key out of replicated scripts and client-side code.

## Project Structure

    DevFetch/
    ├── src/
    │   └── DevFetch.lua
    ├── proxy/
    │   ├── server.js
    │   └── package.json
    ├── examples/
    │   └── Example.server.lua
    ├── .env.example
    ├── .gitignore
    ├── LICENSE
    └── README.md

## Security

DevFetch is intended for server-side use.

- Never place API keys in LocalScripts, ReplicatedStorage, or other replicated locations.
- Use HTTPS for publicly hosted proxies.
- Keep authentication credentials private.
- The proxy should only expose predefined, read-only endpoints.
- Avoid implementing arbitrary URL forwarding.

## Limitations

- Roblox API availability and rate limits may change.
- Some information may be unavailable for private or restricted experiences.
- Thumbnail results may not be immediately ready.
- The proxy must be publicly accessible to published games.
- Roblox API response formats may change over time.

## License

MIT License. See [LICENSE](LICENSE) for details.

## Contributing

Contributions, bug reports, and feature requests are welcome!

Feel free to open an issue or submit a pull request.

---

Made for Roblox developers.
