-- MapBuilder (Script) - TAM SURUM v2
-- Haritayi kodla kurar: zemin, 6 us, 6 bolge, yuvalar, bekciler,
-- liderlik panolari, us kalkanlari, dekorasyon.
-- Nereye: ServerScriptService > Script, adi "MapBuilder"
-- Sozlesme: Workspace/CrystalEggMap klasoru + MapReady attribute'u.
-- GameServer bu yapiyi attribute'larla bulur (BaseId, PenIndex, ZoneName,
-- NestId, IsTreadmill, IsMeteorPad, IsLockShield, LeaderboardStat).

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Lighting = game:GetService("Lighting")

local GameConfig = require(ReplicatedStorage:WaitForChild("GameConfig"))
local Models = require(ReplicatedStorage:WaitForChild("Models"))

-- Zaten kurulduysa tekrar kurma
local existing = workspace:FindFirstChild("CrystalEggMap")
if existing and existing:GetAttribute("MapReady") then
	return
end
if existing then
	existing:Destroy()
end

-- Baseplate sablonunun varsayilan parcalarini temizle
for _, child in ipairs(workspace:GetChildren()) do
	if child.Name == "Baseplate" or child.ClassName == "SpawnLocation" then
		child:Destroy()
	end
end

local map = Instance.new("Folder")
map.Name = "CrystalEggMap"
map.Parent = workspace

local function makePart(parent, name, size, position, color, material)
	local part = Instance.new("Part")
	part.Name = name
	part.Size = size
	part.Position = position
	part.Color = color
	part.Material = material or Enum.Material.SmoothPlastic
	part.Anchored = true
	part.TopSurface = Enum.SurfaceType.Smooth
	part.BottomSurface = Enum.SurfaceType.Smooth
	part.Parent = parent
	return part
end

-- Dekor: carpismasiz, dokunmasiz parca
local function decor(part)
	part.CanCollide = false
	part.CanTouch = false
	part.CanQuery = false
	return part
end

-- Elipsoid (Part.Shape=Ball elipsoid cizemez)
local function makeBlob(parent, name, size, position, color, material)
	local part = decor(makePart(parent, name, size, position, color, material))
	local mesh = Instance.new("SpecialMesh")
	mesh.MeshType = Enum.MeshType.Sphere
	mesh.Parent = part
	return part
end

-- Dikey silindir
local function makeCylinder(parent, name, diameter, height, position, color, material)
	local part = decor(makePart(parent, name, Vector3.new(height, diameter, diameter), position, color, material))
	part.Shape = Enum.PartType.Cylinder
	part.CFrame = CFrame.new(position) * CFrame.Angles(0, 0, math.rad(90))
	return part
end

-- Egik kristal kumesi
local function makeCrystals(parent, position, color, size)
	for i, spec in ipairs({ { 0, 0, 1, 0, 0 }, { 0.9, 0.3, 0.65, 8, -24 }, { -0.8, 0.5, 0.55, 14, 26 }, { 0.2, -0.9, 0.45, -28, 6 } }) do
		local height = 9 * spec[3] * size
		local width = 2.2 * (0.5 + spec[3] / 2) * size
		local pos = position + Vector3.new(spec[1] * 1.6 * size, height * 0.42, spec[2] * 1.6 * size)
		local crystal = decor(makePart(parent, "Crystal", Vector3.new(width, height, width), pos,
			i % 2 == 1 and color or color:Lerp(Color3.new(1, 1, 1), 0.35), Enum.Material.Neon))
		crystal.Transparency = 0.12
		crystal.CFrame = CFrame.new(pos) * CFrame.Angles(math.rad(spec[4]), 0, math.rad(spec[5])) * CFrame.Angles(0, math.rad(45), 0)
	end
end

local function makeSign(parent, name, size, position, faceDirection, text, bgColor, textColor)
	local board = makePart(parent, name, size, position, bgColor, Enum.Material.WoodPlanks)
	-- SurfaceGui Face=Front (-Z) CFrame.lookAt hedefe bakar; tabela
	-- faceDirection yonune bakmali, o yuzden hedef position + faceDirection.
	local lookTarget = position + faceDirection
	board.CFrame = CFrame.lookAt(position, lookTarget)

	local gui = Instance.new("SurfaceGui")
	gui.Name = "SignGui"
	gui.Face = Enum.NormalId.Front
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 40
	gui.Parent = board

	local label = Instance.new("TextLabel")
	label.Name = "SignLabel"
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.Text = text
	label.TextColor3 = textColor or Color3.fromRGB(255, 255, 255)
	label.Font = Enum.Font.FredokaOne
	label.TextScaled = true
	label.TextWrapped = true
	label.Parent = gui

	return board
end

local function makeBillboard(parentPart, name, text, textColor, offsetY, width, height)
	local gui = Instance.new("BillboardGui")
	gui.Name = name
	gui.Size = UDim2.fromOffset(width or 160, height or 44)
	gui.StudsOffset = Vector3.new(0, offsetY or 3, 0)
	gui.AlwaysOnTop = false
	gui.MaxDistance = 110
	gui.Parent = parentPart

	local label = Instance.new("TextLabel")
	label.Name = "Label"
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 0.35
	label.BackgroundColor3 = Color3.fromRGB(20, 20, 35)
	label.Text = text
	label.TextColor3 = textColor or Color3.fromRGB(255, 255, 255)
	label.Font = Enum.Font.FredokaOne
	label.TextScaled = true
	label.TextWrapped = true
	label.Parent = gui

	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, 8)
	corner.Parent = label

	return gui
end

----------------------------------------------------------------
-- Isik ve atmosfer
----------------------------------------------------------------
Lighting.ClockTime = 14.5
Lighting.Brightness = 2
Lighting.Ambient = Color3.fromRGB(140, 140, 165)
Lighting.OutdoorAmbient = Color3.fromRGB(150, 150, 175)
Lighting.FogEnd = 900
Lighting.FogColor = Color3.fromRGB(190, 220, 245)

if not Lighting:FindFirstChildOfClass("Atmosphere") then
	local atmosphere = Instance.new("Atmosphere")
	atmosphere.Density = 0.25
	atmosphere.Offset = 0.2
	atmosphere.Color = Color3.fromRGB(210, 230, 255)
	atmosphere.Decay = Color3.fromRGB(120, 150, 200)
	atmosphere.Glare = 0.3
	atmosphere.Haze = 1.2
	atmosphere.Parent = Lighting
end
if not Lighting:FindFirstChildOfClass("BloomEffect") then
	local bloom = Instance.new("BloomEffect")
	bloom.Intensity = 0.35
	bloom.Size = 24
	bloom.Threshold = 0.9
	bloom.Parent = Lighting
end
if not Lighting:FindFirstChildOfClass("SunRaysEffect") then
	local rays = Instance.new("SunRaysEffect")
	rays.Intensity = 0.08
	rays.Spread = 0.6
	rays.Parent = Lighting
end

----------------------------------------------------------------
-- Zemin, yol, spawn, meteor pedi
-- Yerlesim: usler guneyde (z=190), spawn merkezde (z=80),
-- bolgeler kuzeyde iki sira (z=-60 ve z=-235)
----------------------------------------------------------------
local ground = makePart(map, "Ground", Vector3.new(660, 1, 760), Vector3.new(0, -0.5, -20),
	Color3.fromRGB(105, 190, 95), Enum.Material.Grass)
ground:SetAttribute("IsGround", true)

local PATH_COLOR = Color3.fromRGB(235, 220, 180)
local function makePath(width, length, x, z)
	makePart(map, "Path", Vector3.new(width, 0.2, length), Vector3.new(x, 0.1, z), PATH_COLOR, Enum.Material.Sand)
end
makePath(16, 146, 0, 87)      -- usler <-> meydan
makePath(300, 14, 0, 158)     -- uslerin onu
makePath(420, 12, 0, 10)      -- on sira bolgelerin girisi
makePath(12, 156, -97, -72)   -- arka siraya gecisler
makePath(12, 156, 97, -72)
makePath(420, 12, 0, -156)    -- arka sira bolgelerin girisi

-- Harita kenari: gorunmez duvar (oyuncu ve yumurta bosluga dusmesin) + tepeler
for _, wall in ipairs({
	{ Vector3.new(660, 80, 2), Vector3.new(0, 40, -399) }, { Vector3.new(660, 80, 2), Vector3.new(0, 40, 359) },
	{ Vector3.new(2, 80, 760), Vector3.new(-329, 40, -20) }, { Vector3.new(2, 80, 760), Vector3.new(329, 40, -20) },
}) do
	local part = makePart(map, "EdgeWall", wall[1], wall[2], Color3.new(1, 1, 1))
	part.Transparency = 1
	part.CanQuery = false
end
for i = 0, 27 do
	local t = i / 28 * 4
	local side, along = math.floor(t), (t % 1) * 2 - 1
	local x = side == 0 and along * 320 or side == 1 and 318 or side == 2 and -along * 320 or -318
	local z = side == 0 and -390 or side == 1 and -20 + along * 370 or side == 2 and 350 or -20 - along * 370
	local size = 60 + (i * 37 % 40)
	makeBlob(map, "Hill", Vector3.new(size * 1.5, size * 0.8, size), Vector3.new(x, -4, z),
		i % 2 == 0 and Color3.fromRGB(80, 160, 85) or Color3.fromRGB(95, 178, 95), Enum.Material.Grass)
end

local spawn = Instance.new("SpawnLocation")
spawn.Name = "Spawn"
spawn.Size = Vector3.new(16, 1, 16)
spawn.Position = Vector3.new(0, 0.5, 86)
spawn.Color = Color3.fromRGB(255, 220, 90)
spawn.Material = Enum.Material.Neon
spawn.Anchored = true
spawn.Neutral = true
spawn.Parent = map
makeBillboard(spawn, "SpawnLabel", string.upper(GameConfig.GameName), Color3.fromRGB(255, 230, 120), 7, 320, 56)
makeSign(map, "HowToSign", Vector3.new(34, 9, 0.6), Vector3.new(0, 16, 138), Vector3.new(0, 0, 1),
	"HOW TO PLAY\nSteal eggs from the zones (north), hatch them in your base (south)!\nFuse two creatures into a stronger hybrid. Train Speed for harder zones!",
	Color3.fromRGB(45, 45, 80))

local meteorPad = makePart(map, "MeteorPad", Vector3.new(1.2, 20, 20), Vector3.new(0, 0.6, 34),
	Color3.fromRGB(60, 50, 90), Enum.Material.Slate)
meteorPad.Shape = Enum.PartType.Cylinder
meteorPad.CFrame = CFrame.new(0, 0.6, 34) * CFrame.Angles(0, 0, math.rad(90))
meteorPad:SetAttribute("IsMeteorPad", true)
makeSign(map, "MeteorSign", Vector3.new(20, 4.5, 0.6), Vector3.new(0, 13, 46), Vector3.new(0, 0, 1),
	"METEOR EGG\nlands here every 10 min!", Color3.fromRGB(60, 50, 110))

-- Kristal aniti (yolun solunda) ve Fusion sunagi (sagda); yol acik kalir
makeCylinder(map, "MonumentBase", 15, 1.6, Vector3.new(-30, 0.8, 72), Color3.fromRGB(80, 70, 110), Enum.Material.Slate)
makeCrystals(map, Vector3.new(-30, 1.4, 72), Color3.fromRGB(120, 215, 255), 1.7)

local altar = makeCylinder(map, "FusionAltar", 15, 1.6, Vector3.new(30, 0.8, 72), Color3.fromRGB(70, 45, 110), Enum.Material.Slate)
altar.CanCollide = true
makeCylinder(map, "FusionRing", 12, 0.3, Vector3.new(30, 1.75, 72), Color3.fromRGB(220, 120, 255), Enum.Material.Neon)
for _, sideX in ipairs({ -4, 4 }) do
	makeCylinder(map, "FusionPedestal", 3, 3, Vector3.new(30 + sideX, 3, 72), Color3.fromRGB(110, 80, 160), Enum.Material.Slate)
	makeBlob(map, "FusionOrb", Vector3.new(2.6, 2.6, 2.6), Vector3.new(30 + sideX, 6, 72),
		sideX < 0 and Color3.fromRGB(255, 130, 200) or Color3.fromRGB(120, 220, 255), Enum.Material.Neon)
end
local fusionCore = makeBlob(map, "FusionCore", Vector3.new(3.6, 3.6, 3.6), Vector3.new(30, 9.5, 72), Color3.fromRGB(225, 170, 255), Enum.Material.Neon)
local fusionLight = Instance.new("PointLight")
fusionLight.Color = Color3.fromRGB(220, 140, 255)
fusionLight.Range = 28
fusionLight.Parent = fusionCore
makeBillboard(fusionCore, "FusionLabel", "FUSION LAB\nMerge 2 creatures!", Color3.fromRGB(240, 200, 255), 4, 220, 54)
local fusionPrompt = Instance.new("ProximityPrompt")
fusionPrompt.Name = "FusionPrompt"
fusionPrompt.ActionText = "Open Fusion Lab"
fusionPrompt.ObjectText = "Fusion"
fusionPrompt.HoldDuration = 0
fusionPrompt.MaxActivationDistance = 14
fusionPrompt.RequiresLineOfSight = false
fusionPrompt.Parent = altar

----------------------------------------------------------------
-- Liderlik panolari (spawn'in kuzeyinde, spawn'a bakar)
----------------------------------------------------------------
local leaderboardsFolder = Instance.new("Folder")
leaderboardsFolder.Name = "Leaderboards"
leaderboardsFolder.Parent = map

local boardDefs = {
	{ Stat = "Coins", Title = "TOP COINS", X = -56, Color = Color3.fromRGB(35, 140, 70) },
	{ Stat = "Speed", Title = "TOP SPEED", X = -26, Color = Color3.fromRGB(45, 90, 190) },
	{ Stat = "Rebirths", Title = "TOP REBIRTHS", X = 26, Color = Color3.fromRGB(170, 70, 220) },
	{ Stat = "Fusions", Title = "TOP FUSIONS", X = 56, Color = Color3.fromRGB(220, 90, 150) },
}
for _, def in ipairs(boardDefs) do
	local board = makePart(leaderboardsFolder, "Leaderboard_" .. def.Stat,
		Vector3.new(26, 20, 1), Vector3.new(def.X, 12, 24), Color3.fromRGB(30, 30, 50),
		Enum.Material.SmoothPlastic)
	board:SetAttribute("LeaderboardStat", def.Stat)
	makePart(leaderboardsFolder, "BoardPostL", Vector3.new(1.2, 6, 1.2),
		Vector3.new(def.X - 10, 3, 24), Color3.fromRGB(120, 85, 50), Enum.Material.Wood)
	makePart(leaderboardsFolder, "BoardPostR", Vector3.new(1.2, 6, 1.2),
		Vector3.new(def.X + 10, 3, 24), Color3.fromRGB(120, 85, 50), Enum.Material.Wood)

	local gui = Instance.new("SurfaceGui")
	gui.Name = "BoardGui"
	gui.Face = Enum.NormalId.Back -- pano spawn'a (+Z) bakar; arka yuz +Z'ye donuk
	gui.SizingMode = Enum.SurfaceGuiSizingMode.PixelsPerStud
	gui.PixelsPerStud = 30
	gui.Parent = board

	local title = Instance.new("TextLabel")
	title.Name = "BoardTitle"
	title.Size = UDim2.new(1, 0, 0.14, 0)
	title.BackgroundColor3 = def.Color
	title.BackgroundTransparency = 0.1
	title.Text = def.Title
	title.TextColor3 = Color3.fromRGB(255, 255, 255)
	title.Font = Enum.Font.FredokaOne
	title.TextScaled = true
	title.Parent = gui

	local body = Instance.new("TextLabel")
	body.Name = "BoardText"
	body.Size = UDim2.new(1, -16, 0.84, -8)
	body.Position = UDim2.new(0, 8, 0.15, 4)
	body.BackgroundTransparency = 1
	body.Text = "Loading..."
	body.TextColor3 = Color3.fromRGB(255, 255, 255)
	body.Font = Enum.Font.FredokaOne
	body.TextSize = 26
	body.TextXAlignment = Enum.TextXAlignment.Left
	body.TextYAlignment = Enum.TextYAlignment.Top
	body.Parent = gui
end

----------------------------------------------------------------
-- USLER
----------------------------------------------------------------
local basesFolder = Instance.new("Folder")
basesFolder.Name = "Bases"
basesFolder.Parent = map

local baseColors = {
	Color3.fromRGB(255, 120, 120),
	Color3.fromRGB(120, 180, 255),
	Color3.fromRGB(255, 200, 90),
	Color3.fromRGB(150, 230, 150),
	Color3.fromRGB(220, 150, 255),
	Color3.fromRGB(255, 160, 220),
}

for baseId = 1, GameConfig.BaseCount do
	local centerX = -125 + (baseId - 1) * 50
	local centerZ = 192
	local color = baseColors[baseId]

	local base = Instance.new("Model")
	base.Name = "Base" .. baseId
	base:SetAttribute("BaseId", baseId)
	base.Parent = basesFolder

	makePart(base, "Floor", Vector3.new(44, 1, 44), Vector3.new(centerX, 0.5, centerZ),
		color, Enum.Material.SmoothPlastic)
	makePart(base, "BackWall", Vector3.new(44, 5, 1), Vector3.new(centerX, 3.5, centerZ + 21.5),
		color, Enum.Material.Brick)
	makePart(base, "LeftWall", Vector3.new(1, 5, 44), Vector3.new(centerX - 21.5, 3.5, centerZ),
		color, Enum.Material.Brick)
	makePart(base, "RightWall", Vector3.new(1, 5, 44), Vector3.new(centerX + 21.5, 3.5, centerZ),
		color, Enum.Material.Brick)

	-- Kose kristalleri (sus)
	for _, cornerOffset in ipairs({
		Vector3.new(-20, 0, -20), Vector3.new(20, 0, -20),
		Vector3.new(-20, 0, 20), Vector3.new(20, 0, 20),
	}) do
		local crystal = makePart(base, "CornerCrystal", Vector3.new(1.4, 5, 1.4),
			Vector3.new(centerX + cornerOffset.X, 3.5, centerZ + cornerOffset.Z),
			Color3.fromRGB(170, 240, 255), Enum.Material.Neon)
		crystal.CanCollide = false
		crystal.CFrame = CFrame.new(centerX + cornerOffset.X, 3.5, centerZ + cornerOffset.Z)
			* CFrame.Angles(math.rad(10), 0, math.rad(10))
	end

	-- Sahip tabelasi: alt kenari y=10.5, karakter altindan rahatca gecer
	makePart(base, "SignPostL", Vector3.new(1, 15, 1), Vector3.new(centerX - 10.5, 7.5, centerZ - 20),
		Color3.fromRGB(120, 85, 50), Enum.Material.Wood)
	makePart(base, "SignPostR", Vector3.new(1, 15, 1), Vector3.new(centerX + 10.5, 7.5, centerZ - 20),
		Color3.fromRGB(120, 85, 50), Enum.Material.Wood)
	local sign = makeSign(base, "OwnerSign", Vector3.new(22, 5, 0.6),
		Vector3.new(centerX, 13, centerZ - 20), Vector3.new(0, 0, -1),
		"Empty Base", Color3.fromRGB(45, 45, 70))
	sign:SetAttribute("BaseId", baseId)

	-- Us kalkani (kilit aktifken gorunur; carpisma yok, calmayi sunucu engeller)
	local shield = makePart(base, "LockShield", Vector3.new(45, 16, 45),
		Vector3.new(centerX, 9, centerZ), Color3.fromRGB(120, 220, 255), Enum.Material.Glass)
	shield.Transparency = 1
	shield.CanCollide = false
	shield.CanQuery = false
	shield.CanTouch = false
	shield:SetAttribute("IsLockShield", true)
	shield:SetAttribute("BaseId", baseId)

	-- Yuva pedleri (2 sira x 3)
	local pensFolder = Instance.new("Folder")
	pensFolder.Name = "Pens"
	pensFolder.Parent = base

	local penOffsets = {
		Vector3.new(-14, 0, -10), Vector3.new(0, 0, -10), Vector3.new(14, 0, -10),
		Vector3.new(-14, 0, 2), Vector3.new(0, 0, 2), Vector3.new(14, 0, 2),
	}
	for penIndex = 1, GameConfig.PensPerBase do
		local offset = penOffsets[penIndex]
		local pen = makePart(pensFolder, "Pen" .. penIndex, Vector3.new(9, 0.6, 9),
			Vector3.new(centerX + offset.X, 1.3, centerZ + offset.Z),
			Color3.fromRGB(240, 240, 245), Enum.Material.SmoothPlastic)
		pen:SetAttribute("BaseId", baseId)
		pen:SetAttribute("PenIndex", penIndex)
		-- Ped kenarligi
		local trim = makePart(pensFolder, "PenTrim" .. penIndex, Vector3.new(9.6, 0.3, 9.6),
			Vector3.new(centerX + offset.X, 1.05, centerZ + offset.Z),
			color, Enum.Material.Neon)
		trim.CanCollide = false
		makeBillboard(pen, "PenLabel", "Pen " .. penIndex, Color3.fromRGB(255, 255, 255), 2.4, 90, 30)
	end

	-- Kosu bandi
	local treadmill = makePart(base, "Treadmill", Vector3.new(11, 0.6, 12),
		Vector3.new(centerX, 1.3, centerZ + 15),
		Color3.fromRGB(40, 40, 55), Enum.Material.Metal)
	treadmill:SetAttribute("IsTreadmill", true)
	treadmill:SetAttribute("BaseId", baseId)
	for i = -1, 1 do
		local stripe = makePart(base, "TreadmillStripe", Vector3.new(11, 0.15, 1.2),
			Vector3.new(centerX, 1.68, centerZ + 15 + i * 4),
			Color3.fromRGB(255, 210, 60), Enum.Material.Neon)
		stripe.CanCollide = false
	end
	-- Kosu bandi yan korkuluklari
	for _, sideX in ipairs({ -6, 6 }) do
		makePart(base, "TreadmillRail", Vector3.new(0.6, 2.4, 12),
			Vector3.new(centerX + sideX, 2.6, centerZ + 15),
			Color3.fromRGB(90, 90, 110), Enum.Material.Metal)
	end
	makeBillboard(treadmill, "TreadmillLabel", "TREADMILL\nstand here = +Speed",
		Color3.fromRGB(140, 255, 170), 4.4, 210, 54)
end

----------------------------------------------------------------
-- BOLGELER (6 bolge, iki sira)
----------------------------------------------------------------
local zonesFolder = Instance.new("Folder")
zonesFolder.Name = "Zones"
zonesFolder.Parent = map

local zoneCenters = {
	Forest = Vector3.new(-195, 0, -60),
	Lake = Vector3.new(0, 0, -60),
	Volcano = Vector3.new(195, 0, -60),
	Snow = Vector3.new(-195, 0, -235),
	Jungle = Vector3.new(0, 0, -235),
	CrystalCave = Vector3.new(195, 0, -235),
}
local ZONE_HALF = 58

local decorationSpots = {
	Vector3.new(-46, 0, -46), Vector3.new(46, 0, -42), Vector3.new(-48, 0, 38),
	Vector3.new(48, 0, 42), Vector3.new(-28, 0, -50), Vector3.new(30, 0, -50),
	Vector3.new(-50, 0, -6), Vector3.new(50, 0, 6), Vector3.new(-12, 0, -52),
	Vector3.new(14, 0, 48),
}

local function makeTree(parent, pos, height, leaf, spread)
	makeCylinder(parent, "TreeTrunk", 2.2, height, Vector3.new(pos.X, height / 2, pos.Z), Color3.fromRGB(125, 88, 55), Enum.Material.Wood)
	for i, o in ipairs({ { 0, 2.6, 0, 1 }, { 3, 0.4, 1.4, 0.72 }, { -2.8, 0.7, 1, 0.76 }, { 0.4, 0.2, -3, 0.7 } }) do
		local size = 9.5 * spread * o[4]
		makeBlob(parent, "TreeLeaves", Vector3.new(size, size * 0.82, size),
			Vector3.new(pos.X + o[1] * spread, height + o[2], pos.Z + o[3] * spread),
			i % 2 == 1 and leaf or leaf:Lerp(Color3.new(1, 1, 1), 0.14), Enum.Material.Grass)
	end
end

local function makeDecoration(zoneModel, zone, center)
	for index, offset in ipairs(decorationSpots) do
		local pos = center + offset
		local even = index % 2 == 0
		if zone.Name == "Forest" then
			makeTree(zoneModel, pos, 9 + index % 3 * 2, Color3.fromRGB(60, 165, 75), 1)
			local mx, mz = pos.X + 5, pos.Z + 4
			makeCylinder(zoneModel, "MushroomStem", 0.9, 2, Vector3.new(mx, 2, mz), Color3.fromRGB(250, 240, 220))
			makeBlob(zoneModel, "MushroomCap", Vector3.new(3, 1.7, 3), Vector3.new(mx, 3.1, mz),
				even and Color3.fromRGB(255, 95, 95) or Color3.fromRGB(150, 110, 255))
			makeBlob(zoneModel, "Bush", Vector3.new(5, 3, 4), Vector3.new(pos.X - 5, 1.8, pos.Z + 2), Color3.fromRGB(75, 185, 90), Enum.Material.Grass)
		elseif zone.Name == "Lake" then
			makeCrystals(zoneModel, Vector3.new(pos.X, 0.8, pos.Z), Color3.fromRGB(120, 215, 255), even and 0.9 or 0.65)
			makeCylinder(zoneModel, "Water", 15, 0.1, Vector3.new(pos.X * 0.94 + center.X * 0.06, 1.05, pos.Z), Color3.fromRGB(120, 215, 255), Enum.Material.Glass)
			makeCylinder(zoneModel, "LilyPad", 4.4, 0.25, Vector3.new(pos.X + 4.5, 1.2, pos.Z + 4), Color3.fromRGB(75, 200, 120))
			makeBlob(zoneModel, "LilyFlower", Vector3.new(1.6, 1, 1.6), Vector3.new(pos.X + 4.5, 1.7, pos.Z + 4), Color3.fromRGB(255, 185, 225))
		elseif zone.Name == "Volcano" then
			local tall = even and 13 or 8
			for layer = 0, 3 do
				makeCylinder(zoneModel, "VolcanoRock", 12 - layer * 2.4, tall / 4 + 0.2,
					Vector3.new(pos.X, 1 + tall / 8 + layer * tall / 4, pos.Z), Color3.fromRGB(82 - layer * 6, 62, 62), Enum.Material.Slate)
			end
			local crater = makeCylinder(zoneModel, "Crater", 3.8, 0.4, Vector3.new(pos.X, 1.3 + tall, pos.Z), Color3.fromRGB(255, 140, 40), Enum.Material.Neon)
			makeCylinder(zoneModel, "LavaPool", 6, 0.15, Vector3.new(pos.X + 7, 1.08, pos.Z + 5), Color3.fromRGB(255, 110, 30), Enum.Material.Neon)
			if even then
				local smoke = Instance.new("ParticleEmitter")
				smoke.Color = ColorSequence.new(Color3.fromRGB(255, 150, 60), Color3.fromRGB(70, 60, 60))
				smoke.Rate = 5
				smoke.Speed = NumberRange.new(4, 7)
				smoke.Lifetime = NumberRange.new(1.5, 2.5)
				smoke.EmissionDirection = Enum.NormalId.Right -- silindirin X ekseni yukari bakar
				smoke.Parent = crater
			end
		elseif zone.Name == "Snow" then
			makeCylinder(zoneModel, "PineTrunk", 1.8, 5, Vector3.new(pos.X, 3, pos.Z), Color3.fromRGB(105, 75, 50), Enum.Material.Wood)
			for layer = 0, 4 do
				makeCylinder(zoneModel, "PineLayer", 10.5 - layer * 2.1, 1.5, Vector3.new(pos.X, 5.2 + layer * 2.4, pos.Z), Color3.fromRGB(60, 130, 115))
				makeCylinder(zoneModel, "PineSnow", 9.2 - layer * 2, 1.1, Vector3.new(pos.X, 6.4 + layer * 2.4, pos.Z), Color3.fromRGB(245, 250, 255), Enum.Material.Snow)
			end
			makeBlob(zoneModel, "SnowMound", Vector3.new(11, 4, 8), Vector3.new(pos.X + 6, 1, pos.Z + 3), Color3.fromRGB(250, 252, 255), Enum.Material.Snow)
			if even then
				makeCrystals(zoneModel, Vector3.new(pos.X - 6, 0.8, pos.Z + 3), Color3.fromRGB(150, 220, 255), 0.6)
			end
		elseif zone.Name == "Jungle" then
			makeTree(zoneModel, pos, 15 + index % 3 * 3, Color3.fromRGB(30, 155, 80), 1.35)
			for v = -1, 1 do
				decor(makePart(zoneModel, "Vine", Vector3.new(0.4, 9, 0.4),
					Vector3.new(pos.X + v * 3.6, 12 + v, pos.Z + 2.6), Color3.fromRGB(75, 200, 95), Enum.Material.Grass))
			end
			for i = 0, 4 do
				local angle = math.rad(i * 72)
				local leaf = makeBlob(zoneModel, "Fern", Vector3.new(1.3, 0.35, 5), pos + Vector3.new(0, 0, 0), Color3.fromRGB(55, 190, 90))
				leaf.CFrame = CFrame.new(pos.X + 6, 2, pos.Z + 4) * CFrame.Angles(0, angle, 0) * CFrame.Angles(math.rad(24), 0, 0) * CFrame.new(0, 0, -2)
			end
		else -- CrystalCave
			makeCrystals(zoneModel, Vector3.new(pos.X, 0.6, pos.Z), even and Color3.fromRGB(205, 130, 255) or Color3.fromRGB(110, 205, 255), even and 1.7 or 1.2)
			local rock = makeBlob(zoneModel, "CaveRock", Vector3.new(9, 5, 7), Vector3.new(pos.X + 6, 1.4, pos.Z + 3), Color3.fromRGB(62, 48, 96), Enum.Material.Slate)
			if even then
				local light = Instance.new("PointLight")
				light.Color = Color3.fromRGB(200, 140, 255)
				light.Range = 20
				light.Parent = rock
			end
		end
	end
end

local function makeGuard(zoneModel, zone, center)
	local guard = Models.Guard(zone, Vector3.new(center.X, 1, center.Z))
	guard:SetAttribute("ZoneName", zone.Name)
	guard:SetAttribute("HomeX", center.X)
	guard:SetAttribute("HomeY", 5) -- kok merkezi: zemin (1) + 4
	guard:SetAttribute("HomeZ", center.Z)
	guard.Parent = zoneModel
	makeBillboard(guard.PrimaryPart, "GuardLabel", zone.GuardName, Color3.fromRGB(255, 150, 150), 8, 220, 42)
	return guard
end

for _, zone in ipairs(GameConfig.Zones) do
	local center = zoneCenters[zone.Name]
	if center then
		local zoneModel = Instance.new("Model")
		zoneModel.Name = "Zone_" .. zone.Name
		zoneModel:SetAttribute("ZoneName", zone.Name)
		zoneModel:SetAttribute("RequiredSpeed", zone.RequiredSpeed)
		zoneModel:SetAttribute("CenterX", center.X)
		zoneModel:SetAttribute("CenterZ", center.Z)
		zoneModel:SetAttribute("HalfSize", ZONE_HALF)
		zoneModel.Parent = zonesFolder

		local floorMaterial = Enum.Material.SmoothPlastic
		if zone.Name == "Snow" then
			floorMaterial = Enum.Material.Snow
		elseif zone.Name == "CrystalCave" then
			floorMaterial = Enum.Material.Slate
		elseif zone.Name == "Forest" or zone.Name == "Jungle" then
			floorMaterial = Enum.Material.Grass
		end
		local floor = makePart(zoneModel, "Floor", Vector3.new(ZONE_HALF * 2, 1, ZONE_HALF * 2),
			Vector3.new(center.X, 0.5, center.Z), zone.FloorColor, floorMaterial)
		floor:SetAttribute("ZoneName", zone.Name)

		-- Kenar seridi
		local edge = makePart(zoneModel, "EdgeTrim", Vector3.new(ZONE_HALF * 2 + 2, 0.4, ZONE_HALF * 2 + 2),
			Vector3.new(center.X, 0.2, center.Z), zone.AccentColor, Enum.Material.Neon)
		edge.CanCollide = false

		-- Giris tabelasi (guney kenari)
		local signText = zone.DisplayName
		if zone.RequiredSpeed > 0 then
			signText = signText .. "\nNeeds " .. GameConfig.FormatNumber(zone.RequiredSpeed) .. " Speed!"
		else
			signText = signText .. "\nNo Speed needed - start here!"
		end
		makeSign(zoneModel, "ZoneSign", Vector3.new(30, 7, 0.6),
			Vector3.new(center.X, 15, center.Z + ZONE_HALF + 2), Vector3.new(0, 0, 1),
			signText, zone.AccentColor)
		makePart(zoneModel, "SignPostL", Vector3.new(3, 19, 3),
			Vector3.new(center.X - 16.5, 9.5, center.Z + ZONE_HALF + 2), zone.AccentColor, Enum.Material.Slate)
		makeCrystals(zoneModel, Vector3.new(center.X - 16.5, 18.5, center.Z + ZONE_HALF + 2), zone.AccentColor:Lerp(Color3.new(1, 1, 1), 0.4), 0.6)
		makePart(zoneModel, "SignPostR", Vector3.new(3, 19, 3),
			Vector3.new(center.X + 16.5, 9.5, center.Z + ZONE_HALF + 2), zone.AccentColor, Enum.Material.Slate)
		makeCrystals(zoneModel, Vector3.new(center.X + 16.5, 18.5, center.Z + ZONE_HALF + 2), zone.AccentColor:Lerp(Color3.new(1, 1, 1), 0.4), 0.6)

		makeDecoration(zoneModel, zone, center)

		-- Yuvalar (nest): 4 adet
		local nestsFolder = Instance.new("Folder")
		nestsFolder.Name = "Nests"
		nestsFolder.Parent = zoneModel

		local nestOffsets = {
			Vector3.new(-34, 0, -34), Vector3.new(34, 0, -34),
			Vector3.new(-34, 0, 18), Vector3.new(34, 0, 18),
		}
		for nestIndex, offset in ipairs(nestOffsets) do
			local nest = makePart(nestsFolder, "Nest" .. nestIndex, Vector3.new(1.4, 11, 11),
				Vector3.new(center.X + offset.X, 1.4, center.Z + offset.Z),
				Color3.fromRGB(150, 110, 70), Enum.Material.Wood)
			nest.Shape = Enum.PartType.Cylinder
			nest.CFrame = CFrame.new(center.X + offset.X, 1.4, center.Z + offset.Z)
				* CFrame.Angles(0, 0, math.rad(90))
			nest:SetAttribute("ZoneName", zone.Name)
			nest:SetAttribute("NestId", zone.Name .. "_" .. nestIndex)
			-- Yuvada kristal pariltisi
			local nestCrystal = makePart(nestsFolder, "NestCrystal" .. nestIndex,
				Vector3.new(1, 3.4, 1),
				Vector3.new(center.X + offset.X + 5, 2.8, center.Z + offset.Z + 4),
				Color3.fromRGB(170, 240, 255), Enum.Material.Neon)
			nestCrystal.CanCollide = false
			nestCrystal.CFrame = CFrame.new(center.X + offset.X + 5, 2.8, center.Z + offset.Z + 4)
				* CFrame.Angles(math.rad(12), 0, math.rad(12))
		end

		makeGuard(zoneModel, zone, center)
	end
end

map:SetAttribute("MapReady", true)
print("[MapBuilder] Harita hazir: 6 us, 6 bolge, fusion sunagi, liderlik panolari.")
