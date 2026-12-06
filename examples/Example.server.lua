
local ServerScriptService = game:GetService("ServerScriptService")

local DevFetch = require(
    ServerScriptService.Packages.DevFetch
)

-- Configure your deployed proxy.
DevFetch.Configure({
    BaseURL = "https://your-devfetch-server.example.com",
})

-- Retrieve a Roblox user.
local user, userError = DevFetch.GetUser(1)

if user then
    print("Username:", user.name)
    print("Display name:", user.displayName)
    print("User ID:", user.id)
else
    warn("User request failed:", userError)
end

-- Retrieve a Roblox experience.
local gameInfo, gameError = DevFetch.GetGame(UNIVERSE_ID)

if gameInfo then
    print("Game:", gameInfo.name)
    print("Description:", gameInfo.description)
    print("Playing:", gameInfo.playing)
    print("Visits:", gameInfo.visits)
else
    warn("Game request failed:", gameError)
end

-- Retrieve a Roblox group.
local group, groupError = DevFetch.GetGroup(GROUP_ID)

if group then
    print("Group:", group.name)
    print("Members:", group.memberCount)
else
    warn("Group request failed:", groupError)
end

-- Retrieve a user thumbnail.
local thumbnail, thumbnailError =
    DevFetch.GetUserThumbnail(1)

if thumbnail then
    print("Thumbnail URL:", thumbnail.imageUrl)
else
    warn("Thumbnail request failed:", thumbnailError)
end

-- Retrieve a game icon.
local icon, iconError = DevFetch.GetGameIcon(UNIVERSE_ID)

if icon then
    print("Game icon:", icon.imageUrl)
else
    warn("Icon request failed:", iconError)
end
