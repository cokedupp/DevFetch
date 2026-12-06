
--[[
    DevFetch
    Roblox Platform Information API
    Version: 1.1.0
]]

local HttpService = game:GetService("HttpService")

local DevFetch = {}

local Config = {
    BaseURL = nil,
    APIKey = "",
}

-- ------------------------------------
-- Validation
-- ------------------------------------

local function validateId(id)
    if type(id) == "number" then
        if id <= 0 or id % 1 ~= 0 then
            return nil, "INVALID_ID"
        end

        return string.format("%.0f", id)
    end

    if type(id) == "string" then
        if not id:match("^%d+$") or tonumber(id) <= 0 then
            return nil, "INVALID_ID"
        end

        return id
    end

    return nil, "INVALID_ID"
end

local function validateUsername(username)
    if type(username) ~= "string" then
        return nil, "INVALID_USERNAME"
    end

    username = username:match("^%s*(.-)%s*$")

    if #username < 3 or #username > 20 then
        return nil, "INVALID_USERNAME"
    end

    if not username:match("^[%w_]+$") then
        return nil, "INVALID_USERNAME"
    end

    return username
end

-- ------------------------------------
-- HTTP Request
-- ------------------------------------

local function request(path)
    if not Config.BaseURL then
        return nil, "NOT_CONFIGURED"
    end

    local headers = {
        ["Content-Type"] = "application/json",
    }

    if Config.APIKey ~= "" then
        headers["x-api-key"] = Config.APIKey
    end

    local success, response = pcall(function()
        return HttpService:RequestAsync({
            Url = Config.BaseURL .. path,
            Method = "GET",
            Headers = headers,
        })
    end)

    if not success then
        return nil, "REQUEST_FAILED: " .. tostring(response)
    end

    if not response.Success then
        local decoded, body = pcall(function()
            return HttpService:JSONDecode(response.Body)
        end)

        if decoded and type(body) == "table" and body.error then
            return nil, body.error
        end

        return nil, "HTTP_ERROR_" .. tostring(response.StatusCode)
    end

    local decoded, data = pcall(function()
        return HttpService:JSONDecode(response.Body)
    end)

    if not decoded then
        return nil, "INVALID_JSON"
    end

    if type(data) ~= "table" then
        return nil, "INVALID_RESPONSE"
    end

    if not data.success then
        return nil, data.error or "UNKNOWN_ERROR"
    end

    return data.data, nil
end

-- ------------------------------------
-- Configuration
-- ------------------------------------

function DevFetch.Configure(options)
    assert(
        type(options) == "table",
        "Expected configuration table"
    )

    if options.BaseURL ~= nil then
        assert(
            type(options.BaseURL) == "string",
            "BaseURL must be a string"
        )

        local url = options.BaseURL:gsub("/+$", "")

        assert(
            url:match("^https?://[^%s]+$"),
            "BaseURL must be a valid HTTP or HTTPS URL"
        )

        Config.BaseURL = url
    end

    if options.APIKey ~= nil then
        assert(
            type(options.APIKey) == "string",
            "APIKey must be a string"
        )

        Config.APIKey = options.APIKey
    end
end

-- ------------------------------------
-- Users
-- ------------------------------------

function DevFetch.GetUser(userId)
    local id, err = validateId(userId)

    if not id then
        return nil, err
    end

    return request("/v1/users/" .. id)
end

function DevFetch.GetUserByUsername(username)
    local validated, err = validateUsername(username)

    if not validated then
        return nil, err
    end

    local encodedUsername = HttpService:UrlEncode(validated)

    return request(
        "/v1/users/username/" .. encodedUsername
    )
end

-- ------------------------------------
-- Games
-- ------------------------------------

function DevFetch.GetGame(universeId)
    local id, err = validateId(universeId)

    if not id then
        return nil, err
    end

    return request("/v1/games/" .. id)
end

-- ------------------------------------
-- Groups
-- ------------------------------------

function DevFetch.GetGroup(groupId)
    local id, err = validateId(groupId)

    if not id then
        return nil, err
    end

    return request("/v1/groups/" .. id)
end

-- ------------------------------------
-- Thumbnails
-- ------------------------------------

function DevFetch.GetUserThumbnail(userId)
    local id, err = validateId(userId)

    if not id then
        return nil, err
    end

    return request("/v1/thumbnails/users/" .. id)
end

function DevFetch.GetGameIcon(universeId)
    local id, err = validateId(universeId)

    if not id then
        return nil, err
    end

    return request("/v1/thumbnails/games/" .. id)
end

return DevFetch
