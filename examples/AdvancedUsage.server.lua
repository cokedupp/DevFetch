--[[
    AdvancedUsage (DevFetch 1.2.0)
    Username lookup, place -> universe, votes, counts and error handling.
]]

local ServerScriptService = game:GetService("ServerScriptService")

local DevFetch = require(
    ServerScriptService.Packages.DevFetch
)

DevFetch.Configure({
    BaseURL = "https://your-devfetch-server.example.com",
    APIKey = "your_secret_key",
})

-- Username -> id (surrounding whitespace is trimmed automatically).
local userId = DevFetch.GetUserIdFromName("Roblox")
print("Roblox's id:", userId)

-- Game info takes a universe id. Convert from a place id if needed.
local universe = DevFetch.GetUniverseFromPlace(game.PlaceId)

if universe then
    local gameInfo = DevFetch.GetGame(universe.universeId)
    local votes = DevFetch.GetGameVotes(universe.universeId)

    if gameInfo and votes then
        print(`{gameInfo.name}: {gameInfo.playing} playing, {votes.upVotes} likes`)
    end
end

-- Counts.
local friends = DevFetch.GetFriendCount(1)

if friends then
    print("Friends:", friends.count)
end

-- Compare against DevFetch.Errors instead of hard-coding strings.
local _, err = DevFetch.GetGroup(999999999999)

if err == DevFetch.Errors.NotFound then
    print("That group doesn't exist")
end
