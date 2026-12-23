-- Client (LocalScript) - TAM SURUM v2
-- Arayuz (telefon + PC), yaratik/bekci animasyonlari, yon isini.
-- Nereye: StarterPlayer > StarterPlayerScripts > LocalScript, adi "Client"
-- Oyun ici metinler Ingilizce (kuresel kitle).

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local MarketplaceService = game:GetService("MarketplaceService")
local PolicyService = game:GetService("PolicyService")
local RunService = game:GetService("RunService")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

local GameConfig = require(ReplicatedStorage:WaitForChild("GameConfig"))

local remotes = ReplicatedStorage:WaitForChild("Remotes")
local buyRemote = remotes:WaitForChild("Buy")
local claimDailyRemote = remotes:WaitForChild("ClaimDaily")
local notifyRemote = remotes:WaitForChild("Notify")
local syncRemote = remotes:WaitForChild("SyncData")
local actionRemote = remotes:WaitForChild("Action")
local knockbackRemote = remotes:WaitForChild("Knockback")

local leaderstats = player:WaitForChild("leaderstats")
local coinsValue = leaderstats:WaitForChild("Coins")
local speedValue = leaderstats:WaitForChild("Speed")
local rebirthsValue = leaderstats:WaitForChild("Rebirths")

local WHITE = Color3.fromRGB(255, 255, 255)
local INK = Color3.fromRGB(32, 30, 56)
local SLOT = Color3.fromRGB(54, 52, 86)
local GREEN = Color3.fromRGB(45, 180, 100)
local GREY = Color3.fromRGB(105, 105, 122)
local PINK = Color3.fromRGB(215, 85, 200)

local function formatNumber(amount)
	return GameConfig.FormatNumber(amount or 0)
end

----------------------------------------------------------------
-- Arayuz yardimcilari
----------------------------------------------------------------
local gui = Instance.new("ScreenGui")
gui.Name = "CrystalEggGui"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = false
gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling
gui.Parent = playerGui

local function round(target, radius)
	local corner = Instance.new("UICorner")
	corner.CornerRadius = UDim.new(0, radius)
	corner.Parent = target
end

local function outline(target, color, thickness)
	local stroke = Instance.new("UIStroke")
	stroke.Color = color
	stroke.Thickness = thickness
	stroke.ApplyStrokeMode = Enum.ApplyStrokeMode.Border
	stroke.Parent = target
end

local function makeLabel(parent, name, size, position, text, bgColor, textColor, textSize)
	local label = Instance.new("TextLabel")
	label.Name = name
	label.Size = size
	label.Position = position
	label.BackgroundColor3 = bgColor or INK
	label.BackgroundTransparency = bgColor and 0.1 or 1
	label.Text = text
	label.TextColor3 = textColor or WHITE
	label.Font = Enum.Font.FredokaOne
	label.TextSize = textSize or 20
	label.TextWrapped = true
	label.Parent = parent
	round(label, 10)
	return label
end

local function playClick()
	local id = GameConfig.Sounds.Click
	if id and id ~= 0 then
		local sound = Instance.new("Sound")
		sound.SoundId = type(id) == "number" and "rbxassetid://" .. id or id
		sound.Volume = 0.4
		sound.Parent = gui
		sound:Play()
		task.delay(3, function()
			sound:Destroy()
		end)
	end
end

local function makeButton(parent, name, size, position, text, bgColor, textSize)
	local button = Instance.new("TextButton")
	button.Name = name
	button.Size = size
	button.Position = position
	button.BackgroundColor3 = bgColor
	button.Text = text
	button.TextColor3 = WHITE
	button.Font = Enum.Font.FredokaOne
	button.TextSize = textSize or 18
	button.TextWrapped = true
	button.AutoButtonColor = true
	button.Parent = parent
	round(button, 12)
	outline(button, INK, 2)
	button.Activated:Connect(playClick)
	return button
end

----------------------------------------------------------------
-- Ekran olcegi: her sey gercek ekran boyutuna gore kuculur
----------------------------------------------------------------
local PANEL_WIDTH, PANEL_HEIGHT = 390, 440
local STATS_WIDTH = 640
local hudScales, panelScales = {}, {}

local function addScale(target, list)
	local scale = Instance.new("UIScale")
	scale.Parent = target
	table.insert(list, scale)
end

local function rescale()
	local size = gui.AbsoluteSize
	if size.X < 1 or size.Y < 1 then
		return
	end
	local hud = math.clamp(math.min(size.Y / 640, (size.X - 16) / STATS_WIDTH), 0.55, 1)
	local panel = math.min(1, (size.Y - 12) / PANEL_HEIGHT, (size.X - 12) / PANEL_WIDTH)
	for _, scale in ipairs(hudScales) do
		scale.Scale = hud
	end
	for _, scale in ipairs(panelScales) do
		scale.Scale = panel
	end
end
gui:GetPropertyChangedSignal("AbsoluteSize"):Connect(rescale)

----------------------------------------------------------------
-- Ust cubuk: para, hiz, gelir, rebirth
----------------------------------------------------------------
local statsBar = Instance.new("Frame")
statsBar.Name = "StatsBar"
statsBar.AnchorPoint = Vector2.new(0.5, 0)
statsBar.Position = UDim2.new(0.5, 0, 0, 6)
statsBar.Size = UDim2.fromOffset(STATS_WIDTH, 40)
statsBar.BackgroundTransparency = 1
statsBar.Parent = gui
addScale(statsBar, hudScales)

local function statPill(index, name, color, textColor)
	local label = makeLabel(statsBar, name, UDim2.fromOffset(154, 40),
		UDim2.fromOffset((index - 1) * 162, 0), "", color, textColor, 20)
	outline(label, INK, 2)
	return label
end
local coinsLabel = statPill(1, "CoinsLabel", Color3.fromRGB(35, 140, 70), Color3.fromRGB(255, 240, 160))
local incomeLabel = statPill(2, "IncomeLabel", SLOT, Color3.fromRGB(170, 255, 190))
local speedLabel = statPill(3, "SpeedLabel", Color3.fromRGB(45, 90, 190), Color3.fromRGB(215, 240, 255))
local rebirthLabel = statPill(4, "RebirthLabel", Color3.fromRGB(140, 60, 200), Color3.fromRGB(245, 220, 255))
incomeLabel.Text = "+$0/s"

local function refreshStats()
	coinsLabel.Text = "$ " .. formatNumber(coinsValue.Value)
	speedLabel.Text = "Speed " .. formatNumber(speedValue.Value)
	rebirthLabel.Text = "Rebirths " .. rebirthsValue.Value
end
coinsValue.Changed:Connect(refreshStats)
speedValue.Changed:Connect(refreshStats)
rebirthsValue.Changed:Connect(refreshStats)
refreshStats()

----------------------------------------------------------------
-- Bildirim
----------------------------------------------------------------
local notifyLabel = makeLabel(gui, "NotifyLabel", UDim2.fromOffset(520, 54), UDim2.new(0.5, 0, 0, 54),
	"", INK, WHITE, 19)
notifyLabel.AnchorPoint = Vector2.new(0.5, 0)
notifyLabel.Visible = false
notifyLabel.ZIndex = 20
outline(notifyLabel, Color3.fromRGB(170, 240, 255), 2)
addScale(notifyLabel, hudScales)

local notifyToken = 0
local function showNotify(message)
	notifyToken = notifyToken + 1
	local myToken = notifyToken
	notifyLabel.Text = message
	notifyLabel.Visible = true
	task.delay(4, function()
		if notifyToken == myToken then
			notifyLabel.Visible = false
		end
	end)
end
notifyRemote.OnClientEvent:Connect(showNotify)

----------------------------------------------------------------
-- Paneller
----------------------------------------------------------------
local panels = {}
local function makePanel(name, title, titleColor)
	local panel = Instance.new("Frame")
	panel.Name = name
	panel.AnchorPoint = Vector2.new(0.5, 0.5)
	panel.Position = UDim2.fromScale(0.5, 0.5)
	panel.Size = UDim2.fromOffset(PANEL_WIDTH, PANEL_HEIGHT)
	panel.BackgroundColor3 = INK
	panel.BackgroundTransparency = 0.04
	panel.Visible = false
	panel.Active = true
	panel.ZIndex = 10
	panel.Parent = gui
	round(panel, 16)
	outline(panel, titleColor, 3)
	addScale(panel, panelScales)

	makeLabel(panel, "Title", UDim2.new(1, -74, 0, 46), UDim2.fromOffset(10, 10), title, titleColor, WHITE, 27)
	local closeButton = makeButton(panel, "CloseButton",
		UDim2.fromOffset(48, 46), UDim2.new(1, -58, 0, 10), "X", Color3.fromRGB(210, 65, 65), 24)
	closeButton.Activated:Connect(function()
		panel.Visible = false
	end)
	panels[name] = panel
	return panel
end

local function togglePanel(name)
	for panelName, panel in pairs(panels) do
		panel.Visible = panelName == name and not panel.Visible
	end
end

local function makeScroll(panel, name, bottomSpace)
	local scroll = Instance.new("ScrollingFrame")
	scroll.Name = name
	scroll.Size = UDim2.new(1, -20, 1, -76 - (bottomSpace or 0))
	scroll.Position = UDim2.fromOffset(10, 66)
	scroll.BackgroundTransparency = 1
	scroll.BorderSizePixel = 0
	scroll.ScrollBarThickness = 6
	scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
	scroll.CanvasSize = UDim2.new(0, 0, 0, 0)
	scroll.Parent = panel
	local layout = Instance.new("UIListLayout")
	layout.FillDirection = Enum.FillDirection.Vertical
	layout.Padding = UDim.new(0, 8)
	layout.SortOrder = Enum.SortOrder.LayoutOrder
	layout.Parent = scroll
	return scroll
end

local layoutOrder = 0
local function nextOrder()
	layoutOrder = layoutOrder + 1
	return layoutOrder
end

local function listLabel(scroll, name, text, height, color, textColor, textSize)
	local label = makeLabel(scroll, name, UDim2.new(1, -10, 0, height), UDim2.new(), text, color, textColor, textSize)
	label.LayoutOrder = nextOrder()
	return label
end

----------------------------------------------------------------
-- SHOP
----------------------------------------------------------------
local shopPanel = makePanel("ShopPanel", "SHOP", Color3.fromRGB(170, 70, 220))
local shopScroll = makeScroll(shopPanel, "ShopScroll")

local function shopInfo(text, height)
	return listLabel(shopScroll, "Info", text, height or 48, SLOT, WHITE, 17)
end

local function shopButton(text, color, callback)
	local button = makeButton(shopScroll, "ShopButton", UDim2.new(1, -10, 0, 50), UDim2.new(), text, color)
	button.LayoutOrder = nextOrder()
	button.Activated:Connect(callback)
	return button
end

local treadmillInfo = shopInfo("Treadmill Lv.1")
local treadmillButton = shopButton("Upgrade Treadmill", GREEN, function()
	buyRemote:FireServer("Treadmill")
end)
local penInfo = shopInfo("Pens: 3 / 6")
local penButton = shopButton("Buy Extra Pen", GREEN, function()
	buyRemote:FireServer("Pen")
end)
shopInfo("ROBUX SHOP", 32)

local passButtons, productButtons, productInfos = {}, {}, {}
local function sellItem(def, color, prompt)
	local info = shopInfo(def.Description, 42)
	local button = shopButton(def.Name, color, function()
		if def.Id and def.Id > 0 then
			prompt(def.Id)
		else
			showNotify(def.Name .. " is coming soon!")
		end
	end)
	return button, info
end
for _, key in ipairs({ "DoubleCoins", "DoubleSpeed", "VIP", "ExtraPen" }) do
	passButtons[key] = sellItem(GameConfig.GamePasses[key], Color3.fromRGB(190, 120, 30), function(id)
		MarketplaceService:PromptGamePassPurchase(player, id)
	end)
end
for _, key in ipairs({ "InstantHatch", "LuckPotion", "CoinsPack" }) do
	productButtons[key], productInfos[key] = sellItem(GameConfig.DeveloperProducts[key], Color3.fromRGB(30, 140, 190), function(id)
		MarketplaceService:PromptProductPurchase(player, id)
	end)
end
-- Olasiliklar acikca yazilir (Roblox'un ucretli rastgele oge kurali)
productInfos.LuckPotion.Text = "15 min: each Normal egg you hatch has " .. GameConfig.LuckGoldenChance ..
	"% chance to turn Golden, " .. GameConfig.LuckRainbowChance .. "% Rainbow!"
productInfos.LuckPotion.TextSize = 15
local luckInfo = shopInfo("Luck Potion: not active", 34)

-- Ucretli rastgele ogelerin yasak oldugu ulkelerde iksiri gizle
task.spawn(function()
	local ok, policy = pcall(function()
		return PolicyService:GetPolicyInfoForPlayerAsync(player)
	end)
	if not ok or not policy or policy.ArePaidRandomItemsRestricted then
		productButtons.LuckPotion.Visible = false
		productInfos.LuckPotion.Visible = false
	end
end)

----------------------------------------------------------------
-- PETS + FUSION
----------------------------------------------------------------
local petsPanel = makePanel("PetsPanel", "PETS & FUSION", PINK)
local petsScroll = makeScroll(petsPanel, "PetsScroll", 126)
local fusionBox = makeLabel(petsPanel, "FusionPreview", UDim2.new(1, -20, 0, 62), UDim2.new(0, 10, 1, -126),
	"", SLOT, WHITE, 16)
local fuseButton = makeButton(petsPanel, "FuseButton", UDim2.new(1, -20, 0, 48), UDim2.new(0, 10, 1, -58), "FUSE", GREY, 23)

local creatures, selectedPens, petRows = {}, {}, {}
local petSignature = nil

local function entryAt(pen)
	for _, entry in ipairs(creatures) do
		if entry.Pen == pen then
			return entry
		end
	end
	return nil
end

local function refreshFusion()
	for i = #selectedPens, 1, -1 do
		if not entryAt(selectedPens[i]) then
			table.remove(selectedPens, i)
		end
	end
	for pen, row in pairs(petRows) do
		local index = table.find(selectedPens, pen)
		row.Fuse.Text = index and "PICKED" or "PICK"
		row.Fuse.BackgroundColor3 = index and GREEN or PINK
	end
	local a = selectedPens[1] and entryAt(selectedPens[1])
	local b = selectedPens[2] and entryAt(selectedPens[2])
	fuseButton.BackgroundColor3 = GREY
	fuseButton.Text = "FUSE"
	if a and b then
		if GameConfig.CanFuse(a, b) then
			local result = GameConfig.FuseEntries(a, b)
			fusionBox.Text = GameConfig.EntryTitle(a) .. " + " .. GameConfig.EntryTitle(b) .. "\n= " ..
				GameConfig.EntryTitle(result) .. "  +$" .. formatNumber(result.Power) .. "/s"
			fuseButton.Text = "FUSE - $" .. formatNumber(GameConfig.FusionCost(a, b))
			fuseButton.BackgroundColor3 = PINK
		else
			fusionBox.Text = "Mega creatures cannot be fused again."
		end
	elseif a then
		fusionBox.Text = GameConfig.EntryTitle(a) .. " + ?\nPick one more creature!"
	else
		fusionBox.Text = "Pick 2 creatures: they merge into a new hybrid that earns " ..
			math.floor((GameConfig.FusionBonus - 1) * 100 + 0.5) .. "% more and frees a pen!"
	end
end

fuseButton.Activated:Connect(function()
	if selectedPens[1] and selectedPens[2] then
		actionRemote:FireServer("Fuse", selectedPens[1], selectedPens[2])
		selectedPens = {}
		refreshFusion()
	end
end)

local function rebuildPets(list)
	creatures = list or {}
	table.sort(creatures, function(x, y)
		return x.Pen < y.Pen
	end)
	local parts = {}
	for _, entry in ipairs(creatures) do
		table.insert(parts, entry.Pen .. GameConfig.EntryTitle(entry) .. tostring(entry.Power))
	end
	local signature = table.concat(parts, "|")
	if signature == petSignature then
		return
	end
	petSignature = signature
	for _, child in ipairs(petsScroll:GetChildren()) do
		if not child:IsA("UIListLayout") then
			child:Destroy()
		end
	end
	petRows = {}
	if #creatures == 0 then
		listLabel(petsScroll, "Empty", "No creatures yet!\nSteal an egg and hatch it in your base.", 70, SLOT)
	end
	for _, entry in ipairs(creatures) do
		local pen = entry.Pen
		local row = Instance.new("Frame")
		row.Name = "PetRow"
		row.Size = UDim2.new(1, -10, 0, 54)
		row.BackgroundColor3 = SLOT
		row.LayoutOrder = pen
		row.Parent = petsScroll
		round(row, 10)
		local creature = GameConfig.GetCreature(entry.Name)
		local title = makeLabel(row, "PetName", UDim2.new(1, -170, 1, 0), UDim2.fromOffset(10, 0),
			GameConfig.EntryTitle(entry) .. "\n+$" .. formatNumber(GameConfig.EntryIncome(entry)) .. "/s",
			nil, GameConfig.Rarities[creature.Rarity].Color, 16)
		title.TextXAlignment = Enum.TextXAlignment.Left
		local fuse = makeButton(row, "PickButton", UDim2.fromOffset(72, 40), UDim2.new(1, -156, 0, 7), "PICK", PINK, 15)
		fuse.Activated:Connect(function()
			local index = table.find(selectedPens, pen)
			if index then
				table.remove(selectedPens, index)
			else
				if #selectedPens >= 2 then
					table.remove(selectedPens, 1)
				end
				table.insert(selectedPens, pen)
			end
			refreshFusion()
		end)
		local price = "SELL\n$" .. formatNumber(GameConfig.SellPrice(entry))
		local sell = makeButton(row, "SellButton", UDim2.fromOffset(72, 40), UDim2.new(1, -78, 0, 7), price,
			Color3.fromRGB(205, 85, 65), 14)
		local confirmUntil = 0
		sell.Activated:Connect(function()
			if os.clock() < confirmUntil then
				actionRemote:FireServer("Sell", pen)
			else
				confirmUntil = os.clock() + 3
				sell.Text = "SURE?"
				task.delay(3, function()
					if sell.Parent then
						sell.Text = price
					end
				end)
			end
		end)
		petRows[pen] = { Fuse = fuse }
	end
	refreshFusion()
end
rebuildPets({})

----------------------------------------------------------------
-- INDEX
----------------------------------------------------------------
local indexPanel = makePanel("IndexPanel", "INDEX", Color3.fromRGB(45, 150, 190))
local indexScroll = makeScroll(indexPanel, "IndexScroll")
local indexTitle = listLabel(indexScroll, "IndexCount", "", 40, SLOT, WHITE, 18)

local indexRows, indexTotal = {}, 0
for _, zone in ipairs(GameConfig.Zones) do
	listLabel(indexScroll, "ZoneTitle", zone.DisplayName, 36, zone.AccentColor)
	for _, creature in ipairs(zone.Creatures) do
		local row = listLabel(indexScroll, "CreatureRow", "???", 38, SLOT, WHITE, 17)
		indexRows[creature.Name] = { Label = row, Creature = creature }
		indexTotal = indexTotal + 1
	end
end

local function refreshIndex(discoveredList, fusions)
	local discovered, count = {}, 0
	for _, creatureName in ipairs(discoveredList or {}) do
		discovered[creatureName] = true
	end
	for creatureName, rowData in pairs(indexRows) do
		local creature, label = rowData.Creature, rowData.Label
		if discovered[creatureName] then
			count = count + 1
			label.Text = creatureName .. " (" .. creature.Rarity .. ")  $" .. formatNumber(creature.Income) .. "/s"
			label.BackgroundColor3 = Color3.fromRGB(45, 95, 70)
			label.TextColor3 = GameConfig.Rarities[creature.Rarity].Color
		else
			label.Text = "???  (" .. creature.Rarity .. ")"
			label.BackgroundColor3 = SLOT
			label.TextColor3 = Color3.fromRGB(165, 165, 185)
		end
	end
	indexTitle.Text = "Discovered " .. count .. " / " .. indexTotal .. "   Fusions " .. (fusions or 0)
end
refreshIndex({})

----------------------------------------------------------------
-- CODES
----------------------------------------------------------------
local codesPanel = makePanel("CodesPanel", "CODES", Color3.fromRGB(35, 170, 120))
makeLabel(codesPanel, "CodesInfo", UDim2.new(1, -20, 0, 74), UDim2.fromOffset(10, 70),
	"Enter a code for free coins and Speed!\nNew codes come with updates.", SLOT, WHITE, 18)
local codeBox = Instance.new("TextBox")
codeBox.Name = "CodeBox"
codeBox.Size = UDim2.new(1, -20, 0, 56)
codeBox.Position = UDim2.fromOffset(10, 158)
codeBox.BackgroundColor3 = Color3.fromRGB(245, 245, 250)
codeBox.Text = ""
codeBox.PlaceholderText = "Type code here..."
codeBox.TextColor3 = INK
codeBox.Font = Enum.Font.FredokaOne
codeBox.TextSize = 24
codeBox.ClearTextOnFocus = false
codeBox.Parent = codesPanel
round(codeBox, 12)
local redeemButton = makeButton(codesPanel, "RedeemButton", UDim2.new(1, -20, 0, 58), UDim2.fromOffset(10, 228),
	"REDEEM", GREEN, 26)
redeemButton.Activated:Connect(function()
	if codeBox.Text ~= "" then
		actionRemote:FireServer("RedeemCode", codeBox.Text)
		codeBox.Text = ""
	end
end)

----------------------------------------------------------------
-- REBIRTH
----------------------------------------------------------------
local rebirthPanel = makePanel("RebirthPanel", "REBIRTH", Color3.fromRGB(150, 70, 220))
local rebirthInfo = makeLabel(rebirthPanel, "RebirthInfo", UDim2.new(1, -20, 0, 200), UDim2.fromOffset(10, 70),
	"", SLOT, WHITE, 19)
local rebirthConfirmUntil = 0
local rebirthButton = makeButton(rebirthPanel, "RebirthButton", UDim2.new(1, -20, 0, 62), UDim2.fromOffset(10, 286),
	"REBIRTH", Color3.fromRGB(150, 70, 220), 26)
rebirthButton.Activated:Connect(function()
	if os.clock() < rebirthConfirmUntil then
		rebirthConfirmUntil = 0
		rebirthButton.Text = "REBIRTH"
		actionRemote:FireServer("Rebirth")
	else
		rebirthConfirmUntil = os.clock() + 4
		rebirthButton.Text = "Are you sure? Tap again!"
		task.delay(4.1, function()
			if os.clock() >= rebirthConfirmUntil then
				rebirthButton.Text = "REBIRTH"
			end
		end)
	end
end)

----------------------------------------------------------------
-- Sol menu. Alt orta envantere (sopa/tuzak), sag alt ziplama tusuna ayrilir.
----------------------------------------------------------------
local menu = Instance.new("Frame")
menu.Name = "Menu"
menu.AnchorPoint = Vector2.new(0, 0.5)
menu.Position = UDim2.new(0, 8, 0.38, 0)
menu.Size = UDim2.fromOffset(156, 288)
menu.BackgroundTransparency = 1
menu.Parent = gui
addScale(menu, hudScales)
local grid = Instance.new("UIGridLayout")
grid.CellSize = UDim2.fromOffset(74, 66)
grid.CellPadding = UDim2.fromOffset(8, 8)
grid.SortOrder = Enum.SortOrder.LayoutOrder
grid.Parent = menu

local function menuButton(name, text, color, order, callback)
	local button = makeButton(menu, name, UDim2.fromOffset(74, 66), UDim2.new(), text, color, 16)
	button.LayoutOrder = order
	button.Activated:Connect(callback)
	return button
end
for order, def in ipairs({
	{ "ShopPanel", "SHOP", Color3.fromRGB(170, 70, 220) },
	{ "PetsPanel", "PETS\nFUSE", PINK },
	{ "IndexPanel", "INDEX", Color3.fromRGB(45, 150, 190) },
	{ "RebirthPanel", "REBIRTH", Color3.fromRGB(130, 70, 220) },
	{ "CodesPanel", "CODES", Color3.fromRGB(35, 170, 120) },
}) do
	menuButton(def[1] .. "Button", def[2], def[3], order, function()
		togglePanel(def[1])
	end)
end
local dailyButton = menuButton("DailyButton", "Daily", Color3.fromRGB(230, 150, 30), 6, function()
	claimDailyRemote:FireServer()
end)
local lockButton = menuButton("LockButton", "LOCK\nBASE", Color3.fromRGB(60, 120, 220), 7, function()
	actionRemote:FireServer("LockBase")
end)
rescale()

----------------------------------------------------------------
-- Sunucudan gelen veri
----------------------------------------------------------------
local creatureCount = nil
syncRemote.OnClientEvent:Connect(function(data)
	if type(data) ~= "table" then
		return
	end
	creatureCount = #data.Creatures
	incomeLabel.Text = "+$" .. formatNumber(data.IncomePerSecond) .. "/s"

	treadmillInfo.Text = "Treadmill Lv." .. data.TreadmillLevel .. " / " .. data.TreadmillMaxLevel ..
		"\n+" .. formatNumber(data.TreadmillGain) .. " Speed/s"
	treadmillButton.Text = data.TreadmillCost < 0 and "Treadmill MAX"
		or "Upgrade Treadmill - $" .. formatNumber(data.TreadmillCost)
	penInfo.Text = "Pens: " .. data.Pens .. " / " .. data.MaxPens .. "\nMore pens = more creatures earning!"
	penButton.Text = data.PenCost < 0 and "All Pens Unlocked" or "Buy Extra Pen - $" .. formatNumber(data.PenCost)

	for key, button in pairs(passButtons) do
		local def = GameConfig.GamePasses[key]
		local owned = data.PassesOwned and data.PassesOwned[key]
		button.Text = def.Name .. (owned and " - OWNED" or def.Id > 0 and " (Robux)" or " - Coming soon")
		button.BackgroundColor3 = (owned or def.Id <= 0) and GREY or Color3.fromRGB(190, 120, 30)
	end
	for key, button in pairs(productButtons) do
		local def = GameConfig.DeveloperProducts[key]
		local suffix = def.Id <= 0 and " - Coming soon"
			or key == "InstantHatch" and not data.HasHatchingEgg and " (place an egg first)" or " (Robux)"
		button.Text = def.Name .. suffix
		button.BackgroundColor3 = def.Id > 0 and Color3.fromRGB(30, 140, 190) or GREY
	end
	luckInfo.Text = data.LuckSecondsLeft > 0
		and "Luck Potion ACTIVE: " .. math.ceil(data.LuckSecondsLeft / 60) .. " min left"
		or "Luck Potion: not active"

	rebuildPets(data.Creatures)
	refreshIndex(data.Discovered, data.Fusions)

	rebirthInfo.Text = "Resets your Coins and Speed.\nYou keep creatures, pens and treadmill\nand earn +50% income forever!\n\nRebirths: " ..
		data.Rebirths .. "  (income x" .. string.format("%.1f", data.IncomeMultiplier) ..
		")\nNext cost: $" .. formatNumber(data.RebirthCost)

	if data.DailySecondsLeft <= 0 then
		dailyButton.Text = "DAILY\n+$" .. formatNumber(data.DailyReward)
		dailyButton.BackgroundColor3 = Color3.fromRGB(230, 150, 30)
	else
		dailyButton.Text = "DAILY\n" .. math.floor(data.DailySecondsLeft / 3600) .. "h " ..
			math.floor(data.DailySecondsLeft % 3600 / 60) .. "m"
		dailyButton.BackgroundColor3 = GREY
	end
	if data.LockSecondsLeft > 0 then
		lockButton.Text = "LOCKED\n" .. data.LockSecondsLeft .. "s"
		lockButton.BackgroundColor3 = GREEN
	elseif data.LockCooldownLeft > 0 then
		lockButton.Text = "LOCK\n" .. data.LockCooldownLeft .. "s"
		lockButton.BackgroundColor3 = GREY
	else
		lockButton.Text = "LOCK\nBASE"
		lockButton.BackgroundColor3 = Color3.fromRGB(60, 120, 220)
	end
end)

knockbackRemote.OnClientEvent:Connect(function(velocity)
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	if root then
		root.AssemblyLinearVelocity = velocity
	end
end)

----------------------------------------------------------------
-- Dunya: istemler, yon isini, animasyonlar
----------------------------------------------------------------
local map = workspace:WaitForChild("CrystalEggMap")
local basesFolder = map:WaitForChild("Bases")
local zonesFolder = map:WaitForChild("Zones")
local creaturesFolder = map:WaitForChild("Creatures")

map:WaitForChild("FusionAltar"):WaitForChild("FusionPrompt").Triggered:Connect(function()
	if not petsPanel.Visible then
		togglePanel("PetsPanel")
	end
end)

-- Yon isini: tasirken usse, hic yaratik yokken Crystal Forest'a
local beam = Instance.new("Beam")
beam.Color = ColorSequence.new(Color3.fromRGB(255, 235, 120))
beam.Width0, beam.Width1 = 1.2, 1.2
beam.FaceCamera = true
beam.LightEmission = 0.7
beam.Transparency = NumberSequence.new(0.35)
beam.Enabled = false
beam.Parent = gui

local function attachmentOn(part, name, offset)
	local attachment = part:FindFirstChild(name)
	if not attachment then
		attachment = Instance.new("Attachment")
		attachment.Name = name
		attachment.Position = offset
		attachment.Parent = part
	end
	return attachment
end

local function refreshGuides()
	local baseId, carrying = player:GetAttribute("BaseId"), player:GetAttribute("Carrying")
	local ownFloor = nil
	for _, base in ipairs(basesFolder:GetChildren()) do
		local mine = baseId ~= nil and base:GetAttribute("BaseId") == baseId
		if mine then
			ownFloor = base:FindFirstChild("Floor")
		end
		local pens = base:FindFirstChild("Pens")
		for _, pen in ipairs(pens and pens:GetChildren() or {}) do
			local prompt = pen:FindFirstChild("PlacePrompt")
			if prompt then
				prompt.Enabled = mine and carrying == true
			end
		end
	end
	local target = nil
	if carrying then
		target = ownFloor
	elseif creatureCount == 0 then
		local forest = zonesFolder:FindFirstChild("Zone_Forest")
		target = forest and forest:FindFirstChild("Floor")
	end
	local root = player.Character and player.Character:FindFirstChild("HumanoidRootPart")
	if target and root then
		beam.Attachment0 = attachmentOn(root, "GuideFrom", Vector3.new(0, -1.5, 0))
		beam.Attachment1 = attachmentOn(target, "GuideTo", Vector3.new(0, 2, 0))
		beam.Enabled = true
	else
		beam.Enabled = false
	end
end

task.spawn(function()
	while true do
		refreshGuides()
		task.wait(0.3)
	end
end)

-- Parcalarin koke gore yerini bir kez olcer; sonra her karede yeniden konumlar
local rigs = {} -- [model] = { Parts, Offsets, Anims, Hues, Phase, Current, Stride }
local function buildRig(model, root)
	local rig = { Parts = {}, Offsets = {}, Anims = {}, Hues = {}, Phase = math.random() * 6, Current = root.CFrame, Stride = 0 }
	for _, part in ipairs(model:GetChildren()) do
		if part:IsA("BasePart") and part ~= root then
			table.insert(rig.Parts, part)
			table.insert(rig.Offsets, root.CFrame:ToObjectSpace(part.CFrame))
			table.insert(rig.Anims, part:GetAttribute("Anim") or "")
			if part:GetAttribute("Hue") then
				table.insert(rig.Hues, part)
			end
		end
	end
	return rig
end

local function animate(rig, pivot, t, walk)
	local frames = {}
	local wing = math.sin(t * 5) * 0.28
	local tail = math.sin(t * 2.6) * 0.16
	local stride = math.sin(t * 9) * walk
	for i, offset in ipairs(rig.Offsets) do
		local anim = rig.Anims[i]
		local motion = nil
		if anim == "WingL" then
			motion = CFrame.Angles(0, 0, -wing)
		elseif anim == "WingR" then
			motion = CFrame.Angles(0, 0, wing)
		elseif anim == "Tail" then
			motion = CFrame.Angles(0, tail, 0)
		elseif anim == "LegA" then
			motion = CFrame.new(0, 0, stride)
		elseif anim == "LegB" then
			motion = CFrame.new(0, 0, -stride)
		elseif anim == "Orbit" then
			motion = CFrame.Angles(0, t * 1.2, 0)
		end
		frames[i] = motion and pivot * motion * offset or pivot * offset
	end
	workspace:BulkMoveTo(rig.Parts, frames, Enum.BulkMoveMode.FireCFrameChanged)
	if #rig.Hues > 0 then
		local color = Color3.fromHSV(t * 0.12 % 1, 0.55, 1)
		for _, part in ipairs(rig.Hues) do
			part.Color = color
		end
	end
end

local VIEW_DISTANCE = 170
RunService.RenderStepped:Connect(function(dt)
	local camera = workspace.CurrentCamera
	if not camera then
		return
	end
	local eye, now = camera.CFrame.Position, os.clock()

	for _, model in ipairs(creaturesFolder:GetChildren()) do
		local root = model.PrimaryPart
		if root and (root.Position - eye).Magnitude < VIEW_DISTANCE then
			local rig = rigs[model]
			if not rig then
				rig = buildRig(model, root)
				rigs[model] = rig
			end
			local t = now + rig.Phase
			local hop = math.abs(math.sin(t * 2.2)) * 0.22
			animate(rig, root.CFrame * CFrame.new(0, hop, 0) * CFrame.Angles(0, math.sin(t * 0.7) * 0.3, 0), t, 0.05)
		end
	end

	for _, zoneModel in ipairs(zonesFolder:GetChildren()) do
		local guard = zoneModel:FindFirstChild("Guard")
		local root = guard and guard.PrimaryPart
		local visual = guard and guard:FindFirstChild("Visual")
		if root and visual and visual.PrimaryPart then
			local rig = rigs[visual]
			if not rig then
				rig = buildRig(visual, visual.PrimaryPart)
				rigs[visual] = rig
			end
			local before = rig.Current.Position
			rig.Current = rig.Current:Lerp(root.CFrame, 1 - math.exp(-14 * dt))
			local speed = (rig.Current.Position - before).Magnitude / math.max(dt, 0.001)
			rig.Stride = rig.Stride + (math.clamp(speed / 20, 0, 1) - rig.Stride) * math.min(1, dt * 8)
			if (root.Position - eye).Magnitude < 260 then
				local bounce = math.abs(math.sin(now * 9)) * 0.5 * rig.Stride + math.sin(now * 1.6) * 0.12
				animate(rig, rig.Current * CFrame.new(0, bounce, 0), now, rig.Stride * 1.1)
			end
		end
	end
end)

creaturesFolder.ChildRemoved:Connect(function(model)
	rigs[model] = nil
end)
