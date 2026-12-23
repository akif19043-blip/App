--!nocheck
-- Roblox calisma ortaminin kucuk bir taklidi (Lune ustunde).
-- Ozellik adlari ve tipleri gercek Roblox semasindan dogrulanir. Fizik YOKTUR.
local roblox = require("@lune/roblox")
local luau = require("@lune/luau")
local fs = require("@lune/fs")
local db = roblox.getReflectionDatabase()

local M = { errors = {}, warnings = {}, now = 1000, epoch = 1800000000, stores = {}, failGet = false, failSet = false, owned = {}, localPlayer = nil }
local V3, CF = roblox.Vector3, roblox.CFrame

---------------------------------------------------------------- zamanlayici
local queue = {}
local function resume(co, ...)
	local ok, err = coroutine.resume(co, ...)
	if not ok then
		table.insert(M.errors, tostring(err) .. "\n" .. debug.traceback(co))
	end
end
local task = {}
function task.spawn(f, ...)
	local co = type(f) == "thread" and f or coroutine.create(f)
	resume(co, ...)
	return co
end
function task.wait(t)
	table.insert(queue, { at = M.now + math.max(t or 0, 0.001), co = coroutine.running(), from = M.now })
	return coroutine.yield()
end
function task.delay(t, f, ...)
	local args = { ... }
	table.insert(queue, { at = M.now + t, co = coroutine.create(function()
		f(table.unpack(args))
	end), from = M.now })
end
function task.defer(f, ...)
	return task.delay(0, f, ...)
end
M.task = task

local function newSignal()
	local sig = { list = {} }
	function sig:Connect(f)
		local c = { f = f }
		table.insert(sig.list, c)
		return { Disconnect = function()
			c.f = nil
		end }
	end
	function sig:Fire(...)
		for _, c in table.clone(sig.list) do
			if c.f then
				task.spawn(c.f, ...)
			end
		end
	end
	return sig
end

---------------------------------------------------------------- Instance
local raw = setmetatable({}, { __mode = "k" }) -- proxy -> ic veri
local EVENTS = { Touched = 1, Triggered = 1, Died = 1, Changed = 1, Activated = 1, ChildRemoved = 1, ChildAdded = 1, CharacterAdded = 1,
	PlayerAdded = 1, PlayerRemoving = 1, OnServerEvent = 1, OnClientEvent = 1, Heartbeat = 1, RenderStepped = 1, PromptGamePassPurchaseFinished = 1 }
local isaCache = {}
local function isa(class, target)
	local key = class .. ">" .. target
	if isaCache[key] == nil then
		local c, result = class, false
		while c do
			if c == target then
				result = true
				break
			end
			local info = db:GetClass(c)
			c = info and info.Superclass
		end
		isaCache[key] = result
	end
	return isaCache[key]
end
local propCache = {}
local function hasProp(class, prop)
	local key = class .. "." .. prop
	if propCache[key] == nil then
		local c, found = class, false
		while c and not found do
			local info = db:GetClass(c)
			found = info ~= nil and info.Properties[prop] ~= nil
			c = info and info.Superclass
		end
		propCache[key] = found
	end
	return propCache[key]
end

local methods, mt = {}, {}
local function new(class, name)
	local self = setmetatable({}, mt)
	local ok, real = pcall(roblox.Instance.new, class)
	raw[self] = { class = class, real = ok and real or nil, props = { Name = name or class }, children = {}, attrs = {}, signals = {} }
	if class == "ScreenGui" then
		raw[self].fields = { AbsoluteSize = roblox.Vector2.new(844, 354) }
	end
	return self
end
M.new = new
M.raw = raw

local function signal(self, name)
	local r = raw[self]
	r.signals[name] = r.signals[name] or newSignal()
	return r.signals[name]
end
M.signal = signal

local function setParent(self, parent)
	local r = raw[self]
	if r.destroyed and parent then
		error("The Parent property of " .. r.props.Name .. " is locked (destroyed)", 3)
	end
	if r.parent then
		local siblings = raw[r.parent].children
		table.remove(siblings, table.find(siblings, self))
		signal(r.parent, "ChildRemoved"):Fire(self)
	end
	r.parent = parent
	if parent then
		table.insert(raw[parent].children, self)
		signal(parent, "ChildAdded"):Fire(self)
	end
end

mt.__index = function(self, key)
	local r = raw[self]
	if methods[key] then
		return methods[key]
	end
	if key == "Parent" then
		return r.parent
	elseif key == "ClassName" then
		return r.class
	elseif EVENTS[key] then
		return signal(self, key)
	elseif r.fields and r.fields[key] ~= nil then
		return r.fields[key]
	elseif key == "Position" and isa(r.class, "BasePart") then
		return self.CFrame.Position
	elseif r.props[key] ~= nil then
		return r.props[key]
	end
	if hasProp(r.class, key) then
		if r.real then
			local ok, value = pcall(function()
				return r.real[key]
			end)
			return ok and value or nil
		end
		return nil
	end
	for _, child in r.children do
		if raw[child].props.Name == key then
			return child
		end
	end
	error(key .. " is not a valid member of " .. r.class .. ' "' .. r.props.Name .. '"', 2)
end
mt.__newindex = function(self, key, value)
	local r = raw[self]
	if key == "Parent" then
		return setParent(self, value)
	elseif r.fields and r.fields[key] ~= nil then
		r.fields[key] = value
		return
	elseif key == "Position" and isa(r.class, "BasePart") then
		assert(typeof(value) == "Vector3", "Position Vector3 olmali")
		value = CF.new(value) * (self.CFrame - self.CFrame.Position)
		key = "CFrame"
	end
	if r.class == "MarketplaceService" and key == "ProcessReceipt" then
		r.props[key] = value
		return
	end
	if not hasProp(r.class, key) then
		error(key .. " is not a valid member of " .. r.class, 2)
	end
	if raw[value] == nil and r.real and value ~= nil then
		local ok, err = pcall(function()
			r.real[key] = value
		end)
		if not ok and not string.find(tostring(err), "missing default") then
			error("Gecersiz deger " .. r.class .. "." .. key .. ": " .. tostring(err), 2)
		end
	end
	local changed = r.props[key] ~= value
	r.props[key] = value
	if changed and key == "Value" then
		signal(self, "Changed"):Fire(value)
	end
	if key == "CFrame" then
		for _, child in r.children do -- Weld ile bagli susler birlikte hareket eder
			for _, weld in raw[child].children do
				if raw[weld].class == "Weld" and raw[weld].props.Part0 == self then
					raw[child].props.CFrame = value * raw[weld].props.C0
				end
			end
		end
	end
end
mt.__tostring = function(self)
	return raw[self].props.Name
end

function methods:GetChildren()
	return table.clone(raw[self].children)
end
function methods:GetDescendants()
	local out = {}
	local function walk(i)
		for _, c in raw[i].children do
			table.insert(out, c)
			walk(c)
		end
	end
	walk(self)
	return out
end
function methods:FindFirstChild(name)
	for _, c in raw[self].children do
		if raw[c].props.Name == name then
			return c
		end
	end
	return nil
end
function methods:FindFirstChildOfClass(class)
	for _, c in raw[self].children do
		if raw[c].class == class then
			return c
		end
	end
	return nil
end
function methods:WaitForChild(name, timeout)
	local start = M.now
	while true do
		local c = self:FindFirstChild(name)
		if c then
			return c
		end
		if M.now - start > (timeout or 20) then
			if timeout then
				return nil
			end
			error("Infinite yield: " .. name, 2)
		end
		task.wait(0.05)
	end
end
function methods:IsA(class)
	return isa(raw[self].class, class)
end
function methods:Destroy()
	for _, c in table.clone(raw[self].children) do
		c:Destroy()
	end
	setParent(self, nil)
	raw[self].destroyed = true
end
function methods:Clone()
	local r = raw[self]
	local copy = new(r.class)
	for k, v in r.props do
		copy[k] = v
	end
	for k, v in r.attrs do
		copy:SetAttribute(k, v)
	end
	for _, c in r.children do
		c:Clone().Parent = copy
	end
	return copy
end
function methods:SetAttribute(k, v)
	assert(v == nil or raw[v] == nil and type(v) ~= "table", "attribute tipi gecersiz")
	raw[self].attrs[k] = v
end
function methods:GetAttribute(k)
	return raw[self].attrs[k]
end
function methods:GetPropertyChangedSignal(name)
	return signal(self, "prop_" .. name)
end
function methods:Emit() end
function methods:Play() end
local function deepCopy(v)
	if type(v) ~= "table" then
		return v
	end
	local t = {}
	for k, x in v do
		t[k] = deepCopy(x)
	end
	return t
end
function methods:FireClient(player, ...)
	assert(raw[player], "FireClient oyuncu ister")
	local r = raw[player]
	r.inbox = r.inbox or {}
	r.inbox[self.Name] = r.inbox[self.Name] or {}
	table.insert(r.inbox[self.Name], (...))
	if player == M.localPlayer then
		signal(self, "OnClientEvent"):Fire(deepCopy((...)))
	end
end
function methods:FireServer(...)
	signal(self, "OnServerEvent"):Fire(M.localPlayer, ...)
end
function methods:BulkMoveTo(parts, frames)
	assert(#parts == #frames, "BulkMoveTo uzunluk")
	for i, p in parts do
		p.CFrame = frames[i]
	end
end

---------------------------------------------------------------- servisler
local services = {}
local game = new("DataModel", "Game")
M.closers = {}
raw[game].fields = {
	GetService = function(_, name)
		if not services[name] then
			services[name] = new(name)
			raw[services[name]].fields = M.serviceFields[name] or {}
			services[name].Parent = game
		end
		return services[name]
	end,
	BindToClose = function(_, f)
		table.insert(M.closers, f)
	end,
}
local function service(name)
	return game:GetService(name)
end
local function store(name)
	M.stores[name] = M.stores[name] or {}
	local data = M.stores[name]
	return {
		GetAsync = function(_, key)
			task.wait(0.05)
			if M.failGet then
				error("DataStore GetAsync hatasi (test)")
			end
			return deepCopy(data[key])
		end,
		SetAsync = function(_, key, value)
			task.wait(0.05)
			if M.failSet then
				error("DataStore SetAsync hatasi (test)")
			end
			require("@lune/serde").encode("json", value) -- serilesebilir olmali
			data[key] = deepCopy(value)
		end,
		GetSortedAsync = function()
			local list = {}
			for k, v in data do
				table.insert(list, { key = k, value = v })
			end
			table.sort(list, function(a, b)
				return a.value > b.value
			end)
			return { GetCurrentPage = function()
				return list
			end }
		end,
	}
end
M.serviceFields = {
	DataStoreService = { GetDataStore = function(_, n)
		return store(n)
	end, GetOrderedDataStore = function(_, n)
		return store(n)
	end },
	Players = {
		LocalPlayer = false,
		GetPlayers = function(self)
			local out = {}
			for _, c in raw[self].children do
				if raw[c].class == "Player" then
					table.insert(out, c)
				end
			end
			return out
		end,
		GetPlayerByUserId = function(self, id)
			for _, p in self:GetPlayers() do
				if p.UserId == id then
					return p
				end
			end
			return nil
		end,
		GetPlayerFromCharacter = function(self, character)
			for _, p in self:GetPlayers() do
				if p.Character == character then
					return p
				end
			end
			return nil
		end,
		GetNameFromUserIdAsync = function(_, id)
			return "User" .. id
		end,
	},
	MarketplaceService = { UserOwnsGamePassAsync = function(_, _, id)
		task.wait(0.05)
		return M.owned[id] == true
	end, PromptGamePassPurchase = function() end, PromptProductPurchase = function() end },
	PolicyService = { GetPolicyInfoForPlayerAsync = function()
		return { ArePaidRandomItemsRestricted = false }
	end },
	Debris = { AddItem = function(_, item, t)
		task.delay(t, function()
			if raw[item].parent then
				item:Destroy()
			end
		end)
	end },
	RunService = {},
}
M.game = game
M.workspace = service("Workspace")

---------------------------------------------------------------- script yukleme
local modules = {}
local env
local function runSource(path, label)
	return luau.load(luau.compile(fs.readFile(path)), { debugName = label, environment = env, injectGlobals = true })
end
local realOs = os
env = {
	game = game, workspace = M.workspace, task = task, typeof = typeof,
	Instance = { new = function(class, parent)
		local i = new(class)
		if parent then
			i.Parent = parent
		end
		return i
	end },
	os = { clock = function()
		return M.now
	end, time = function()
		return math.floor(M.epoch + M.now)
	end, date = realOs.date },
	warn = function(...)
		table.insert(M.warnings, table.concat({ ... }, " "))
	end,
	print = function() end,
	require = function(module)
		if modules[module] == nil then
			modules[module] = runSource(raw[module].source, module.Name)()
		end
		return modules[module]
	end,
}
for _, k in { "Vector3", "Vector2", "CFrame", "Color3", "UDim", "UDim2", "Enum", "ColorSequence", "NumberSequence", "NumberSequenceKeypoint", "NumberRange", "BrickColor" } do
	env[k] = roblox[k]
end

local SRC = "src/"
for _, name in { "GameConfig", "Models" } do
	local m = new("ModuleScript", name)
	raw[m].source = SRC .. "ReplicatedStorage/" .. name .. ".lua"
	m.Parent = service("ReplicatedStorage")
end
M.config = env.require(service("ReplicatedStorage"):FindFirstChild("GameConfig"))
function M.run(path)
	task.spawn(runSource(SRC .. path, path))
end

function M.step(seconds, dt)
	dt = dt or 1 / 30
	local stop = M.now + seconds
	while M.now < stop - 1e-6 do
		M.now += dt
		local due, rest = {}, {}
		for _, item in queue do
			table.insert(item.at <= M.now and due or rest, item)
		end
		queue = rest
		for _, item in due do
			resume(item.co, M.now - item.from)
		end
		signal(service("RunService"), "Heartbeat"):Fire(dt)
		if M.localPlayer then
			signal(service("RunService"), "RenderStepped"):Fire(dt)
		end
	end
end

function M.boot()
	M.run("ServerScriptService/GameServer.server.lua") -- ters sira: bekleme de sinansin
	M.step(0.5)
	M.run("ServerScriptService/MapBuilder.server.lua")
	M.step(1)
	M.map = M.workspace:FindFirstChild("CrystalEggMap")
end

---------------------------------------------------------------- sahte oyuncu
function M.join(id)
	local p = new("Player", "User" .. id)
	raw[p].fields = { UserId = id, DisplayName = "User" .. id, Character = false }
	new("Backpack").Parent = p
	new("PlayerGui").Parent = p
	p.Parent = service("Players")
	signal(service("Players"), "PlayerAdded"):Fire(p)
	M.step(0.6)
	M.spawnCharacter(p)
	M.step(2.5)
	return p
end
function M.spawnCharacter(p)
	local ch = new("Model", p.Name)
	for _, n in { "HumanoidRootPart", "Head" } do
		local part = new("Part", n)
		part.CFrame = CF.new(0, 4, 86)
		part.Parent = ch
	end
	local h = new("Humanoid")
	raw[h].fields = { Health = 100 }
	h.Parent = ch
	ch.Parent = M.workspace
	raw[p].fields.Character = ch
	signal(p, "CharacterAdded"):Fire(ch)
end
function M.leave(p)
	signal(service("Players"), "PlayerRemoving"):Fire(p)
	M.step(0.5)
	p.Character:Destroy()
	p.Parent = nil
	M.step(0.2)
end
function M.moveTo(p, pos)
	local root = p.Character.HumanoidRootPart
	root.CFrame = CF.new(pos)
	for _, egg in M.map.Eggs:GetChildren() do
		local weld = egg:FindFirstChildOfClass("WeldConstraint")
		if weld and weld.Part0 == root then
			egg.CFrame = root.CFrame * CF.new(0, 0.6, -2.7)
		end
	end
end
function M.fire(p, remote, ...)
	signal(service("ReplicatedStorage").Remotes[remote], "OnServerEvent"):Fire(p, ...)
	M.step(0.5)
end
function M.trigger(prompt, p)
	signal(prompt, "Triggered"):Fire(p)
end
function M.last(p, remote)
	local box = raw[p].inbox and raw[p].inbox[remote]
	return box and box[#box]
end
function M.sync(p)
	M.step(2.1)
	return M.last(p, "SyncData")
end
function M.nestEgg(zone, index)
	local nest = M.map.Zones["Zone_" .. zone].Nests["Nest" .. index]
	for _, egg in M.map.Eggs:GetChildren() do
		if (egg.Position - nest.Position).Magnitude < 3 then
			return egg, nest
		end
	end
	return nil, nest
end
function M.receipt(p, productId, purchaseId)
	local decision
	task.spawn(function()
		decision = service("MarketplaceService").ProcessReceipt({ PlayerId = p.UserId, ProductId = productId, PurchaseId = purchaseId })
	end)
	M.step(0.4)
	return decision and decision.Name
end
return M
