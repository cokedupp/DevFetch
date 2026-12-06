
--[[
    DevFetch
    Roblox Platform Information API
    Version: 1.0.0
]]

local HttpService = game:GetService("HttpService")

local DevFetch = {}

local Config = {
    BaseURL = "http://localhost:3000",
    APIKey = "",
}

local function validateId(id)
    local number = tonumber(id)

    if not number or number <= 0 or number % 1 ~= 0 then
        return nil, "INVALID_ID"
    end

    return tostring(number)
end

local function request(path)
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
        return nil, "HTTP_ERROR: " .. tostring(response.StatusCode)
    end

    local decodedSuccess, data = pcall(function()
        return HttpService:JSONDecode(response.Body)
    end)

    if not decodedSuccess then
        return nil, "INVALID_JSON"
    end

    if not data.success then
        return nil, data.error or "UNKNOWN_ERROR"
    end

    return data.data, nil
end

function DevFetch.Configure(options)
    assert(type(options) == "table", "Expected configuration table")

    if options.BaseURL then
        Config.BaseURL = options.BaseURL:gsub("/+$", "")
    end

    if options.APIKey then
        Config.APIKey = options.APIKey
    end
end

function DevFetch.GetUser(userId)
    local id, err = validateId(userId)
    if not id then
        return nil, err
    end

    return request("/v1/users/" .. id)
end

function DevFetch.GetGame(universeId)
    local id, err = validateId(universeId)
    if not id then
        return nil, err
    end

    return request("/v1/games/" .. id)
end

function DevFetch.GetGroup(groupId)
    local id, err = validateId(groupId)
    if not id then
        return nil, err
    end

    return request("/v1/groups/" .. id)
end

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
