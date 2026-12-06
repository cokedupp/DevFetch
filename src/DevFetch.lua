--[[
    DevFetch
    Roblox Platform Information API client
    Version: 1.2.0

    Every function returns (data, nil) on success or (nil, errorCode) on
    failure, so you can always write:

        local user, err = DevFetch.GetUser(1)
        if not user then
            warn("DevFetch failed:", err)
            return
        end

    Server-side only. Never put your API key in a LocalScript.
    Requires Game Settings > Security > "Allow HTTP Requests".
]]

local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")

local VERSION = "1.2.0"
local MAX_BATCH = 100
local MAX_CACHE_ENTRIES = 500

local DevFetch = {}
DevFetch.Version = VERSION

-- Stable error codes you can compare against.
DevFetch.Errors = {
    NotConfigured = "NOT_CONFIGURED",
    HttpDisabled = "HTTP_DISABLED",
    InvalidId = "INVALID_ID",
    InvalidIds = "INVALID_IDS",
    InvalidUsername = "INVALID_USERNAME",
    InvalidOptions = "INVALID_OPTIONS",
    NotFound = "NOT_FOUND",
    Unauthorized = "UNAUTHORIZED",
    RateLimited = "RATE_LIMITED",
    InvalidJson = "INVALID_JSON",
    InvalidResponse = "INVALID_RESPONSE",
}

local Config = {
    BaseURL = nil,
    APIKey = "",
    CacheTTL = 30,     -- seconds; 0 disables the local cache
    Retries = 2,       -- extra attempts for transient failures
    RetryDelay = 0.5,  -- seconds; doubles each retry
    Debug = false,
}

-- path -> { data = any, expires = number }
local cache = {}
local cacheCount = 0

-- path -> { started = number, threads = { thread, ... } } for requests on the wire.
-- If the thread that started a request dies (e.g. its script is destroyed)
-- the entry would never clear, so entries older than PENDING_TIMEOUT are ignored.
local pending = {}
local PENDING_TIMEOUT = 60

---------------------------------------------------------------------------
-- Helpers
---------------------------------------------------------------------------

local function log(...)
    if Config.Debug then
        print("[DevFetch]", ...)
    end
end

local function deepCopy(value)
    if type(value) ~= "table" then
        return value
    end

    local copy = {}

    for key, inner in pairs(value) do
        copy[key] = deepCopy(inner)
    end

    return copy
end

local function getHeader(headers, name)
    if type(headers) ~= "table" then
        return nil
    end

    name = string.lower(name)

    for key, value in pairs(headers) do
        if string.lower(tostring(key)) == name then
            return value
        end
    end

    return nil
end

local function validateId(id)
    if type(id) == "number" then
        if id <= 0 or id % 1 ~= 0 then
            return nil, DevFetch.Errors.InvalidId
        end

        return string.format("%.0f", id)
    end

    if type(id) == "string" then
        if not id:match("^%d+$") or #id > 16 or tonumber(id) <= 0 then
            return nil, DevFetch.Errors.InvalidId
        end

        return (string.gsub(id, "^0+", ""))
    end

    return nil, DevFetch.Errors.InvalidId
end

-- Turns a list of ids into a de-duplicated list of strings.
local function validateIds(ids)
    if type(ids) ~= "table" or #ids == 0 then
        return nil, DevFetch.Errors.InvalidIds
    end

    local result, seen = {}, {}

    for _, id in ipairs(ids) do
        local valid, err = validateId(id)

        if not valid then
            return nil, err
        end

        if not seen[valid] then
            seen[valid] = true
            table.insert(result, valid)
        end
    end

    return result
end

-- Builds "?a=1&b=2" with sorted keys so identical calls share a cache entry.
local function buildQuery(params)
    local keys = {}

    for key, value in pairs(params) do
        if value ~= nil then
            table.insert(keys, key)
        end
    end

    if #keys == 0 then
        return ""
    end

    table.sort(keys)

    local parts = {}

    for _, key in ipairs(keys) do
        table.insert(
            parts,
            key .. "=" .. HttpService:UrlEncode(tostring(params[key]))
        )
    end

    return "?" .. table.concat(parts, "&")
end

-- Validates optional { Size = "150x150", Format = "Png", Circular = false }
local function thumbnailQuery(options)
    if options == nil then
        return ""
    end

    if type(options) ~= "table" then
        return nil, DevFetch.Errors.InvalidOptions
    end

    if options.Size ~= nil
        and (type(options.Size) ~= "string" or not options.Size:match("^%d+x%d+$")) then
        return nil, DevFetch.Errors.InvalidOptions
    end

    if options.Format ~= nil and options.Format ~= "Png" and options.Format ~= "Webp" then
        return nil, DevFetch.Errors.InvalidOptions
    end

    return buildQuery({
        size = options.Size,
        format = options.Format,
        circular = options.Circular == true and "true" or nil,
    })
end

---------------------------------------------------------------------------
-- Local cache
---------------------------------------------------------------------------

local function cacheGet(path)
    local entry = cache[path]

    if not entry then
        return false
    end

    if entry.expires <= os.clock() then
        cache[path] = nil
        cacheCount -= 1
        return false
    end

    return true, deepCopy(entry.data)
end

local function cacheSet(path, data)
    if Config.CacheTTL <= 0 then
        return
    end

    if cache[path] == nil then
        if cacheCount >= MAX_CACHE_ENTRIES then
            -- Drop expired entries first; if still full, start over.
            local now = os.clock()

            for key, entry in pairs(cache) do
                if entry.expires <= now then
                    cache[key] = nil
                    cacheCount -= 1
                end
            end

            if cacheCount >= MAX_CACHE_ENTRIES then
                cache = {}
                cacheCount = 0
            end
        end

        cacheCount += 1
    end

    cache[path] = {
        data = deepCopy(data),
        expires = os.clock() + Config.CacheTTL,
    }
end

---------------------------------------------------------------------------
-- Networking
---------------------------------------------------------------------------

-- One HTTP attempt.
-- Returns data, err, retryable, retryAfterSeconds
local function requestOnce(path)
    local headers = {
        ["Accept"] = "application/json",
    }

    if Config.APIKey ~= "" then
        headers["x-api-key"] = Config.APIKey
    end

    local ok, response = pcall(function()
        return HttpService:RequestAsync({
            Url = Config.BaseURL .. path,
            Method = "GET",
            Headers = headers,
        })
    end)

    if not ok then
        local message = tostring(response)

        if string.find(message, "Http requests are not enabled", 1, true) then
            return nil, DevFetch.Errors.HttpDisabled, false
        end

        return nil, "REQUEST_FAILED: " .. message, true
    end

    local decoded, body = pcall(function()
        return HttpService:JSONDecode(response.Body)
    end)

    if not response.Success then
        local status = response.StatusCode
        local code = "HTTP_ERROR_" .. tostring(status)

        if decoded and type(body) == "table" and type(body.error) == "string" then
            code = body.error
        end

        local retryable = status == 429 or status >= 500
        local retryAfter = tonumber(getHeader(response.Headers, "retry-after"))

        return nil, code, retryable, retryAfter
    end

    if not decoded then
        return nil, DevFetch.Errors.InvalidJson, false
    end

    if type(body) ~= "table" then
        return nil, DevFetch.Errors.InvalidResponse, false
    end

    if not body.success then
        return nil, body.error or "UNKNOWN_ERROR", false
    end

    if body.data == nil then
        return nil, DevFetch.Errors.InvalidResponse, false
    end

    return body.data, nil, false
end

local function requestWithRetry(path)
    local attempts = Config.Retries + 1

    for attempt = 1, attempts do
        local data, err, retryable, retryAfter = requestOnce(path)

        if data ~= nil or not retryable or attempt == attempts then
            return data, err
        end

        local delay = Config.RetryDelay * 2 ^ (attempt - 1)

        if retryAfter then
            delay = math.min(retryAfter, 5)
        end

        log("retrying", path, "in", delay, "seconds after", err)
        task.wait(delay)
    end

    return nil, "UNKNOWN_ERROR"
end

-- Cached + de-duplicated GET. Many scripts asking for the same thing at the
-- same moment (e.g. 30 players joining) share a single HTTP request.
local function fetch(path, skipCache)
    if not Config.BaseURL then
        return nil, DevFetch.Errors.NotConfigured
    end

    if not skipCache then
        local hit, data = cacheGet(path)

        if hit then
            log("cache hit", path)
            return data, nil
        end
    end

    local inflight = pending[path]

    if inflight and os.clock() - inflight.started < PENDING_TIMEOUT then
        table.insert(inflight.threads, coroutine.running())

        local data, err = coroutine.yield()

        return data, err
    end

    local mine = { started = os.clock(), threads = {} }
    pending[path] = mine

    log("GET", path)

    local ok, data, err = pcall(requestWithRetry, path)

    if not ok then
        data, err = nil, "INTERNAL_ERROR: " .. tostring(data)
    end

    if data ~= nil and not skipCache then
        cacheSet(path, data)
    end

    if pending[path] == mine then
        pending[path] = nil
    end

    for _, thread in ipairs(mine.threads) do
        task.spawn(thread, deepCopy(data), err)
    end

    return data, err
end

---------------------------------------------------------------------------
-- Shared endpoint shapes
---------------------------------------------------------------------------

local function byId(id, build)
    local valid, err = validateId(id)

    if not valid then
        return nil, err
    end

    return fetch(build(valid))
end

-- Sends ids to a batch endpoint in chunks of 100 and merges the results.
local function batch(ids, buildPath)
    local list, err = validateIds(ids)

    if not list then
        return nil, err
    end

    local results = {}

    for start = 1, #list, MAX_BATCH do
        local chunk = table.move(list, start, math.min(start + MAX_BATCH - 1, #list), 1, {})

        local data, fetchErr = fetch(buildPath(table.concat(chunk, ",")))

        if data == nil then
            return nil, fetchErr
        end

        for _, item in ipairs(data) do
            table.insert(results, item)
        end
    end

    return results
end

---------------------------------------------------------------------------
-- Configuration
---------------------------------------------------------------------------

--[[
    DevFetch.Configure({
        BaseURL = "https://your-proxy.example.com",
        APIKey = "optional",   -- string, or a Secret from HttpService:GetSecret()
        CacheTTL = 30,         -- seconds, 0 turns the local cache off
        Retries = 2,
        RetryDelay = 0.5,
        Debug = false,
    })
]]
function DevFetch.Configure(options)
    assert(type(options) == "table", "Expected configuration table")

    if options.BaseURL ~= nil then
        assert(type(options.BaseURL) == "string", "BaseURL must be a string")

        local url = string.gsub(options.BaseURL, "/+$", "")

        assert(
            url:match("^https?://[^%s]+$"),
            "BaseURL must be a valid HTTP or HTTPS URL"
        )

        if Config.BaseURL ~= url then
            cache, cacheCount = {}, 0
        end

        Config.BaseURL = url
    end

    if options.APIKey ~= nil then
        assert(
            type(options.APIKey) == "string" or typeof(options.APIKey) == "Secret",
            "APIKey must be a string or a Secret"
        )

        if RunService:IsClient() and not RunService:IsServer() then
            warn("[DevFetch] Don't use an API key on the client: players can read it.")
        end

        Config.APIKey = options.APIKey
    end

    if options.CacheTTL ~= nil then
        assert(
            type(options.CacheTTL) == "number" and options.CacheTTL >= 0,
            "CacheTTL must be a number >= 0"
        )

        Config.CacheTTL = options.CacheTTL
    end

    if options.Retries ~= nil then
        assert(
            type(options.Retries) == "number"
                and options.Retries >= 0
                and options.Retries <= 5
                and options.Retries % 1 == 0,
            "Retries must be a whole number from 0 to 5"
        )

        Config.Retries = options.Retries
    end

    if options.RetryDelay ~= nil then
        assert(
            type(options.RetryDelay) == "number" and options.RetryDelay >= 0,
            "RetryDelay must be a number >= 0"
        )

        Config.RetryDelay = options.RetryDelay
    end

    if options.Debug ~= nil then
        assert(type(options.Debug) == "boolean", "Debug must be a boolean")

        Config.Debug = options.Debug
    end
end

--- Empties the local cache.
function DevFetch.ClearCache()
    cache, cacheCount = {}, 0
end

--- Checks that the proxy is reachable (never cached).
-- @return { status, version, uptimeSeconds }
function DevFetch.Ping()
    return fetch("/health", true)
end

---------------------------------------------------------------------------
-- Users
---------------------------------------------------------------------------

function DevFetch.GetUser(userId)
    return byId(userId, function(id)
        return "/v1/users/" .. id
    end)
end

--- Several users at once (any amount; sent in chunks of 100).
-- @return array of { id, name, displayName, hasVerifiedBadge }
function DevFetch.GetUsers(userIds)
    return batch(userIds, function(csv)
        return "/v1/users" .. buildQuery({ ids = csv })
    end)
end

function DevFetch.GetUserByUsername(username)
    if type(username) ~= "string" then
        return nil, DevFetch.Errors.InvalidUsername
    end

    username = username:match("^%s*(.-)%s*$")

    if #username < 3 or #username > 20 or not username:match("^[%w_]+$") then
        return nil, DevFetch.Errors.InvalidUsername
    end

    return fetch("/v1/users/username/" .. HttpService:UrlEncode(username))
end

-- Older name, kept so existing scripts keep working.
DevFetch.GetUserByName = DevFetch.GetUserByUsername

--- Convenience: username -> user id.
function DevFetch.GetUserIdFromName(username)
    local found, err = DevFetch.GetUserByUsername(username)

    if not found then
        return nil, err
    end

    return found.id
end

function DevFetch.GetFriendCount(userId)
    return byId(userId, function(id)
        return "/v1/users/" .. id .. "/friends/count"
    end)
end

function DevFetch.GetFollowerCount(userId)
    return byId(userId, function(id)
        return "/v1/users/" .. id .. "/followers/count"
    end)
end

function DevFetch.GetFollowingCount(userId)
    return byId(userId, function(id)
        return "/v1/users/" .. id .. "/followings/count"
    end)
end

--- Groups a user is in, with their role in each.
-- @return array of { group = {...}, role = { id, name, rank } }
function DevFetch.GetUserGroups(userId)
    return byId(userId, function(id)
        return "/v1/users/" .. id .. "/groups"
    end)
end

--- Everything in one HTTP call: user, friend/follower/following counts and
-- headshot. Counts/headshot are nil if Roblox couldn't provide them.
-- @return { user, friendCount, followerCount, followingCount, headshot }
function DevFetch.GetUserProfile(userId)
    return byId(userId, function(id)
        return "/v1/users/" .. id .. "/profile"
    end)
end

---------------------------------------------------------------------------
-- Games
---------------------------------------------------------------------------

--- @param universeId The universe id (not the place id).
function DevFetch.GetGame(universeId)
    return byId(universeId, function(id)
        return "/v1/games/" .. id
    end)
end

function DevFetch.GetGames(universeIds)
    return batch(universeIds, function(csv)
        return "/v1/games" .. buildQuery({ ids = csv })
    end)
end

--- @return { id, upVotes, downVotes }
function DevFetch.GetGameVotes(universeId)
    return byId(universeId, function(id)
        return "/v1/games/" .. id .. "/votes"
    end)
end

--- Converts a place id to its universe id.
-- @return { universeId }
function DevFetch.GetUniverseFromPlace(placeId)
    return byId(placeId, function(id)
        return "/v1/places/" .. id .. "/universe"
    end)
end

---------------------------------------------------------------------------
-- Groups
---------------------------------------------------------------------------

function DevFetch.GetGroup(groupId)
    return byId(groupId, function(id)
        return "/v1/groups/" .. id
    end)
end

--- @return { groupId, roles = { { id, name, rank, memberCount } } }
function DevFetch.GetGroupRoles(groupId)
    return byId(groupId, function(id)
        return "/v1/groups/" .. id .. "/roles"
    end)
end

---------------------------------------------------------------------------
-- Assets
---------------------------------------------------------------------------

function DevFetch.GetAsset(assetId)
    return byId(assetId, function(id)
        return "/v1/assets/" .. id
    end)
end

---------------------------------------------------------------------------
-- Thumbnails
-- Options (all optional): { Size = "150x150", Format = "Png" | "Webp", Circular = true }
-- Each returns { targetId, state, imageUrl } (state may be "Pending").
---------------------------------------------------------------------------

function DevFetch.GetUserThumbnail(userId, options)
    local query, optionsErr = thumbnailQuery(options)

    if not query then
        return nil, optionsErr
    end

    return byId(userId, function(id)
        return "/v1/thumbnails/users/" .. id .. query
    end)
end

--- Full-body avatar render.
function DevFetch.GetUserAvatar(userId, options)
    local query, optionsErr = thumbnailQuery(options)

    if not query then
        return nil, optionsErr
    end

    return byId(userId, function(id)
        return "/v1/users/" .. id .. "/avatar" .. query
    end)
end

--- Headshots for many users at once.
function DevFetch.GetUserThumbnails(userIds, options)
    local query, optionsErr = thumbnailQuery(options)

    if not query then
        return nil, optionsErr
    end

    return batch(userIds, function(csv)
        local params = { ids = csv }

        if options then
            params.size = options.Size
            params.format = options.Format
            params.circular = options.Circular == true and "true" or nil
        end

        return "/v1/thumbnails/users" .. buildQuery(params)
    end)
end

function DevFetch.GetGameIcon(universeId, options)
    local query, optionsErr = thumbnailQuery(options)

    if not query then
        return nil, optionsErr
    end

    return byId(universeId, function(id)
        return "/v1/games/" .. id .. "/icon" .. query
    end)
end

function DevFetch.GetGroupIcon(groupId, options)
    local query, optionsErr = thumbnailQuery(options)

    if not query then
        return nil, optionsErr
    end

    return byId(groupId, function(id)
        return "/v1/groups/" .. id .. "/icon" .. query
    end)
end

return DevFetch
