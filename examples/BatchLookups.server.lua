--[[
    BatchLookups (DevFetch 1.2.0)
    Many users / thumbnails in one call. Lists of any length work:
    DevFetch sends them to the proxy in chunks of 100.
]]

local ServerScriptService = game:GetService("ServerScriptService")

local DevFetch = require(
    ServerScriptService.Packages.DevFetch
)

DevFetch.Configure({
    BaseURL = "https://your-devfetch-server.example.com",
    APIKey = "your_secret_key",
})

local ids = { 1, 156, 261 }

local users = DevFetch.GetUsers(ids)

if users then
    for _, user in users do
        print(user.id, user.name)
    end
end

-- Headshots for a leaderboard: 100x100, circular.
local thumbs = DevFetch.GetUserThumbnails(ids, {
    Size = "100x100",
    Circular = true,
})

if thumbs then
    for _, thumb in thumbs do
        -- state can be "Pending" for brand new avatars; retry later if so.
        print(thumb.targetId, thumb.state, thumb.imageUrl)
    end
end

-- Groups a user belongs to, with their role in each.
local groups = DevFetch.GetUserGroups(1)

if groups then
    for _, entry in groups do
        print(`{entry.group.name}: {entry.role.name} (rank {entry.role.rank})`)
    end
end
