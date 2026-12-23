-- GameServer (Script) - TAM SURUM v2
-- Ana oyun mantigi. Her sey sunucuda dogrulanir (para, hiz, satin alma,
-- rebirth, kodlar, PvP araclari, us kilidi, Robux urunleri).
-- Nereye: ServerScriptService > Script, adi "GameServer"
-- MapBuilder'in kurdugu CrystalEggMap yapisini kullanir.

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")
local MarketplaceService = game:GetService("MarketplaceService")
local Debris = game:GetService("Debris")

local RunService = game:GetService("RunService")

local GameConfig = require(ReplicatedStorage:WaitForChild("GameConfig"))
local Models = require(ReplicatedStorage:WaitForChild("Models"))

----------------------------------------------------------------
-- RemoteEvent'ler (istemci ile iletisim)
----------------------------------------------------------------
local remotes = ReplicatedStorage:FindFirstChild("Remotes")
if not remotes then
	remotes = Instance.new("Folder")
	remotes.Name = "Remotes"
	remotes.Parent = ReplicatedStorage
end

local function makeRemote(name)
	local remote = remotes:FindFirstChild(name)
	if not remote then
		remote = Instance.new("RemoteEvent")
		remote.Name = name
		remote.Parent = remotes
	end
	return remote
end

local buyRemote = makeRemote("Buy")
local claimDailyRemote = makeRemote("ClaimDaily")
local notifyRemote = makeRemote("Notify")
local syncRemote = makeRemote("SyncData")
local actionRemote = makeRemote("Action") -- Rebirth / LockBase / RedeemCode / Sell / Fuse
local knockbackRemote = makeRemote("Knockback") -- karakter fizigi istemcide oldugu icin itmeyi istemci uygular

----------------------------------------------------------------
-- Haritayi bekle ve topla
----------------------------------------------------------------
local map = workspace:WaitForChild("CrystalEggMap", 60)
if not map then
	warn("[GameServer] CrystalEggMap bulunamadi! MapBuilder scripti ServerScriptService'te mi?")
	return
end
local waitStart = os.clock()
while not map:GetAttribute("MapReady") and os.clock() - waitStart < 30 do
	task.wait(0.2)
end

local bases = {}       -- [baseId] = { Model, Owner, Pens, Treadmill, SignLabel, Floor, Shield, LockUntil }
local zones = {}       -- [zoneName] = { Model, CenterX, CenterZ, HalfSize, RequiredSpeed, Speed, Root, Home, Pos }
local nests = {}       -- [nestId] = { Part, ZoneName, Egg, RespawnAt }
local boardLabels = {} -- [stat] = TextLabel
local meteorPad = map:WaitForChild("MeteorPad")

local creaturesFolder = Instance.new("Folder")
creaturesFolder.Name = "Creatures"
creaturesFolder.Parent = map

local eggsFolder = Instance.new("Folder")
eggsFolder.Name = "Eggs"
eggsFolder.Parent = map

local trapsFolder = Instance.new("Folder")
trapsFolder.Name = "Traps"
trapsFolder.Parent = map

for _, baseModel in ipairs(map:WaitForChild("Bases"):GetChildren()) do
	local baseId = baseModel:GetAttribute("BaseId")
	local pens = {}
	for _, pen in ipairs(baseModel:WaitForChild("Pens"):GetChildren()) do
		-- Pens klasorunde PenTrim parcalari da var; onlarda PenIndex yok.
		-- Korumasiz pens[nil] atamasi "table index is nil" hatasi verir.
		local penIndex = pen:GetAttribute("PenIndex")
		if penIndex then
			pens[penIndex] = pen
		end
	end
	local signGui = baseModel:WaitForChild("OwnerSign"):WaitForChild("SignGui")
	bases[baseId] = {
		Model = baseModel,
		Owner = nil,
		Pens = pens,
		Treadmill = baseModel:WaitForChild("Treadmill"),
		SignLabel = signGui:WaitForChild("SignLabel"),
		Floor = baseModel:WaitForChild("Floor"),
		Shield = baseModel:FindFirstChild("LockShield"),
		LockUntil = 0,
	}
end

for _, zoneModel in ipairs(map:WaitForChild("Zones"):GetChildren()) do
	local zoneName = zoneModel:GetAttribute("ZoneName")
	local guard = zoneModel:WaitForChild("Guard")
	zones[zoneName] = {
		Model = zoneModel,
		CenterX = zoneModel:GetAttribute("CenterX"),
		CenterZ = zoneModel:GetAttribute("CenterZ"),
		HalfSize = zoneModel:GetAttribute("HalfSize"),
		RequiredSpeed = zoneModel:GetAttribute("RequiredSpeed"),
		Speed = GameConfig.GetZone(zoneName).GuardSpeed,
		Root = guard:WaitForChild("Root"),
		Home = Vector3.new(guard:GetAttribute("HomeX"), guard:GetAttribute("HomeY"), guard:GetAttribute("HomeZ")),
	}
	zones[zoneName].Pos = zones[zoneName].Home
	for _, nestPart in ipairs(zoneModel:WaitForChild("Nests"):GetChildren()) do
		local nestId = nestPart:GetAttribute("NestId")
		if nestId then
			nests[nestId] = {
				Part = nestPart,
				ZoneName = zoneName,
				Egg = nil,
				RespawnAt = 0,
			}
		end
	end
end

local leaderboardsFolder = map:FindFirstChild("Leaderboards")
if leaderboardsFolder then
	for _, board in ipairs(leaderboardsFolder:GetChildren()) do
		local stat = board:GetAttribute("LeaderboardStat")
		local gui = board:FindFirstChild("BoardGui")
		local label = gui and gui:FindFirstChild("BoardText")
		if stat and label then
			boardLabels[stat] = label
		end
	end
end

----------------------------------------------------------------
-- Durum tablolari
----------------------------------------------------------------
local playerData = {}  -- [player] = veri tablosu
local eggInfo = {}     -- [eggPart] = bilgi tablosu
local penOccupant = {} -- ["baseId_penIndex"] = { Type = "Egg"/"Creature", Instance = ... }
local meteorEgg = nil
local meteorExpiresAt = 0
local nextMeteorAt = os.clock() + GameConfig.MeteorFirstDelaySeconds
local nameCache = {}   -- [userId] = kullanici adi (liderlik panosu)

local dataStore = nil
do
	local ok, result = pcall(function()
		return DataStoreService:GetDataStore("CrystalEggSave_v1")
	end)
	if ok then
		dataStore = result
	else
		warn("[GameServer] DataStore acilamadi, kayit olmadan devam ediliyor: " .. tostring(result))
	end
end

local leaderboardStores = {}
for _, stat in ipairs({ "Coins", "Speed", "Rebirths", "Fusions" }) do
	local ok, result = pcall(function()
		return DataStoreService:GetOrderedDataStore("CrystalEggTop_" .. stat .. "_v1")
	end)
	if ok then
		leaderboardStores[stat] = result
	else
		warn("[GameServer] Liderlik deposu acilamadi (" .. stat .. "): " .. tostring(result))
	end
end

----------------------------------------------------------------
-- Yardimcilar
----------------------------------------------------------------
local function notify(player, message)
	if player and player.Parent then
		notifyRemote:FireClient(player, message)
	end
end

local function notifyAll(message)
	for _, player in ipairs(Players:GetPlayers()) do
		notify(player, message)
	end
end

local function getRoot(player)
	local character = player and player.Character
	if not character then
		return nil
	end
	return character:FindFirstChild("HumanoidRootPart")
end

local function getHumanoid(player)
	local character = player and player.Character
	if not character then
		return nil
	end
	return character:FindFirstChildOfClass("Humanoid")
end

local function formatMoney(amount)
	return GameConfig.FormatNumber(amount)
end

-- Parcacik patlamasi (catlama, meteor, rebirth)
local function particleBurst(position, color, count)
	local part = Instance.new("Part")
	part.Name = "ParticleBurst"
	part.Size = Vector3.new(0.5, 0.5, 0.5)
	part.Position = position
	part.Transparency = 1
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.Parent = workspace

	local emitter = Instance.new("ParticleEmitter")
	emitter.Color = ColorSequence.new(color)
	emitter.Size = NumberSequence.new({
		NumberSequenceKeypoint.new(0, 0.9),
		NumberSequenceKeypoint.new(1, 0.1),
	})
	emitter.Speed = NumberRange.new(10, 20)
	emitter.Lifetime = NumberRange.new(0.6, 1.2)
	emitter.SpreadAngle = Vector2.new(180, 180)
	emitter.Acceleration = Vector3.new(0, -18, 0)
	emitter.Parent = part
	emitter:Emit(count or 40)
	Debris:AddItem(part, 2.5)
end

-- Ses cal (ID 0 ise hicbir sey yapmaz)
local function playSoundAt(position, soundId)
	if not soundId or soundId == 0 then
		return
	end
	local part = Instance.new("Part")
	part.Name = "SoundEmitter"
	part.Size = Vector3.new(0.5, 0.5, 0.5)
	part.Position = position
	part.Transparency = 1
	part.Anchored = true
	part.CanCollide = false
	part.CanQuery = false
	part.CanTouch = false
	part.Parent = workspace

	local sound = Instance.new("Sound")
	sound.SoundId = type(soundId) == "number" and "rbxassetid://" .. soundId or soundId
	sound.Volume = 0.7
	sound.Parent = part
	sound:Play()
	Debris:AddItem(part, 6)
end

local function isLuckActive(data)
	return data and data.LuckUntil and data.LuckUntil > os.time()
end

-- Toplam gelir carpani: rebirth x 2x Coins pass x VIP
local function incomeMultiplier(data)
	local multiplier = GameConfig.RebirthMultiplier(data.Rebirths or 0)
	if data.Passes and data.Passes.DoubleCoins then
		multiplier = multiplier * 2
	end
	if data.Passes and data.Passes.VIP then
		multiplier = multiplier * GameConfig.VipIncomeMultiplier
	end
	return multiplier
end

-- Yaratiklarin ham geliri (carpansiz) ve toplam gelir
local function creatureIncome(data)
	local income = 0
	for _, entry in ipairs(data.Creatures) do
		income = income + GameConfig.EntryIncome(entry)
	end
	return income
end

local function applyWalkSpeed(player)
	local data = playerData[player]
	local humanoid = getHumanoid(player)
	if not data or not humanoid then
		return
	end
	if data.FrozenUntil and data.FrozenUntil > os.clock() then
		humanoid.WalkSpeed = 0
		humanoid.JumpPower = 0
		humanoid.JumpHeight = 0
		return
	end
	humanoid.JumpPower = 50
	humanoid.JumpHeight = 7.2
	local walk = GameConfig.WalkSpeedFor(data.Speed)
	if data.Carrying then
		walk = walk * GameConfig.CarrySpeedMultiplier
	end
	humanoid.WalkSpeed = walk
end

-- Istemci "Place Egg" istemlerini bu attribute'a gore gosterir
local function setCarrying(player, data, egg)
	data.Carrying = egg
	if player.Parent then
		player:SetAttribute("Carrying", egg ~= nil)
	end
end

local function updateLeaderstats(player)
	local data = playerData[player]
	local leaderstats = player:FindFirstChild("leaderstats")
	if not data or not leaderstats then
		return
	end
	local coins = leaderstats:FindFirstChild("Coins")
	local speed = leaderstats:FindFirstChild("Speed")
	local rebirths = leaderstats:FindFirstChild("Rebirths")
	if coins then
		coins.Value = math.floor(data.Coins)
	end
	if speed then
		speed.Value = math.floor(data.Speed)
	end
	if rebirths then
		rebirths.Value = data.Rebirths
	end
end

local function penKey(baseId, penIndex)
	return baseId .. "_" .. penIndex
end

local function hasHatchingEgg(player)
	for _, info in pairs(eggInfo) do
		if info.State == "Placed" and info.OwnerUserId == player.UserId then
			return true
		end
	end
	return false
end

local function syncPlayer(player)
	local data = playerData[player]
	if not data then
		return
	end
	local treadmillCost = -1
	if data.TreadmillLevel < GameConfig.TreadmillMaxLevel then
		treadmillCost = GameConfig.TreadmillUpgradeCosts[data.TreadmillLevel]
	end
	local penCost = -1
	if data.Pens < GameConfig.PensPerBase then
		penCost = GameConfig.PenCosts[data.Pens + 1] or -1
	end
	local dailyLeft = GameConfig.DailyCooldownSeconds - (os.time() - data.LastDaily)
	if dailyLeft < 0 then
		dailyLeft = 0
	end
	local discovered = {}
	for creatureName in pairs(data.Discovered) do
		table.insert(discovered, creatureName)
	end
	local lockLeft = 0
	local lockCooldownLeft = 0
	if data.BaseId and bases[data.BaseId] then
		lockLeft = math.max(0, math.ceil(bases[data.BaseId].LockUntil - os.clock()))
	end
	if data.LockReadyAt then
		lockCooldownLeft = math.max(0, math.ceil(data.LockReadyAt - os.clock()))
	end
	syncRemote:FireClient(player, {
		Coins = math.floor(data.Coins),
		Speed = math.floor(data.Speed),
		Rebirths = data.Rebirths,
		RebirthCost = GameConfig.RebirthCost(data.Rebirths),
		IncomeMultiplier = incomeMultiplier(data),
		IncomePerSecond = math.floor(creatureIncome(data) * incomeMultiplier(data)),
		TreadmillLevel = data.TreadmillLevel,
		TreadmillMaxLevel = GameConfig.TreadmillMaxLevel,
		TreadmillCost = treadmillCost,
		TreadmillGain = GameConfig.TreadmillSpeedPerSecond[data.TreadmillLevel],
		Pens = data.Pens,
		MaxPens = GameConfig.PensPerBase,
		PenCost = penCost,
		DailyReward = GameConfig.DailyReward,
		DailySecondsLeft = dailyLeft,
		Discovered = discovered,
		LuckSecondsLeft = math.max(0, (data.LuckUntil or 0) - os.time()),
		LockSecondsLeft = lockLeft,
		LockCooldownLeft = lockCooldownLeft,
		HasHatchingEgg = hasHatchingEgg(player),
		Creatures = data.Creatures,
		Fusions = data.Fusions,
		SaveOk = data.LoadOk,
		PassesOwned = data.Passes,
	})
end

local function updatePenVisuals(baseId)
	local base = bases[baseId]
	if not base then
		return
	end
	local owner = base.Owner
	local data = owner and playerData[owner]
	for penIndex, pen in pairs(base.Pens) do
		local labelGui = pen:FindFirstChild("PenLabel")
		local label = labelGui and labelGui:FindFirstChild("Label")
		if data and penIndex <= data.Pens then
			pen.Color = Color3.fromRGB(240, 240, 245)
			if label then
				label.Text = "Pen " .. penIndex
			end
		elseif data then
			pen.Color = Color3.fromRGB(90, 90, 100)
			if label then
				label.Text = "Locked"
			end
		else
			pen.Color = Color3.fromRGB(200, 200, 205)
			if label then
				label.Text = "Pen " .. penIndex
			end
		end
	end
end

----------------------------------------------------------------
-- Kayit (DataStore) - prototip ile ayni depo/anahtar, yeni alanlar varsayilanli
----------------------------------------------------------------
local function defaultData()
	return {
		Coins = GameConfig.StartingCoins,
		Speed = GameConfig.StartingSpeed,
		TreadmillLevel = 1,
		Pens = GameConfig.StartingPens,
		Creatures = {},
		LastDaily = 0,
		Rebirths = 0,
		Discovered = {},       -- [yaratık adi] = true
		RedeemedCodes = {},    -- [kod] = true
		LastSeen = 0,
		LuckUntil = 0,
		ProcessedReceipts = {}, -- [purchaseId] = true
		ReceiptOrder = {},      -- purchaseId listesi, eskiden yeniye
		Fusions = 0,
		-- Oturum ici alanlar (kaydedilmez)
		BaseId = nil,
		Carrying = nil,
		Passes = {},
		FrozenUntil = 0,
		LockReadyAt = 0,
		LastBuyAt = 0,
		LastActionAt = 0,
		LastGateNotifyAt = 0,
		LastCatchAt = 0,
		LastBatAt = 0,
		LoadOk = false,
		PendingOfflineCoins = 0,
		OfflineGranted = false,
		Dirty = false,
	}
end

local function sanitizeData(raw)
	local data = defaultData()
	if type(raw) ~= "table" then
		return data
	end
	if type(raw.Coins) == "number" then
		data.Coins = math.max(0, raw.Coins)
	end
	if type(raw.Speed) == "number" then
		data.Speed = math.max(0, raw.Speed)
	end
	if type(raw.TreadmillLevel) == "number" then
		data.TreadmillLevel = math.clamp(math.floor(raw.TreadmillLevel), 1, GameConfig.TreadmillMaxLevel)
	end
	if type(raw.Pens) == "number" then
		data.Pens = math.clamp(math.floor(raw.Pens), GameConfig.StartingPens, GameConfig.PensPerBase)
	end
	if type(raw.LastDaily) == "number" then
		data.LastDaily = raw.LastDaily
	end
	if type(raw.Rebirths) == "number" then
		data.Rebirths = math.max(0, math.floor(raw.Rebirths))
	end
	if type(raw.Fusions) == "number" then
		data.Fusions = math.max(0, math.floor(raw.Fusions))
	end
	if type(raw.LastSeen) == "number" then
		data.LastSeen = raw.LastSeen
	end
	if type(raw.LuckUntil) == "number" then
		data.LuckUntil = raw.LuckUntil
	end
	if type(raw.Discovered) == "table" then
		for _, creatureName in ipairs(raw.Discovered) do
			if type(creatureName) == "string" and GameConfig.GetCreature(creatureName) then
				data.Discovered[creatureName] = true
			end
		end
	end
	if type(raw.RedeemedCodes) == "table" then
		for _, code in ipairs(raw.RedeemedCodes) do
			if type(code) == "string" then
				data.RedeemedCodes[code] = true
			end
		end
	end
	if type(raw.ProcessedReceipts) == "table" then
		for _, purchaseId in ipairs(raw.ProcessedReceipts) do
			if type(purchaseId) == "string" then
				data.ProcessedReceipts[purchaseId] = true
				table.insert(data.ReceiptOrder, purchaseId)
			end
		end
	end
	if type(raw.Creatures) == "table" then
		local usedPens = {}
		for _, entry in ipairs(raw.Creatures) do
			if type(entry) == "table" and type(entry.Name) == "string" and type(entry.Pen) == "number" then
				local creature = GameConfig.GetCreature(entry.Name)
				local penIndex = math.floor(entry.Pen)
				if creature and penIndex >= 1 and penIndex <= GameConfig.PensPerBase and not usedPens[penIndex] then
					usedPens[penIndex] = true
					local mutation = entry.Mutation
					if mutation ~= "Golden" and mutation ~= "Rainbow" then
						mutation = "Normal"
					end
					local clean = { Name = entry.Name, Mutation = mutation, Pen = penIndex }
					local power = entry.Power
					if type(power) == "number" and power > 0 and power < math.huge
						and type(entry.Partner) == "string" and GameConfig.GetCreature(entry.Partner)
						and type(entry.Tier) == "number" then
						clean.Power = power
						clean.Partner = entry.Partner
						clean.Tier = math.clamp(math.floor(entry.Tier), 2, GameConfig.MaxTier)
					end
					table.insert(data.Creatures, clean)
					data.Discovered[entry.Name] = true
				end
			end
		end
	end
	return data
end

local function loadData(player)
	local data = defaultData()
	if not dataStore then
		return data
	end
	local ok, raw
	for attempt = 1, 3 do
		ok, raw = pcall(function()
			return dataStore:GetAsync("player_" .. player.UserId)
		end)
		if ok or not player.Parent then
			break
		end
		task.wait(attempt)
	end
	if ok then
		data = sanitizeData(raw)
		data.LoadOk = true
	else
		warn("[GameServer] " .. player.Name .. " verisi yuklenemedi (Studio API kapali olabilir): " .. tostring(raw))
		data.LoadOk = false
	end
	return data
end

-- Kaydeder; yalnizca veri gercekten yazildiysa true doner.
local function saveData(player)
	local data = playerData[player]
	if not data or not dataStore or not data.LoadOk then
		return false
	end
	data.Dirty = false
	local discovered = {}
	for creatureName in pairs(data.Discovered) do
		table.insert(discovered, creatureName)
	end
	local redeemed = {}
	for code in pairs(data.RedeemedCodes) do
		table.insert(redeemed, code)
	end
	local receipts = {}
	for i = math.max(1, #data.ReceiptOrder - 199), #data.ReceiptOrder do
		table.insert(receipts, data.ReceiptOrder[i]) -- en yeni 200 makbuz
	end
	local toSave = {
		Coins = data.Coins,
		Speed = data.Speed,
		TreadmillLevel = data.TreadmillLevel,
		Pens = data.Pens,
		Creatures = data.Creatures,
		LastDaily = data.LastDaily,
		Rebirths = data.Rebirths,
		Discovered = discovered,
		RedeemedCodes = redeemed,
		LastSeen = data.OfflineGranted and os.time() or data.LastSeen,
		Fusions = data.Fusions,
		LuckUntil = data.LuckUntil,
		ProcessedReceipts = receipts,
	}
	local ok, err = pcall(function()
		dataStore:SetAsync("player_" .. player.UserId, toSave)
	end)
	if not ok then
		warn("[GameServer] " .. player.Name .. " verisi kaydedilemedi: " .. tostring(err))
		data.Dirty = true
	end
	return ok
end

-- Siradan degisiklikler: ana dongu toplu olarak kaydeder (DataStore limiti icin)
local function requestSave(player)
	local data = playerData[player]
	if data then
		data.Dirty = true
	end
end

-- Cevrimdisi kazanc hesabi (giriste bir kez)
local function grantOfflineEarnings(player, data)
	data.OfflineGranted = true
	if not data.LastSeen or data.LastSeen <= 0 then
		return
	end
	local elapsed = os.time() - data.LastSeen
	if elapsed < GameConfig.OfflineMinSeconds then
		return
	end
	local capped = math.min(elapsed, GameConfig.OfflineMaxSeconds)
	local perSecond = creatureIncome(data) * incomeMultiplier(data)
	local earned = math.floor(perSecond * capped * GameConfig.OfflineEfficiency)
	if earned > 0 then
		data.Coins = data.Coins + earned
		data.PendingOfflineCoins = earned
	end
end

----------------------------------------------------------------
-- Game pass sahipligi
----------------------------------------------------------------
local function refreshVipTag(player)
	local data = playerData[player]
	local character = player.Character
	if not data or not character then
		return
	end
	local head = character:FindFirstChild("Head")
	if not head then
		return
	end
	local existingTag = head:FindFirstChild("VipTag")
	if data.Passes and data.Passes.VIP then
		if not existingTag then
			local gui = Instance.new("BillboardGui")
			gui.Name = "VipTag"
			gui.Size = UDim2.fromOffset(110, 34)
			gui.StudsOffset = Vector3.new(0, 2.6, 0)
			gui.MaxDistance = 80
			gui.Parent = head
			local label = Instance.new("TextLabel")
			label.Size = UDim2.fromScale(1, 1)
			label.BackgroundTransparency = 0.25
			label.BackgroundColor3 = Color3.fromRGB(60, 45, 0)
			label.Text = "VIP"
			label.TextColor3 = Color3.fromRGB(255, 215, 60)
			label.Font = Enum.Font.FredokaOne
			label.TextScaled = true
			label.Parent = gui
			local corner = Instance.new("UICorner")
			corner.CornerRadius = UDim.new(0, 8)
			corner.Parent = label
		end
	elseif existingTag then
		existingTag:Destroy()
	end
end

local function applyPassPerks(player)
	local data = playerData[player]
	if not data then
		return
	end
	if data.Passes.ExtraPen and data.Pens < GameConfig.PensPerBase then
		data.Pens = GameConfig.PensPerBase
		if data.BaseId then
			updatePenVisuals(data.BaseId)
		end
	end
	refreshVipTag(player)
	syncPlayer(player)
end

local function checkGamePasses(player)
	local data = playerData[player]
	if not data then
		return
	end
	for passKey, passDef in pairs(GameConfig.GamePasses) do
		if passDef.Id and passDef.Id > 0 then
			local ok, owns = pcall(function()
				return MarketplaceService:UserOwnsGamePassAsync(player.UserId, passDef.Id)
			end)
			if ok and owns then
				data.Passes[passKey] = true
			end
		end
	end
	if player.Parent then
		applyPassPerks(player)
	end
end

MarketplaceService.PromptGamePassPurchaseFinished:Connect(function(player, passId, purchased)
	if not purchased then
		return
	end
	local data = playerData[player]
	if not data then
		return
	end
	for passKey, passDef in pairs(GameConfig.GamePasses) do
		if passDef.Id == passId then
			data.Passes[passKey] = true
			notify(player, passDef.Name .. " activated! Thank you!")
		end
	end
	applyPassPerks(player)
end)

----------------------------------------------------------------
-- Yaratik modeli (cok parcali)
----------------------------------------------------------------
local function createCreatureModel(baseId, entry)
	local creature = GameConfig.GetCreature(entry.Name)
	local base = bases[baseId]
	local pen = base and base.Pens[entry.Pen]
	if not creature or not pen then
		return nil
	end
	local rarityColor = GameConfig.Rarities[creature.Rarity].Color
	local model = Models.Creature({
		Creature = creature,
		Partner = entry.Partner and GameConfig.GetCreature(entry.Partner),
		Mutation = entry.Mutation,
		Tier = entry.Tier,
		RarityColor = rarityColor,
	}, pen.Position + Vector3.new(0, pen.Size.Y / 2, 0))
	model:SetAttribute("BaseId", baseId)
	model:SetAttribute("PenIndex", entry.Pen)
	model.Parent = creaturesFolder

	local income = GameConfig.EntryIncome(entry)
	local title = GameConfig.EntryTitle(entry)
	if entry.Tier then
		title = title .. " " .. string.rep("*", entry.Tier)
	end

	local gui = Instance.new("BillboardGui")
	gui.Name = "CreatureLabel"
	gui.Size = UDim2.fromOffset(200, 56)
	gui.StudsOffset = Vector3.new(0, model:GetAttribute("Height") * 0.75 + 1.2, 0)
	gui.MaxDistance = 110
	gui.Parent = model.PrimaryPart

	local label = Instance.new("TextLabel")
	label.Name = "Label"
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 0.35
	label.BackgroundColor3 = Color3.fromRGB(20, 20, 35)
	label.Text = title .. "\n$" .. formatMoney(income) .. "/s"
	label.TextColor3 = GameConfig.Rarities[creature.Rarity].Color
	label.Font = Enum.Font.FredokaOne
	label.TextScaled = true
	label.TextWrapped = true
	label.Parent = gui

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 8)
	corner.Parent = label

	return model
end

----------------------------------------------------------------
-- Yumurtalar
----------------------------------------------------------------
local function rollCreature(zone, weightsOverride)
	local totalWeight = 0
	local weights = {}
	for i, creature in ipairs(zone.Creatures) do
		local weight
		if weightsOverride then
			weight = weightsOverride[creature.Rarity] or 0
		else
			weight = GameConfig.Rarities[creature.Rarity].Weight
		end
		weights[i] = weight
		totalWeight = totalWeight + weight
	end
	if totalWeight <= 0 then
		return zone.Creatures[1]
	end
	local roll = math.random() * totalWeight
	local running = 0
	for i, creature in ipairs(zone.Creatures) do
		running = running + weights[i]
		if roll <= running then
			return creature
		end
	end
	return zone.Creatures[1]
end

local function rollMutation(mutationList)
	local total = 0
	for _, mutation in ipairs(mutationList) do
		total = total + mutation.Chance
	end
	local roll = math.random() * total
	local running = 0
	for _, mutation in ipairs(mutationList) do
		running = running + mutation.Chance
		if roll <= running then
			return mutation.Name
		end
	end
	return "Normal"
end

-- Luck Potion: catlayan NORMAL yumurtaya mutasyon sansi (olasiliklar magazada yazar)
local function rollLuck()
	local roll = math.random() * 100
	if roll < GameConfig.LuckRainbowChance then
		return "Rainbow"
	elseif roll < GameConfig.LuckRainbowChance + GameConfig.LuckGoldenChance then
		return "Golden"
	end
	return "Normal"
end

local onEggPrompt -- asagida tanimlanir (ileri bildirim)

local function eggTitle(info)
	if info.Mutation ~= "Normal" then
		return info.Mutation .. " " .. info.Rarity .. " Egg"
	end
	return info.Rarity .. " Egg"
end

local function createEgg(creature, mutation, zoneName, nestId, position, state, scale)
	local egg = Models.Egg(GameConfig.Rarities[creature.Rarity].Color, creature.Rarity, mutation, scale)
	egg.CFrame = CFrame.new(position)
	egg:SetAttribute("ZoneName", zoneName)
	egg:SetAttribute("Rarity", creature.Rarity)
	egg:SetAttribute("Mutation", mutation)
	egg.Parent = eggsFolder

	local gui = Instance.new("BillboardGui")
	gui.Name = "EggLabel"
	gui.Size = UDim2.fromOffset(180, 42)
	gui.StudsOffset = Vector3.new(0, 3.4 * (scale or 1), 0)
	gui.MaxDistance = 100
	gui.Parent = egg

	local label = Instance.new("TextLabel")
	label.Name = "Label"
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 0.35
	label.BackgroundColor3 = Color3.fromRGB(20, 20, 35)
	label.TextColor3 = GameConfig.Rarities[creature.Rarity].Color
	label.Font = Enum.Font.FredokaOne
	label.TextScaled = true
	label.TextWrapped = true
	label.Parent = gui

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 8)
	corner.Parent = label

	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "EggPrompt"
	prompt.ActionText = "Steal Egg"
	prompt.ObjectText = creature.Rarity .. " Egg"
	prompt.HoldDuration = 0.3
	prompt.MaxActivationDistance = 11
	prompt.RequiresLineOfSight = false
	prompt.Parent = egg

	local info = {
		CreatureName = creature.Name,
		Rarity = creature.Rarity,
		Mutation = mutation,
		ZoneName = zoneName,
		HomeNestId = nestId,
		State = state,
		Carrier = nil,
		OwnerUserId = nil,
		BaseId = nil,
		PenIndex = nil,
		HatchAt = 0,
		DroppedAt = 0,
		Prompt = prompt,
		Label = label,
	}
	eggInfo[egg] = info
	label.Text = eggTitle(info)

	prompt.Triggered:Connect(function(player)
		onEggPrompt(egg, player)
	end)

	return egg
end

local function scheduleNestRespawn(nestId)
	local nest = nestId and nests[nestId]
	if nest and not nest.Egg then
		nest.RespawnAt = os.clock() + GameConfig.EggRespawnSeconds
	end
end

local function destroyEgg(egg)
	local info = eggInfo[egg]
	if not info then
		egg:Destroy()
		return
	end
	if info.State == "Placed" and info.BaseId and info.PenIndex then
		local occupant = penOccupant[penKey(info.BaseId, info.PenIndex)]
		if occupant and occupant.Instance == egg then
			penOccupant[penKey(info.BaseId, info.PenIndex)] = nil
		end
	end
	if info.Carrier then
		local carrierData = playerData[info.Carrier]
		if carrierData and carrierData.Carrying == egg then
			setCarrying(info.Carrier, carrierData, nil)
			applyWalkSpeed(info.Carrier)
		end
	end
	if info.HomeNestId then
		local nest = nests[info.HomeNestId]
		if nest and nest.Egg == egg then
			nest.Egg = nil
			scheduleNestRespawn(info.HomeNestId)
		end
	end
	if meteorEgg == egg then
		meteorEgg = nil
	end
	eggInfo[egg] = nil
	egg:Destroy()
end

local function detachEgg(egg)
	local info = eggInfo[egg]
	if info and info.Carrier then
		local carrier = info.Carrier
		local carrierData = playerData[carrier]
		if carrierData and carrierData.Carrying == egg then
			setCarrying(carrier, carrierData, nil)
		end
		info.Carrier = nil
		applyWalkSpeed(carrier)
	end
	for _, child in ipairs(egg:GetChildren()) do
		if child.ClassName == "WeldConstraint" then
			child:Destroy()
		end
	end
	egg.Anchored = true
	egg.CanCollide = false
end

-- Yumurtayi yere birak (sopa/tuzak/olum); baskasi alabilir, 60 sn sonra kaybolur
local function dropEgg(egg, position)
	local info = eggInfo[egg]
	if not info then
		return
	end
	if not egg.Parent or position.Y < -20 then
		destroyEgg(egg) -- bosluga dusmus; yuva yeni yumurta uretsin
		return
	end
	detachEgg(egg)
	info.State = "Dropped"
	info.DroppedAt = os.clock()
	egg.CFrame = CFrame.new(position + Vector3.new(0, 0.5, 0))
	info.Prompt.Enabled = true
	info.Prompt.ActionText = "Pick Up Egg"
	info.Label.Text = eggTitle(info)
end

-- Yumurtayi yuvaya geri gonder; yuva doluysa yere birak
local function sendEggHome(egg)
	local info = eggInfo[egg]
	if not info then
		return
	end
	if not egg.Parent then
		destroyEgg(egg)
		return
	end
	local carrierRoot = info.Carrier and getRoot(info.Carrier)
	local dropPosition = carrierRoot and carrierRoot.Position or egg.Position
	detachEgg(egg)
	local nest = info.HomeNestId and nests[info.HomeNestId]
	if nest and (nest.Egg == nil or nest.Egg == egg) then
		nest.Egg = egg
		info.State = "Nest"
		nest.SpawnedAt = os.clock()
		egg.CFrame = CFrame.new(nest.Part.Position + Vector3.new(0, 2.1, 0))
		info.Prompt.Enabled = true
		info.Prompt.ActionText = "Steal Egg"
		info.Label.Text = eggTitle(info)
	elseif info.ZoneName == "Meteor" then
		destroyEgg(egg)
	else
		dropEgg(egg, dropPosition)
	end
end

local function spawnNestEgg(nestId)
	local nest = nests[nestId]
	if not nest or nest.Egg then
		return
	end
	local zone = GameConfig.GetZone(nest.ZoneName)
	if not zone then
		return
	end
	local creature = rollCreature(zone, nil)
	local mutation = rollMutation(GameConfig.Mutations)
	local egg = createEgg(creature, mutation, nest.ZoneName, nestId,
		nest.Part.Position + Vector3.new(0, 2.1, 0), "Nest")
	nest.Egg = egg
	nest.SpawnedAt = os.clock()
	nest.RespawnAt = 0
end

local function pickupEgg(egg, player)
	local info = eggInfo[egg]
	local data = playerData[player]
	local root = getRoot(player)
	local humanoid = getHumanoid(player)
	if not info or not data or not root or not humanoid or humanoid.Health <= 0 then
		return false
	end
	if info.State == "Placed" and info.BaseId and info.PenIndex then
		local occupant = penOccupant[penKey(info.BaseId, info.PenIndex)]
		if occupant and occupant.Instance == egg then
			penOccupant[penKey(info.BaseId, info.PenIndex)] = nil
		end
		if info.OwnerUserId and info.OwnerUserId ~= player.UserId then
			local owner = Players:GetPlayerByUserId(info.OwnerUserId)
			if owner then
				notify(owner, "Someone stole your hatching egg!")
			end
		end
		info.OwnerUserId = nil
		info.BaseId = nil
		info.PenIndex = nil
		info.Lucky = nil
	end
	if meteorEgg == egg then
		meteorEgg = nil
	end

	info.State = "Carried"
	info.Carrier = player
	info.CarriedAt = os.clock()
	setCarrying(player, data, egg)

	egg.Anchored = false
	egg.CanCollide = false
	egg.Massless = true
	egg.CFrame = root.CFrame * CFrame.new(0, 0.6, -2.7)

	local weld = Instance.new("WeldConstraint")
	weld.Part0 = root
	weld.Part1 = egg
	weld.Parent = egg

	info.Prompt.Enabled = false
	info.Label.Text = eggTitle(info) .. "\nTake it to your base!"
	applyWalkSpeed(player)
	playSoundAt(root.Position, GameConfig.Sounds.Steal)
	notify(player, "Egg stolen! Carry it to an empty pen in your base. Watch out for the Guardian!")
	return true
end

onEggPrompt = function(egg, player)
	local info = eggInfo[egg]
	local data = playerData[player]
	local root = getRoot(player)
	if not info or not data or not root then
		return
	end
	if info.State == "Carried" then
		return
	end
	if (root.Position - egg.Position).Magnitude > 16 then
		return
	end
	if data.Carrying then
		notify(player, "You are already carrying an egg!")
		return
	end
	if info.State == "Nest" then
		local zone = zones[info.ZoneName]
		if zone and data.Speed < zone.RequiredSpeed then
			notify(player, "You need " .. GameConfig.FormatNumber(zone.RequiredSpeed) ..
				" Speed to steal here! Train on your treadmill.")
			return
		end
	end
	if info.State == "Placed" and info.OwnerUserId == player.UserId then
		notify(player, "This is your egg! It hatches in " ..
			math.max(1, math.ceil(info.HatchAt - os.clock())) .. "s.")
		return
	end
	if info.State == "Placed" and info.BaseId then
		local base = bases[info.BaseId]
		if base and base.LockUntil > os.clock() and base.Owner ~= player then
			notify(player, "This base is LOCKED! You cannot steal right now.")
			return
		end
	end
	pickupEgg(egg, player)
end

local function placeEgg(egg, player, baseId, penIndex)
	local info = eggInfo[egg]
	local creature = GameConfig.GetCreature(info.CreatureName)
	local pen = bases[baseId].Pens[penIndex]

	detachEgg(egg)
	info.State = "Placed"
	info.OwnerUserId = player.UserId
	info.BaseId = baseId
	info.PenIndex = penIndex
	info.HatchAt = os.clock() + creature.HatchSeconds
	info.Lucky = isLuckActive(playerData[player])

	egg.CFrame = CFrame.new(pen.Position + Vector3.new(0, 1.7, 0))
	penOccupant[penKey(baseId, penIndex)] = { Type = "Egg", Instance = egg }

	info.Prompt.Enabled = true
	info.Prompt.ActionText = "Steal Egg"
	info.Prompt.ObjectText = "Hatching Egg"
	info.Label.Text = "Hatching... " .. creature.HatchSeconds .. "s"

	if info.HomeNestId then
		local nest = nests[info.HomeNestId]
		if nest and nest.Egg == egg then
			nest.Egg = nil
		end
		scheduleNestRespawn(info.HomeNestId)
		info.HomeNestId = nil
	end

	applyWalkSpeed(player)
	syncPlayer(player)
	notify(player, "Egg placed! It hatches in " .. creature.HatchSeconds .. "s. Guard it - others can steal it!")
end

local function hatchEgg(egg)
	local info = eggInfo[egg]
	if not info or info.State ~= "Placed" then
		return
	end
	local creature, zone = GameConfig.GetCreature(info.CreatureName)
	local baseId = info.BaseId
	local penIndex = info.PenIndex
	local owner = info.OwnerUserId and Players:GetPlayerByUserId(info.OwnerUserId)
	local eggPosition = egg.Position

	local ownerData = owner and playerData[owner]
	local luckyHatch = false
	if info.Mutation == "Normal" and (info.Lucky or isLuckActive(ownerData)) then
		info.Mutation = rollLuck()
		luckyHatch = info.Mutation ~= "Normal"
	end
	local entry = { Name = info.CreatureName, Mutation = info.Mutation, Pen = penIndex }
	local model = createCreatureModel(baseId, entry)
	penOccupant[penKey(baseId, penIndex)] = { Type = "Creature", Instance = model }

	particleBurst(eggPosition, GameConfig.Rarities[creature.Rarity].Color, 50)
	playSoundAt(eggPosition, GameConfig.Sounds.Hatch)

	if ownerData then
		local data = ownerData
		table.insert(data.Creatures, entry)
		local income = GameConfig.EntryIncome(entry)
		notify(owner, (luckyHatch and "LUCKY " .. info.Mutation .. "! " or "") .. "Your " .. info.CreatureName .. " hatched! +$" .. formatMoney(income) .. "/s")

		-- Koleksiyon/Index: ilk kesif odulu
		if not data.Discovered[info.CreatureName] then
			data.Discovered[info.CreatureName] = true
			local coinReward = math.max(100, math.floor(creature.Income * 30))
			local speedReward = 100 + math.floor((zone and zone.RequiredSpeed or 0) * 0.05)
			data.Coins = data.Coins + coinReward
			data.Speed = data.Speed + speedReward
			notify(owner, "NEW discovery: " .. info.CreatureName ..
				"! Index reward: +$" .. formatMoney(coinReward) .. " and +" ..
				formatMoney(speedReward) .. " Speed!")
			applyWalkSpeed(owner)
		end
		updateLeaderstats(owner)
		syncPlayer(owner)
		requestSave(owner)
	end

	info.State = "Hatched"
	eggInfo[egg] = nil
	egg:Destroy()
end

-- Yuva pedlerine yerlestirme promptu ekle
for baseId, base in pairs(bases) do
	for penIndex, pen in pairs(base.Pens) do
		local prompt = Instance.new("ProximityPrompt")
		prompt.Name = "PlacePrompt"
		prompt.ActionText = "Place Egg"
		prompt.ObjectText = "Pen " .. penIndex
		prompt.HoldDuration = 0.2
		prompt.MaxActivationDistance = 11
		prompt.RequiresLineOfSight = false
		prompt.Parent = pen

		local capturedBaseId = baseId
		local capturedPenIndex = penIndex
		local capturedPen = pen
		prompt.Triggered:Connect(function(player)
			local data = playerData[player]
			local root = getRoot(player)
			if not data or not root then
				return
			end
			if (root.Position - capturedPen.Position).Magnitude > 16 then
				return
			end
			if bases[capturedBaseId].Owner ~= player then
				notify(player, "This is not your base!")
				return
			end
			if capturedPenIndex > data.Pens then
				notify(player, "This pen is locked. Buy it in the Shop!")
				return
			end
			if penOccupant[penKey(capturedBaseId, capturedPenIndex)] then
				notify(player, "This pen is full! Sell or fuse creatures in the PETS menu.")
				return
			end
			if not data.Carrying then
				notify(player, "Bring a stolen egg here first!")
				return
			end
			placeEgg(data.Carrying, player, capturedBaseId, capturedPenIndex)
		end)
	end
end

----------------------------------------------------------------
-- Us atama / bosaltma / kilit
----------------------------------------------------------------
local function clearBaseContents(baseId)
	for penIndex = 1, GameConfig.PensPerBase do
		local occupant = penOccupant[penKey(baseId, penIndex)]
		if occupant then
			if occupant.Type == "Egg" and occupant.Instance then
				local info = eggInfo[occupant.Instance]
				if info then
					info.State = "Removed"
					eggInfo[occupant.Instance] = nil
				end
				occupant.Instance:Destroy()
			elseif occupant.Instance then
				occupant.Instance:Destroy()
			end
			penOccupant[penKey(baseId, penIndex)] = nil
		end
	end
end

local function setShieldVisible(base, visible)
	if base.Shield then
		base.Shield.Transparency = visible and 0.65 or 1
	end
end

local function assignBase(player)
	local data = playerData[player]
	for baseId = 1, GameConfig.BaseCount do
		if not bases[baseId].Owner then
			bases[baseId].Owner = player
			bases[baseId].LockUntil = 0
			setShieldVisible(bases[baseId], false)
			data.BaseId = baseId
			player:SetAttribute("BaseId", baseId)
			bases[baseId].SignLabel.Text = player.DisplayName .. "'s Base"
			updatePenVisuals(baseId)
			for _, entry in ipairs(data.Creatures) do
				local model = createCreatureModel(baseId, entry)
				if model then
					penOccupant[penKey(baseId, entry.Pen)] = { Type = "Creature", Instance = model }
				end
			end
			return baseId
		end
	end
	notify(player, "All bases are taken! Please wait or join another server.")
	return nil
end

local function releaseBase(player)
	local data = playerData[player]
	if not data or not data.BaseId then
		return
	end
	local baseId = data.BaseId
	clearBaseContents(baseId)
	bases[baseId].Owner = nil
	bases[baseId].LockUntil = 0
	setShieldVisible(bases[baseId], false)
	bases[baseId].SignLabel.Text = "Empty Base"
	data.BaseId = nil
	updatePenVisuals(baseId)
end

----------------------------------------------------------------
-- Yaratik satma ve birlestirme
----------------------------------------------------------------
local function findCreature(data, penIndex)
	for index, entry in ipairs(data.Creatures) do
		if entry.Pen == penIndex then
			return entry, index
		end
	end
	return nil, nil
end

local function removeCreature(data, penIndex)
	local entry, index = findCreature(data, penIndex)
	if not entry then
		return nil
	end
	table.remove(data.Creatures, index)
	if data.BaseId then
		local key = penKey(data.BaseId, penIndex)
		local occupant = penOccupant[key]
		if occupant and occupant.Type == "Creature" then
			if occupant.Instance then
				occupant.Instance:Destroy()
			end
			penOccupant[key] = nil
		end
	end
	return entry
end

local function sellCreature(player, data, penIndex)
	local entry = removeCreature(data, penIndex)
	if not entry then
		notify(player, "There is no creature in that pen.")
		return
	end
	local price = GameConfig.SellPrice(entry)
	data.Coins = data.Coins + price
	notify(player, "Sold " .. GameConfig.EntryTitle(entry) .. " for $" .. formatMoney(price) .. ". Pen " .. penIndex .. " is free!")
end

local function fuseCreatures(player, data, penA, penB)
	local a, b = findCreature(data, penA), findCreature(data, penB)
	if not a or not b or a == b then
		notify(player, "Pick two different creatures to fuse.")
		return
	end
	if not GameConfig.CanFuse(a, b) then
		notify(player, "Mega creatures cannot be fused again!")
		return
	end
	local cost = GameConfig.FusionCost(a, b)
	if data.Coins < cost then
		notify(player, "Fusion needs $" .. formatMoney(cost) .. "!")
		return
	end
	data.Coins = data.Coins - cost
	local result = GameConfig.FuseEntries(a, b)
	removeCreature(data, penA)
	removeCreature(data, penB)
	result.Pen = math.min(penA, penB)
	table.insert(data.Creatures, result)
	data.Fusions = data.Fusions + 1
	if data.BaseId then
		local model = createCreatureModel(data.BaseId, result)
		penOccupant[penKey(data.BaseId, result.Pen)] = { Type = "Creature", Instance = model }
		local position = bases[data.BaseId].Pens[result.Pen].Position + Vector3.new(0, 3, 0)
		particleBurst(position, Color3.fromRGB(225, 140, 255), 80)
		playSoundAt(position, GameConfig.Sounds.Fuse)
	end
	local title = GameConfig.EntryTitle(result)
	notify(player, "FUSION! You made a " .. title .. ": +$" .. formatMoney(result.Power) .. "/s")
	if result.Tier >= GameConfig.MaxTier then
		notifyAll(player.DisplayName .. " fused a " .. title .. "!")
	end
end

----------------------------------------------------------------
-- PvP araclari: sopa (Bat) ve tuzak (Trap)
----------------------------------------------------------------
local function swingBat(player)
	local data = playerData[player]
	local root = getRoot(player)
	if not data or not root then
		return
	end
	local now = os.clock()
	if now - data.LastBatAt < GameConfig.BatCooldownSeconds then
		return
	end
	data.LastBatAt = now

	local bestVictim = nil
	local bestDistance = GameConfig.BatRange
	for _, other in ipairs(Players:GetPlayers()) do
		if other ~= player then
			local otherRoot = getRoot(other)
			local otherHumanoid = getHumanoid(other)
			if otherRoot and otherHumanoid and otherHumanoid.Health > 0 then
				local offset = otherRoot.Position - root.Position
				local distance = offset.Magnitude
				if distance < bestDistance and distance > 0.1 then
					local facing = root.CFrame.LookVector:Dot(offset.Unit)
					if facing > 0.1 then
						bestDistance = distance
						bestVictim = other
					end
				end
			end
		end
	end

	if not bestVictim then
		return
	end
	local victimRoot = getRoot(bestVictim)
	local victimData = playerData[bestVictim]
	if not victimRoot or not victimData then
		return
	end
	local away = victimRoot.Position - root.Position
	away = Vector3.new(away.X, 0, away.Z)
	if away.Magnitude > 0.1 then
		knockbackRemote:FireClient(bestVictim, away.Unit * GameConfig.BatKnockback + Vector3.new(0, 35, 0))
	end
	particleBurst(victimRoot.Position, Color3.fromRGB(255, 220, 90), 18)
	playSoundAt(victimRoot.Position, GameConfig.Sounds.Bat)
	if victimData.Carrying then
		local egg = victimData.Carrying
		dropEgg(egg, victimRoot.Position)
		notify(bestVictim, player.DisplayName .. " bonked you! You dropped the egg!")
		notify(player, "Bonk! " .. bestVictim.DisplayName .. " dropped their egg!")
	end
end

local function placeTrap(player, trapTool)
	local data = playerData[player]
	local root = getRoot(player)
	if not data or not root or not trapTool then
		return
	end
	local count = trapTool:GetAttribute("TrapCount") or 0
	if count <= 0 then
		notify(player, "No traps left! They refill every " .. GameConfig.TrapRefillSeconds .. "s.")
		return
	end
	count = count - 1
	trapTool:SetAttribute("TrapCount", count)
	trapTool.Name = "Trap x" .. count

	local trapPosition = root.Position + root.CFrame.LookVector * 4
	trapPosition = Vector3.new(trapPosition.X, 1.4, trapPosition.Z)

	local trap = Instance.new("Part")
	trap.Name = "Trap"
	trap.Shape = Enum.PartType.Cylinder
	trap.Size = Vector3.new(0.8, 6, 6)
	trap.CFrame = CFrame.new(trapPosition) * CFrame.Angles(0, 0, math.rad(90))
	trap.Color = Color3.fromRGB(255, 90, 90)
	trap.Material = Enum.Material.Neon
	trap.Transparency = 0.35
	trap.Anchored = true
	trap.CanCollide = false
	trap:SetAttribute("OwnerUserId", player.UserId)
	trap.Parent = trapsFolder

	local triggered = false
	trap.Touched:Connect(function(hit)
		if triggered then
			return
		end
		local character = hit and hit.Parent
		local victim = character and Players:GetPlayerFromCharacter(character)
		if not victim or victim == player then
			return
		end
		local victimData = playerData[victim]
		local victimRoot = getRoot(victim)
		if not victimData or not victimRoot then
			return
		end
		if not victimData.Carrying then
			return -- tuzak sadece yumurta tasiyani yakalar
		end
		triggered = true
		local egg = victimData.Carrying
		dropEgg(egg, victimRoot.Position)
		victimData.FrozenUntil = os.clock() + GameConfig.TrapFreezeSeconds
		applyWalkSpeed(victim)
		particleBurst(victimRoot.Position, Color3.fromRGB(140, 220, 255), 30)
		notify(victim, "You stepped on " .. player.DisplayName .. "'s trap! Frozen!")
		notify(player, "Your trap caught " .. victim.DisplayName .. "!")
		trap:Destroy()
	end)

	Debris:AddItem(trap, GameConfig.TrapLifetimeSeconds)
	notify(player, "Trap placed! (" .. count .. " left)")
end

local function giveTools(player)
	local backpack = player:FindFirstChildOfClass("Backpack")
	if not backpack then
		return
	end

	if not backpack:FindFirstChild("Bat") and not (player.Character and player.Character:FindFirstChild("Bat")) then
		local bat = Instance.new("Tool")
		bat.Name = "Bat"
		bat.ToolTip = "Bonk egg thieves!"
		bat.RequiresHandle = true
		bat.CanBeDropped = false
		local handle = Instance.new("Part")
		handle.Name = "Handle"
		handle.Size = Vector3.new(0.55, 3.4, 0.55)
		handle.Color = Color3.fromRGB(200, 150, 90)
		handle.Material = Enum.Material.Wood
		handle.CanCollide = false
		handle.Massless = true
		handle.Parent = bat
		local crystalTip = Instance.new("Part")
		crystalTip.Name = "CrystalTip"
		crystalTip.Size = Vector3.new(0.9, 1.2, 0.9)
		crystalTip.Color = Color3.fromRGB(170, 240, 255)
		crystalTip.Material = Enum.Material.Neon
		crystalTip.CanCollide = false
		crystalTip.Massless = true
		crystalTip.CFrame = handle.CFrame * CFrame.new(0, 2.2, 0)
		crystalTip.Parent = bat
		local weld = Instance.new("WeldConstraint")
		weld.Part0 = handle
		weld.Part1 = crystalTip
		weld.Parent = crystalTip
		bat.Parent = backpack
		bat.Activated:Connect(function()
			swingBat(player)
		end)
	end

	local existingTrap = backpack:FindFirstChild("Trap")
		or (player.Character and player.Character:FindFirstChild("Trap"))
	if not existingTrap then
		-- Adi "Trap xN" oldugu icin ayrica ara
		for _, container in ipairs({ backpack, player.Character }) do
			if container then
				for _, child in ipairs(container:GetChildren()) do
					if child:IsA("Tool") and child:GetAttribute("IsTrapTool") then
						existingTrap = child
					end
				end
			end
		end
	end
	if not existingTrap then
		local trapTool = Instance.new("Tool")
		trapTool.Name = "Trap x" .. GameConfig.TrapCount
		trapTool.ToolTip = "Freeze egg thieves!"
		trapTool.RequiresHandle = true
		trapTool.CanBeDropped = false
		trapTool:SetAttribute("IsTrapTool", true)
		trapTool:SetAttribute("TrapCount", GameConfig.TrapCount)
		local handle = Instance.new("Part")
		handle.Name = "Handle"
		handle.Size = Vector3.new(1.4, 0.5, 1.4)
		handle.Color = Color3.fromRGB(255, 90, 90)
		handle.Material = Enum.Material.Neon
		handle.CanCollide = false
		handle.Massless = true
		handle.Parent = trapTool
		trapTool.Parent = backpack
		trapTool.Activated:Connect(function()
			placeTrap(player, trapTool)
		end)
	end
end

local function refillTraps(player)
	local containers = { player:FindFirstChildOfClass("Backpack"), player.Character }
	for _, container in ipairs(containers) do
		if container then
			for _, child in ipairs(container:GetChildren()) do
				if child:IsA("Tool") and child:GetAttribute("IsTrapTool") then
					child:SetAttribute("TrapCount", GameConfig.TrapCount)
					child.Name = "Trap x" .. GameConfig.TrapCount
				end
			end
		end
	end
end

----------------------------------------------------------------
-- Oyuncu giris / cikis
----------------------------------------------------------------
local function onCharacterAdded(player, character)
	local root = character:WaitForChild("HumanoidRootPart", 10)
	local humanoid = character:WaitForChild("Humanoid", 10)
	if not root or not humanoid then
		return
	end
	local waited = 0
	while (not playerData[player] or not playerData[player].BaseId) and waited < 10 do
		task.wait(0.2)
		waited = waited + 0.2
	end
	local data = playerData[player]
	if data and data.BaseId then
		local floorPos = bases[data.BaseId].Floor.Position
		local spawnPos = floorPos + Vector3.new(0, 4, -15)
		root.CFrame = CFrame.lookAt(spawnPos, spawnPos + Vector3.new(0, 0, -1))
	end
	applyWalkSpeed(player)
	giveTools(player)
	refreshVipTag(player)

	humanoid.Died:Connect(function()
		local diedData = playerData[player]
		if diedData and diedData.Carrying then
			local egg = diedData.Carrying
			local deathRoot = getRoot(player)
			notify(player, "You dropped the egg!")
			if deathRoot then
				dropEgg(egg, deathRoot.Position)
			else
				sendEggHome(egg)
			end
		end
	end)
end

local function onPlayerAdded(player)
	local data = loadData(player)
	if not player.Parent then
		-- Oyuncu veri yuklenirken cikti; PlayerRemoving coktan calisti,
		-- us atarsak us oturum boyunca kilitli kalir.
		return
	end
	playerData[player] = data

	local leaderstats = Instance.new("Folder")
	leaderstats.Name = "leaderstats"
	local coins = Instance.new("NumberValue")
	coins.Name = "Coins"
	coins.Value = math.floor(data.Coins)
	coins.Parent = leaderstats
	local speed = Instance.new("NumberValue")
	speed.Name = "Speed"
	speed.Value = math.floor(data.Speed)
	speed.Parent = leaderstats
	local rebirths = Instance.new("IntValue")
	rebirths.Name = "Rebirths"
	rebirths.Value = data.Rebirths
	rebirths.Parent = leaderstats
	leaderstats.Parent = player

	assignBase(player)
	task.spawn(function()
		checkGamePasses(player) -- once passlar: 2x Coins cevrimdisi kazanca da uygulanir
		if playerData[player] == data then
			grantOfflineEarnings(player, data)
		end
	end)

	player.CharacterAdded:Connect(function(character)
		onCharacterAdded(player, character)
	end)
	if player.Character then
		task.spawn(onCharacterAdded, player, player.Character)
	end

	task.delay(2, function()
		if player.Parent then
			syncPlayer(player)
			if data.PendingOfflineCoins > 0 then
				notify(player, "Welcome back! Your creatures earned +$" ..
					formatMoney(data.PendingOfflineCoins) .. " while you were away!")
				data.PendingOfflineCoins = 0
			elseif not data.LoadOk then
				notify(player, "Your save could not be loaded. Progress in this session will NOT be saved - please rejoin!")
			else
				notify(player, "Welcome! Steal an egg from the Crystal Forest and hatch it in your base!")
			end
		end
	end)
end

local function onPlayerRemoving(player)
	local data = playerData[player]
	if data then
		if data.Carrying then
			sendEggHome(data.Carrying)
		end
		saveData(player)
		releaseBase(player)
		playerData[player] = nil
	end
end

Players.PlayerAdded:Connect(onPlayerAdded)
Players.PlayerRemoving:Connect(onPlayerRemoving)
for _, player in ipairs(Players:GetPlayers()) do
	task.spawn(onPlayerAdded, player)
end

game:BindToClose(function()
	local pending = 0
	for _, player in ipairs(Players:GetPlayers()) do
		pending = pending + 1
		task.spawn(function()
			saveData(player)
			pending = pending - 1
		end)
	end
	local started = os.clock()
	while pending > 0 and os.clock() - started < 25 do
		task.wait(0.1)
	end
end)

----------------------------------------------------------------
-- Magaza, gunluk odul, aksiyonlar (rebirth/kod/kilit)
----------------------------------------------------------------
buyRemote.OnServerEvent:Connect(function(player, item)
	local data = playerData[player]
	if not data or type(item) ~= "string" then
		return
	end
	if os.clock() - data.LastBuyAt < 0.3 then
		return
	end
	data.LastBuyAt = os.clock()

	if item == "Treadmill" then
		if data.TreadmillLevel >= GameConfig.TreadmillMaxLevel then
			notify(player, "Treadmill is already max level!")
			return
		end
		local cost = GameConfig.TreadmillUpgradeCosts[data.TreadmillLevel]
		if data.Coins < cost then
			notify(player, "Not enough coins! You need $" .. formatMoney(cost) .. ".")
			return
		end
		data.Coins = data.Coins - cost
		data.TreadmillLevel = data.TreadmillLevel + 1
		notify(player, "Treadmill upgraded to level " .. data.TreadmillLevel ..
			"! +" .. GameConfig.FormatNumber(GameConfig.TreadmillSpeedPerSecond[data.TreadmillLevel]) .. " Speed/s")
	elseif item == "Pen" then
		if data.Pens >= GameConfig.PensPerBase then
			notify(player, "You already have all pens!")
			return
		end
		local cost = GameConfig.PenCosts[data.Pens + 1]
		if not cost then
			return
		end
		if data.Coins < cost then
			notify(player, "Not enough coins! You need $" .. formatMoney(cost) .. ".")
			return
		end
		data.Coins = data.Coins - cost
		data.Pens = data.Pens + 1
		if data.BaseId then
			updatePenVisuals(data.BaseId)
		end
		notify(player, "New pen unlocked! You now have " .. data.Pens .. " pens.")
	else
		return
	end

	updateLeaderstats(player)
	syncPlayer(player)
	requestSave(player)
end)

claimDailyRemote.OnServerEvent:Connect(function(player)
	local data = playerData[player]
	if not data then
		return
	end
	local left = GameConfig.DailyCooldownSeconds - (os.time() - data.LastDaily)
	if left > 0 then
		local hours = math.ceil(left / 3600)
		notify(player, "Daily reward is not ready yet. Come back in about " .. hours .. "h.")
		return
	end
	data.LastDaily = os.time()
	local reward = GameConfig.DailyReward
	if data.Passes.DoubleCoins then
		reward = reward * 2
	end
	data.Coins = data.Coins + reward
	notify(player, "Daily reward claimed: +$" .. formatMoney(reward) .. "!")
	updateLeaderstats(player)
	syncPlayer(player)
	requestSave(player)
end)

actionRemote.OnServerEvent:Connect(function(player, action, argument, argument2)
	local data = playerData[player]
	if not data or type(action) ~= "string" then
		return
	end
	if os.clock() - data.LastActionAt < 0.4 then
		return
	end
	data.LastActionAt = os.clock()

	if action == "Rebirth" then
		local cost = GameConfig.RebirthCost(data.Rebirths)
		if data.Coins < cost then
			notify(player, "Rebirth needs $" .. formatMoney(cost) .. " coins!")
			return
		end
		data.Rebirths = data.Rebirths + 1
		data.Coins = GameConfig.StartingCoins
		data.Speed = GameConfig.StartingSpeed
		local root = getRoot(player)
		if root then
			particleBurst(root.Position + Vector3.new(0, 3, 0), Color3.fromRGB(200, 140, 255), 80)
			playSoundAt(root.Position, GameConfig.Sounds.Rebirth)
		end
		applyWalkSpeed(player)
		notifyAll(player.DisplayName .. " rebirthed! (Rebirth " .. data.Rebirths ..
			", income x" .. string.format("%.1f", GameConfig.RebirthMultiplier(data.Rebirths)) .. ")")
	elseif action == "LockBase" then
		if not data.BaseId or not bases[data.BaseId] then
			notify(player, "You do not have a base yet!")
			return
		end
		local base = bases[data.BaseId]
		local now = os.clock()
		if base.LockUntil > now then
			notify(player, "Your base is already locked for " ..
				math.ceil(base.LockUntil - now) .. " more seconds.")
			return
		end
		if data.LockReadyAt > now then
			notify(player, "Base lock is on cooldown: " ..
				math.ceil(data.LockReadyAt - now) .. "s left.")
			return
		end
		base.LockUntil = now + GameConfig.BaseLockSeconds
		data.LockReadyAt = base.LockUntil + GameConfig.BaseLockCooldownSeconds
		setShieldVisible(base, true)
		notify(player, "Base LOCKED for " .. GameConfig.BaseLockSeconds ..
			"s! Nobody can steal your eggs.")
	elseif action == "RedeemCode" then
		if type(argument) ~= "string" or #argument > 32 then
			return
		end
		local code = string.upper(string.gsub(argument, "^%s*(.-)%s*$", "%1"))
		local reward = GameConfig.Codes[code]
		if not reward then
			notify(player, "That code does not exist.")
			return
		end
		if data.RedeemedCodes[code] then
			notify(player, "You already used that code!")
			return
		end
		data.RedeemedCodes[code] = true
		local coinReward = reward.Coins or 0
		local speedReward = reward.Speed or 0
		data.Coins = data.Coins + coinReward
		data.Speed = data.Speed + speedReward
		applyWalkSpeed(player)
		notify(player, "Code redeemed: +$" .. formatMoney(coinReward) ..
			" and +" .. formatMoney(speedReward) .. " Speed!")
	elseif action == "Sell" and type(argument) == "number" then
		sellCreature(player, data, argument)
	elseif action == "Fuse" and type(argument) == "number" and type(argument2) == "number" then
		fuseCreatures(player, data, argument, argument2)
	else
		return
	end

	updateLeaderstats(player)
	syncPlayer(player)
	requestSave(player)
end)

----------------------------------------------------------------
-- Developer product satin almalari (ProcessReceipt tek yerde)
----------------------------------------------------------------
local function grantDeveloperProduct(player, data, productKey)
	if productKey == "InstantHatch" then
		local soonestEgg = nil
		local soonestAt = math.huge
		for egg, info in pairs(eggInfo) do
			if info.State == "Placed" and info.OwnerUserId == player.UserId and info.HatchAt < soonestAt then
				soonestAt = info.HatchAt
				soonestEgg = egg
			end
		end
		if soonestEgg then
			hatchEgg(soonestEgg)
			notify(player, "Instant Hatch used!")
		else
			local fallback = math.floor(5000 * GameConfig.RebirthMultiplier(data.Rebirths))
			data.Coins = data.Coins + fallback
			notify(player, "No hatching egg found, so you got +$" .. formatMoney(fallback) .. " instead!")
		end
	elseif productKey == "LuckPotion" then
		local untilTime = os.time() + GameConfig.LuckPotionSeconds
		if data.LuckUntil > os.time() then
			untilTime = data.LuckUntil + GameConfig.LuckPotionSeconds
		end
		data.LuckUntil = untilTime
		notify(player, "Luck Potion active! Normal eggs you hatch can turn Golden or Rainbow!")
	elseif productKey == "CoinsPack" then
		local amount = math.floor(GameConfig.CoinsPackAmount * GameConfig.RebirthMultiplier(data.Rebirths))
		data.Coins = data.Coins + amount
		notify(player, "Coins Pack: +$" .. formatMoney(amount) .. "!")
	end
	updateLeaderstats(player)
	syncPlayer(player)
end

MarketplaceService.ProcessReceipt = function(receiptInfo)
	local player = Players:GetPlayerByUserId(receiptInfo.PlayerId)
	if not player then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local data = playerData[player]
	if not data then
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local purchaseId = tostring(receiptInfo.PurchaseId)
	-- Verisi yuklenemeyen oyuncuya urun verirsek kaydedilemez ve kaybolur.
	-- NotProcessedYet: Roblox makbuzu saklar, sonraki giriste tekrar dener.
	if not data.LoadOk then
		notify(player, "Your purchase is safe! Please rejoin to receive it.")
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	if data.ProcessedReceipts[purchaseId] then
		-- Bu oturumda verildi ama kayit basarisiz olmustu: yalnizca kaydi tekrar dene
		return saveData(player) and Enum.ProductPurchaseDecision.PurchaseGranted
			or Enum.ProductPurchaseDecision.NotProcessedYet
	end
	local matchedKey = nil
	for productKey, productDef in pairs(GameConfig.DeveloperProducts) do
		if productDef.Id and productDef.Id > 0 and productDef.Id == receiptInfo.ProductId then
			matchedKey = productKey
		end
	end
	if not matchedKey then
		warn("[GameServer] Bilinmeyen urun ID: " .. tostring(receiptInfo.ProductId))
		return Enum.ProductPurchaseDecision.NotProcessedYet
	end
	grantDeveloperProduct(player, data, matchedKey)
	data.ProcessedReceipts[purchaseId] = true
	table.insert(data.ReceiptOrder, purchaseId)
	-- Yalnizca kayit gercekten yazildiysa "verildi" de
	return saveData(player) and Enum.ProductPurchaseDecision.PurchaseGranted
		or Enum.ProductPurchaseDecision.NotProcessedYet
end

----------------------------------------------------------------
-- Meteor eventi
----------------------------------------------------------------
local function spawnMeteorEgg()
	if meteorEgg and eggInfo[meteorEgg] then
		return
	end
	local zoneName = GameConfig.MeteorZones[math.random(1, #GameConfig.MeteorZones)]
	local zone = GameConfig.GetZone(zoneName)
	if not zone then
		return
	end
	local creature = rollCreature(zone, GameConfig.MeteorRarityWeights)
	local mutation = rollMutation(GameConfig.MeteorMutations)
	local egg = createEgg(creature, mutation, "Meteor", nil,
		meteorPad.Position + Vector3.new(0, 2.6, 0), "Meteor", 1.4)
	local info = eggInfo[egg]
	info.Prompt.ActionText = "Steal Meteor Egg"
	info.Label.Text = "METEOR EGG\n" .. eggTitle(info)
	meteorEgg = egg
	meteorExpiresAt = os.clock() + GameConfig.MeteorLifetimeSeconds
	particleBurst(meteorPad.Position + Vector3.new(0, 5, 0), Color3.fromRGB(255, 190, 80), 70)
	playSoundAt(meteorPad.Position, GameConfig.Sounds.Meteor)
	notifyAll("A METEOR EGG landed in the center! First one to grab it wins!")
end

----------------------------------------------------------------
-- Bekci yapay zekasi + bolge hiz kapisi
----------------------------------------------------------------
local function flat(vector)
	return Vector3.new(vector.X, 0, vector.Z)
end

local function findGuardTarget(zoneName, zone, now)
	local best, bestDistance = nil, math.huge
	for _, player in ipairs(Players:GetPlayers()) do
		local data = playerData[player]
		local root = getRoot(player)
		local info = data and data.Carrying and eggInfo[data.Carrying]
		if root and info and info.ZoneName == zoneName
			and now - data.LastCatchAt > 2
			and now - (info.CarriedAt or 0) > GameConfig.GuardReactionSeconds
			and flat(root.Position - zone.Home).Magnitude < GameConfig.GuardLeash then
			local distance = flat(root.Position - zone.Pos).Magnitude
			if distance < bestDistance then
				best, bestDistance = player, distance
			end
		end
	end
	return best, bestDistance
end

-- Bekci konumu her karede hesaplanir: hizli kosan oyuncunun arkasinda
-- "eski konuma gidip bekleme" sorunu olmaz.
local function stepGuard(zoneName, zone, now, dt)
	local target, distance = findGuardTarget(zoneName, zone, now)
	local goal = zone.Home
	if target then
		if distance < GameConfig.GuardCatchDistance then
			local data = playerData[target]
			local away = flat(getRoot(target).Position - zone.Pos)
			data.LastCatchAt = now
			notify(target, "The Guardian caught you! The egg went back to its nest.")
			sendEggHome(data.Carrying)
			if away.Magnitude > 0.1 then
				knockbackRemote:FireClient(target, away.Unit * 48 + Vector3.new(0, 32, 0))
			end
			return
		end
		goal = getRoot(target).Position
	end
	local offset = flat(goal - zone.Pos)
	if offset.Magnitude < 0.05 then
		return
	end
	zone.Pos = zone.Pos + offset.Unit * math.min(offset.Magnitude, zone.Speed * dt)
	zone.Root.CFrame = CFrame.lookAt(zone.Pos, zone.Pos + offset.Unit)
end

RunService.Heartbeat:Connect(function(dt)
	local now = os.clock()
	for zoneName, zone in pairs(zones) do
		stepGuard(zoneName, zone, now, math.min(dt, 0.1))
	end
end)

task.spawn(function()
	while true do
		task.wait(0.25)
		local now = os.clock()

		-- Bolge hiz kapisi
		for _, player in ipairs(Players:GetPlayers()) do
			local data = playerData[player]
			local root = getRoot(player)
			if data and root then
				for _, zone in pairs(zones) do
					if zone.RequiredSpeed > 0 and data.Speed < zone.RequiredSpeed then
						local dx = math.abs(root.Position.X - zone.CenterX)
						local dz = math.abs(root.Position.Z - zone.CenterZ)
						if dx < zone.HalfSize and dz < zone.HalfSize and root.Position.Y < 30 then
							local exitPos = Vector3.new(
								math.clamp(root.Position.X, zone.CenterX - 34, zone.CenterX + 34),
								4,
								zone.CenterZ + zone.HalfSize + 10
							)
							root.CFrame = CFrame.new(exitPos)
							if now - data.LastGateNotifyAt > 3 then
								data.LastGateNotifyAt = now
								notify(player, "You need " .. GameConfig.FormatNumber(zone.RequiredSpeed) ..
									" Speed to enter here! Train on your treadmill.")
							end
						end
					end
				end
			end
		end
	end
end)

----------------------------------------------------------------
-- Liderlik tablolari (OrderedDataStore)
----------------------------------------------------------------
local function updateLeaderboardScores(player)
	local data = playerData[player]
	if not data or not data.LoadOk then
		return
	end
	local values = {
		Coins = math.floor(data.Coins),
		Speed = math.floor(data.Speed),
		Rebirths = data.Rebirths,
		Fusions = data.Fusions,
	}
	for stat, store in pairs(leaderboardStores) do
		local value = values[stat]
		if value then
			local ok, err = pcall(function()
				store:SetAsync(tostring(player.UserId), value)
			end)
			if not ok then
				warn("[GameServer] Liderlik skoru yazilamadi (" .. stat .. "): " .. tostring(err))
			end
		end
	end
end

local function refreshLeaderboards()
	for stat, store in pairs(leaderboardStores) do
		local label = boardLabels[stat]
		if label then
			local ok, pages = pcall(function()
				return store:GetSortedAsync(false, 10)
			end)
			if ok and pages then
				local entries = pages:GetCurrentPage()
				if #entries == 0 then
					label.Text = "No scores yet.\nBe the first!"
				else
					local lines = {}
					for rank, entry in ipairs(entries) do
						local userId = tonumber(entry.key)
						local name = nameCache[userId]
						if not name then
							local nameOk, result = pcall(function()
								return Players:GetNameFromUserIdAsync(userId)
							end)
							if nameOk and result then
								name = result
								nameCache[userId] = name
							else
								name = "Player " .. tostring(userId)
							end
						end
						table.insert(lines, rank .. ". " .. name .. " - " ..
							GameConfig.FormatNumber(entry.value))
					end
					label.Text = table.concat(lines, "\n")
				end
			else
				label.Text = "Leaderboard\nunavailable\n(Studio test?)"
			end
		end
	end
end

----------------------------------------------------------------
-- Ana dongu (1 saniye)
----------------------------------------------------------------
for nestId in pairs(nests) do
	spawnNestEgg(nestId)
end

task.delay(5, refreshLeaderboards)

task.spawn(function()
	local tickCount = 0
	while true do
		task.wait(1)
		tickCount = tickCount + 1
		local now = os.clock()

		for _, player in ipairs(Players:GetPlayers()) do
			local data = playerData[player]
			if data then
				-- Donma suresi bittiyse hizi geri ver
				if data.FrozenUntil > 0 and data.FrozenUntil <= now then
					data.FrozenUntil = 0
					applyWalkSpeed(player)
				end

				-- Pasif gelir (tum carpanlarla)
				local income = creatureIncome(data) * incomeMultiplier(data)
				if income > 0 then
					data.Coins = data.Coins + income
				end

				-- Kosu bandi
				local root = getRoot(player)
				if root and data.BaseId and bases[data.BaseId] then
					local pad = bases[data.BaseId].Treadmill
					local dx = math.abs(root.Position.X - pad.Position.X)
					local dz = math.abs(root.Position.Z - pad.Position.Z)
					local dy = root.Position.Y - pad.Position.Y
					if dx <= 6 and dz <= 6.5 and dy > 0 and dy < 7 then
						local gain = GameConfig.TreadmillSpeedPerSecond[data.TreadmillLevel]
						if data.Passes.DoubleSpeed then
							gain = gain * 2
						end
						data.Speed = data.Speed + gain
						applyWalkSpeed(player)
					end
				end

				updateLeaderstats(player)
				if tickCount % 2 == 0 then
					syncPlayer(player)
				end
			end
		end

		-- Us kilidi suresi dolduysa kalkani kapat
		for _, base in pairs(bases) do
			if base.LockUntil > 0 and base.LockUntil <= now then
				base.LockUntil = 0
				setShieldVisible(base, false)
				if base.Owner then
					notify(base.Owner, "Your base lock ended.")
					syncPlayer(base.Owner)
				end
			end
		end

		-- Catlama sayaclari ve yere dusmus yumurtalar
		local eggsToHatch = {}
		local eggsToRemove = {}
		for egg, info in pairs(eggInfo) do
			if info.State == "Placed" then
				local left = math.ceil(info.HatchAt - now)
				if left <= 0 then
					table.insert(eggsToHatch, egg)
				else
					info.Label.Text = "Hatching... " .. left .. "s"
				end
			elseif info.State == "Dropped" and now - info.DroppedAt > 60 then
				table.insert(eggsToRemove, egg)
			elseif not egg.Parent then
				table.insert(eggsToRemove, egg) -- tasiyanla birlikte bosluga dusmus
			end
		end
		for _, egg in ipairs(eggsToHatch) do
			hatchEgg(egg)
		end
		for _, egg in ipairs(eggsToRemove) do
			destroyEgg(egg)
		end

		-- Yuva respawn
		for nestId, nest in pairs(nests) do
			local info = nest.Egg and eggInfo[nest.Egg]
			if info and info.State == "Nest" and now - nest.SpawnedAt > GameConfig.NestRefreshSeconds then
				destroyEgg(nest.Egg) -- kimse istemedi: yerine yenisi gelsin
				spawnNestEgg(nestId)
			elseif not nest.Egg and nest.RespawnAt > 0 and now >= nest.RespawnAt then
				spawnNestEgg(nestId)
			end
		end

		-- Meteor eventi
		if meteorEgg and eggInfo[meteorEgg] and eggInfo[meteorEgg].State == "Meteor"
			and now >= meteorExpiresAt then
			destroyEgg(meteorEgg)
			notifyAll("The Meteor Egg faded away...")
		end
		if now >= nextMeteorAt then
			spawnMeteorEgg()
			nextMeteorAt = now + GameConfig.MeteorIntervalSeconds
		end

		-- Tuzak yenileme
		if tickCount % GameConfig.TrapRefillSeconds == 0 then
			for _, player in ipairs(Players:GetPlayers()) do
				refillTraps(player)
			end
		end

		-- Liderlik panolari (dakikada bir)
		if tickCount % 60 == 0 then
			task.spawn(refreshLeaderboards)
		end

		-- Degisen oyuncu verilerini 10 saniyede bir kaydet
		if tickCount % 10 == 0 then
			for _, player in ipairs(Players:GetPlayers()) do
				if playerData[player] and playerData[player].Dirty then
					task.spawn(saveData, player)
				end
			end
		end

		-- Otomatik kayit + liderlik skorlari (2 dakikada bir)
		if tickCount % 120 == 0 then
			for _, player in ipairs(Players:GetPlayers()) do
				task.spawn(saveData, player)
				task.spawn(updateLeaderboardScores, player)
			end
		end
	end
end)

print("[GameServer] Tam surum v2 hazir. Iyi eglenceler!")
