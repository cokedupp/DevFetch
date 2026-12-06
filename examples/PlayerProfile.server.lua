--[[
    PlayerProfile (DevFetch 1.2.0)
    One request per joining player: user, friend/follower/following counts
    and headshot all come back together from GetUserProfile.
]]

local Players = game:GetService("Players")

local ServerScriptService = game:GetService("ServerScriptService")

local DevFetch = require(
    ServerScriptService.Packages.DevFetch
)

DevFetch.Configure({
    BaseURL = "https://your-devfetch-server.example.com",
    APIKey = "your_secret_key",
})

local function onPlayerAdded(player: Player)
    local profile, err = DevFetch.GetUserProfile(player.UserId)

    if not profile then
        warn(`Profile lookup failed for {player.Name}: {err}`)
        return
    end

    -- Everything except `user` can be nil if Roblox couldn't provide it.
    print(`{profile.user.displayName}: {profile.friendCount or "?"} friends, `
        .. `{profile.followerCount or "?"} followers`)

    if profile.headshot then
        print("Headshot:", profile.headshot.imageUrl)
    end
end

Players.PlayerAdded:Connect(onPlayerAdded)

-- Players who joined before this script ran.
for _, player in Players:GetPlayers() do
    task.spawn(onPlayerAdded, player)
end
