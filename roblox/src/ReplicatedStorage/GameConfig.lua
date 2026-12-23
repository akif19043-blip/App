-- GameConfig (ModuleScript) - TAM SURUM v2
-- Oyunun tum sayilari burada. Degerleri degistirmek istersen sadece buraya dokun.
-- Nereye: ReplicatedStorage > ModuleScript, adi "GameConfig"
-- NOT: Sayilar ilk denge tahminidir; oyuncu verisine gore ayarlanacak.

local GameConfig = {}

-- Genel
GameConfig.GameName = "Steal a Crystal Egg!"
GameConfig.StartingCoins = 100
GameConfig.StartingSpeed = 0
GameConfig.BaseCount = 6        -- sunucudaki us sayisi
GameConfig.PensPerBase = 6      -- her uste toplam yuva pedi
GameConfig.StartingPens = 3     -- baslangicta acik yuva
GameConfig.EggRespawnSeconds = 20
GameConfig.CarrySpeedMultiplier = 0.75 -- yumurta tasirken yavaslama
GameConfig.BaseWalkSpeed = 16
GameConfig.MaxWalkSpeed = 60
GameConfig.WalkSpeedGain = 8     -- WalkSpeedFor icindeki artis katsayisi

-- Bekci: takip sikligi, yakalama mesafesi, yuvasindan en fazla uzaklasma
GameConfig.GuardCatchDistance = 6.5
GameConfig.GuardLeash = 130
GameConfig.GuardReactionSeconds = 0.4 -- yumurta alininca bekcinin uyanma suresi
GameConfig.NestRefreshSeconds = 120   -- calinmayan yumurta bu surede yenilenir

-- Yaratik satma ve birlestirme (fusion)
GameConfig.SellSeconds = 45        -- satis fiyati = gelir x bu kadar saniye
GameConfig.FusionBonus = 1.25      -- yeni gelir = (A + B) x bu carpan
GameConfig.FusionCostSeconds = 20  -- maliyet = (A + B) x bu kadar saniye
GameConfig.FusionMinCost = 50
GameConfig.MaxTier = 3             -- 1 = normal, 2 = hibrit, 3 = mega hibrit

-- Gunluk odul
GameConfig.DailyReward = 1000
GameConfig.DailyCooldownSeconds = 20 * 60 * 60 -- 20 saat

-- Meteor yumurtasi eventi
GameConfig.MeteorFirstDelaySeconds = 120  -- sunucu acildiktan 2 dk sonra ilk meteor
GameConfig.MeteorIntervalSeconds = 600    -- sonra her 10 dakikada bir
GameConfig.MeteorLifetimeSeconds = 120    -- alinmazsa kaybolur
GameConfig.MeteorZones = { "Volcano", "Snow", "Jungle" }

-- Rebirth: maliyet = RebirthBaseCost * (RebirthCostGrowth ^ mevcut rebirth)
-- Rebirth Coins+Speed'i sifirlar, yaratiklar ve yuvalar kalir.
GameConfig.RebirthBaseCost = 100000
GameConfig.RebirthCostGrowth = 4
GameConfig.RebirthIncomeBonusPerLevel = 0.5

-- Cevrimdisi kazanc
GameConfig.OfflineMaxSeconds = 8 * 60 * 60
GameConfig.OfflineEfficiency = 0.5
GameConfig.OfflineMinSeconds = 300

-- PvP savunma
GameConfig.BatCooldownSeconds = 0.8
GameConfig.BatRange = 10
GameConfig.BatKnockback = 55
GameConfig.TrapCount = 3
GameConfig.TrapRefillSeconds = 60
GameConfig.TrapLifetimeSeconds = 90
GameConfig.TrapFreezeSeconds = 3
GameConfig.BaseLockSeconds = 60
GameConfig.BaseLockCooldownSeconds = 180

-- Sans iksiri (developer product): sure icinde yuvaya konan veya catlayan
-- NORMAL yumurtalar bu olasiliklarla (%) mutasyon kazanir. Olasiliklar magazada
-- oyuncuya aynen gosterilir; degistirirsen metin kendiliginden guncellenir.
GameConfig.LuckPotionSeconds = 15 * 60
GameConfig.LuckGoldenChance = 24
GameConfig.LuckRainbowChance = 6

-- Kosu bandi
GameConfig.TreadmillMaxLevel = 14
GameConfig.TreadmillSpeedPerSecond = {
	10, 25, 50, 90, 150, 240, 380, 600, 950, 1500, 2400, 3800, 6000, 9500,
}
GameConfig.TreadmillUpgradeCosts = {
	250, 750, 2000, 5000, 12000, 30000, 75000, 180000, 450000,
	1100000, 2700000, 6500000, 16000000,
}

-- Ekstra yuva fiyatlari: PenCosts[acilacak yuva numarasi] = fiyat
GameConfig.PenCosts = {
	[4] = 1000,
	[5] = 6000,
	[6] = 25000,
}

-- Kodlar: tek kullanımlık, sunucuda dogrulanir. Yeni kod icin satir ekle.
-- Toplam Speed 500'un (Moon Lake siniri) altinda kalmali ki kodlar bolge atlatmasin.
GameConfig.Codes = {
	WELCOME = { Coins = 500, Speed = 100 },
	CRYSTAL = { Coins = 1500, Speed = 150 },
	UPDATE1 = { Coins = 2500, Speed = 200 },
}

----------------------------------------------------------------
-- PARA KAZANMA (Robux) - ID'ler Creator Hub'da olusturulunca buraya yapistirilir
-- 0 = devre disi (magazada "Coming soon" gorunur). Adimlar: YAYIN-VE-PARA.md
----------------------------------------------------------------
GameConfig.GamePasses = {
	DoubleCoins = { Id = 0, Name = "2x Coins", Description = "Double creature income forever!" },
	DoubleSpeed = { Id = 0, Name = "2x Speed", Description = "Train Speed twice as fast!" },
	VIP = { Id = 0, Name = "VIP", Description = "+25% income and a golden VIP tag!" },
	ExtraPen = { Id = 0, Name = "All Pens", Description = "Unlock all 6 pens instantly!" },
}
GameConfig.DeveloperProducts = {
	InstantHatch = { Id = 0, Name = "Instant Hatch", Description = "Hatch your waiting egg right now!" },
	LuckPotion = { Id = 0, Name = "Luck Potion", Description = "Normal eggs can turn Golden or Rainbow for 15 minutes!" },
	CoinsPack = { Id = 0, Name = "Coins Pack", Description = "A big pile of coins!" },
}
GameConfig.VipIncomeMultiplier = 1.25
GameConfig.CoinsPackAmount = 50000 -- rebirth carpani ile carpilır

----------------------------------------------------------------
-- SESLER: Roblox'un icinde hazir gelen (rbxasset) sesler; yukleme gerekmez.
-- Kendi sesin icin sayi ID yaz (or. Hatch = 123456). 0 = kapali.
----------------------------------------------------------------
GameConfig.Sounds = {
	Hatch = "rbxasset://sounds/victory.wav",
	Steal = "rbxasset://sounds/unsheath.wav",
	Meteor = "rbxasset://sounds/Rocket shot.wav",
	Rebirth = "rbxasset://sounds/victory.wav",
	Fuse = "rbxasset://sounds/electronicpingshort.wav",
	Bat = "rbxasset://sounds/swordslash.wav",
	Click = "rbxasset://sounds/button.wav",
}

-- Nadirlikler: agirlik (sans), renk
GameConfig.Rarities = {
	Common =    { Weight = 60, Color = Color3.fromRGB(180, 190, 200) },
	Rare =      { Weight = 25, Color = Color3.fromRGB(70, 160, 255) },
	Epic =      { Weight = 10, Color = Color3.fromRGB(175, 85, 255) },
	Legendary = { Weight = 4,  Color = Color3.fromRGB(255, 190, 40) },
	Mythic =    { Weight = 1,  Color = Color3.fromRGB(255, 70, 120) },
}

GameConfig.MeteorRarityWeights = {
	Rare = 35,
	Epic = 35,
	Legendary = 22,
	Mythic = 8,
}

-- Mutasyonlar: sans (%) ve gelir carpani
GameConfig.Mutations = {
	{ Name = "Normal",  Chance = 85, Multiplier = 1 },
	{ Name = "Golden",  Chance = 12, Multiplier = 2.5 },
	{ Name = "Rainbow", Chance = 3,  Multiplier = 5 },
}
GameConfig.MeteorMutations = {
	{ Name = "Normal",  Chance = 55, Multiplier = 1 },
	{ Name = "Golden",  Chance = 30, Multiplier = 2.5 },
	{ Name = "Rainbow", Chance = 15, Multiplier = 5 },
}

----------------------------------------------------------------
-- Bolgeler ve yaratiklar (6 bolge, 24 yaratik)
----------------------------------------------------------------
GameConfig.Zones = {
	{
		Name = "Forest",
		DisplayName = "Crystal Forest",
		RequiredSpeed = 0,
		GuardSpeed = 14,
		GuardName = "Forest Guardian",
		FloorColor = Color3.fromRGB(85, 170, 80),
		AccentColor = Color3.fromRGB(45, 120, 55),
		Creatures = {
			{ Name = "Moss Chick", Kind = "Bird",   Rarity = "Common", Income = 2,  HatchSeconds = 10, Color = Color3.fromRGB(140, 220, 120) },
			{ Name = "Pebble Pup", Kind = "Beast",   Rarity = "Common", Income = 4,  HatchSeconds = 15, Color = Color3.fromRGB(170, 160, 150) },
			{ Name = "Dew Fox", Kind = "Fox",      Rarity = "Rare",   Income = 10, HatchSeconds = 30, Color = Color3.fromRGB(90, 200, 230) },
			{ Name = "Crystal Owl", Kind = "Owl",  Rarity = "Epic",   Income = 30, HatchSeconds = 60, Color = Color3.fromRGB(160, 110, 255) },
		},
	},
	{
		Name = "Lake",
		DisplayName = "Moon Lake",
		RequiredSpeed = 500,
		GuardSpeed = 22,
		GuardName = "Lake Guardian",
		FloorColor = Color3.fromRGB(70, 150, 220),
		AccentColor = Color3.fromRGB(40, 100, 180),
		Creatures = {
			{ Name = "Bubble Fish", Kind = "Fish",   Rarity = "Common",    Income = 15,  HatchSeconds = 20,  Color = Color3.fromRGB(120, 220, 255) },
			{ Name = "Mist Turtle", Kind = "Turtle",   Rarity = "Rare",      Income = 40,  HatchSeconds = 45,  Color = Color3.fromRGB(110, 190, 170) },
			{ Name = "Pearl Serpent", Kind = "Serpent", Rarity = "Epic",      Income = 120, HatchSeconds = 90,  Color = Color3.fromRGB(240, 230, 255) },
			{ Name = "Moon Jelly", Kind = "Jelly",    Rarity = "Legendary", Income = 350, HatchSeconds = 180, Color = Color3.fromRGB(255, 200, 240) },
		},
	},
	{
		Name = "Volcano",
		DisplayName = "Ember Volcano",
		RequiredSpeed = 5000,
		GuardSpeed = 29,
		GuardName = "Volcano Guardian",
		FloorColor = Color3.fromRGB(90, 70, 70),
		AccentColor = Color3.fromRGB(255, 110, 40),
		Creatures = {
			{ Name = "Ember Lizard", Kind = "Lizard",     Rarity = "Rare",      Income = 150,  HatchSeconds = 60,  Color = Color3.fromRGB(255, 140, 60) },
			{ Name = "Magma Golem", Kind = "Golem",      Rarity = "Epic",      Income = 450,  HatchSeconds = 120, Color = Color3.fromRGB(200, 80, 50) },
			{ Name = "Obsidian Phoenix", Kind = "Phoenix", Rarity = "Legendary", Income = 1400, HatchSeconds = 300, Color = Color3.fromRGB(70, 60, 90) },
			{ Name = "Prism Dragon", Kind = "Dragon",     Rarity = "Mythic",    Income = 5000, HatchSeconds = 600, Color = Color3.fromRGB(255, 90, 200) },
		},
	},
	{
		Name = "Snow",
		DisplayName = "Frosty Peaks",
		RequiredSpeed = 25000,
		GuardSpeed = 35,
		GuardName = "Frost Guardian",
		FloorColor = Color3.fromRGB(225, 240, 250),
		AccentColor = Color3.fromRGB(120, 190, 235),
		Creatures = {
			{ Name = "Snow Bunny", Kind = "Bunny",   Rarity = "Rare",      Income = 800,   HatchSeconds = 90,  Color = Color3.fromRGB(245, 250, 255) },
			{ Name = "Ice Penguin", Kind = "Penguin",  Rarity = "Epic",      Income = 2200,  HatchSeconds = 180, Color = Color3.fromRGB(90, 140, 210) },
			{ Name = "Aurora Deer", Kind = "Deer",  Rarity = "Legendary", Income = 6500,  HatchSeconds = 360, Color = Color3.fromRGB(150, 255, 210) },
			{ Name = "Aurora Wyrm", Kind = "Serpent",  Rarity = "Mythic",    Income = 22000, HatchSeconds = 720, Color = Color3.fromRGB(120, 255, 190) },
		},
	},
	{
		Name = "Jungle",
		DisplayName = "Emerald Jungle",
		RequiredSpeed = 100000,
		GuardSpeed = 40,
		GuardName = "Jungle Guardian",
		FloorColor = Color3.fromRGB(35, 130, 70),
		AccentColor = Color3.fromRGB(20, 90, 50),
		Creatures = {
			{ Name = "Vine Monkey", Kind = "Monkey",    Rarity = "Rare",      Income = 4000,   HatchSeconds = 120, Color = Color3.fromRGB(160, 120, 80) },
			{ Name = "Jade Jaguar", Kind = "Beast",    Rarity = "Epic",      Income = 11000,  HatchSeconds = 240, Color = Color3.fromRGB(60, 200, 130) },
			{ Name = "Canopy Parrot", Kind = "Bird",  Rarity = "Legendary", Income = 32000,  HatchSeconds = 480, Color = Color3.fromRGB(255, 90, 90) },
			{ Name = "Verdant Titan", Kind = "Golem",  Rarity = "Mythic",    Income = 100000, HatchSeconds = 900, Color = Color3.fromRGB(40, 180, 90) },
		},
	},
	{
		Name = "CrystalCave",
		DisplayName = "Crystal Cave",
		RequiredSpeed = 500000,
		GuardSpeed = 46,
		GuardName = "Crystal Guardian",
		FloorColor = Color3.fromRGB(70, 55, 110),
		AccentColor = Color3.fromRGB(190, 110, 255),
		Creatures = {
			{ Name = "Shard Sprite", Kind = "Sprite",           Rarity = "Rare",      Income = 20000,  HatchSeconds = 180,  Color = Color3.fromRGB(200, 170, 255) },
			{ Name = "Geode Golem", Kind = "Golem",            Rarity = "Epic",      Income = 60000,  HatchSeconds = 360,  Color = Color3.fromRGB(150, 110, 220) },
			{ Name = "Prism Queen", Kind = "Queen",            Rarity = "Legendary", Income = 180000, HatchSeconds = 720,  Color = Color3.fromRGB(255, 170, 240) },
			{ Name = "Eternal Crystal Dragon", Kind = "Dragon", Rarity = "Mythic",    Income = 600000, HatchSeconds = 1200, Color = Color3.fromRGB(170, 240, 255) },
		},
	},
}

----------------------------------------------------------------
-- Yardimcilar
----------------------------------------------------------------
function GameConfig.GetZone(zoneName)
	for _, zone in ipairs(GameConfig.Zones) do
		if zone.Name == zoneName then
			return zone
		end
	end
	return nil
end

function GameConfig.GetCreature(creatureName)
	for _, zone in ipairs(GameConfig.Zones) do
		for _, creature in ipairs(zone.Creatures) do
			if creature.Name == creatureName then
				return creature, zone
			end
		end
	end
	return nil, nil
end

function GameConfig.GetMutationMultiplier(mutationName)
	for _, mutation in ipairs(GameConfig.Mutations) do
		if mutation.Name == mutationName then
			return mutation.Multiplier
		end
	end
	return 1
end

-- Logaritmik: antrenman her bolgede fark yaratir, hiz erken tavana vurmaz.
function GameConfig.WalkSpeedFor(speedStat)
	local walk = GameConfig.BaseWalkSpeed
		+ GameConfig.WalkSpeedGain * math.log10(1 + math.max(speedStat, 0) / 50)
	return math.min(walk, GameConfig.MaxWalkSpeed)
end

----------------------------------------------------------------
-- Yaratik kaydi: { Name, Mutation, Pen, Tier?, Partner?, Power? }
-- Power = birlesmis yaratigin (mutasyon dahil) sabit geliri.
----------------------------------------------------------------
function GameConfig.EntryIncome(entry)
	if entry.Power then
		return entry.Power
	end
	local creature = GameConfig.GetCreature(entry.Name)
	if not creature then
		return 0
	end
	return creature.Income * GameConfig.GetMutationMultiplier(entry.Mutation)
end

function GameConfig.EntryTitle(entry)
	local title = entry.Name
	if entry.Partner then
		if entry.Partner == entry.Name then
			title = "Twin " .. entry.Name
		else
			-- "Moss Chick" + "Dew Fox" -> "Moss Fox"
			title = string.match(entry.Partner, "^(%S+)") .. " " .. string.match(entry.Name, "(%S+)$")
		end
	end
	if (entry.Tier or 1) >= 3 then
		title = "Mega " .. title
	end
	if entry.Mutation ~= "Normal" then
		title = entry.Mutation .. " " .. title
	end
	return title
end

function GameConfig.SellPrice(entry)
	return math.max(10, math.floor(GameConfig.EntryIncome(entry) * GameConfig.SellSeconds))
end

function GameConfig.FusionCost(a, b)
	local sum = GameConfig.EntryIncome(a) + GameConfig.EntryIncome(b)
	return math.max(GameConfig.FusionMinCost, math.floor(sum * GameConfig.FusionCostSeconds))
end

function GameConfig.CanFuse(a, b)
	return math.max(a.Tier or 1, b.Tier or 1) < GameConfig.MaxTier
end

-- Iki yaratiktan yeni kayit uretir (Pen'i cagiran belirler)
function GameConfig.FuseEntries(a, b)
	local incomeA, incomeB = GameConfig.EntryIncome(a), GameConfig.EntryIncome(b)
	local main, other = a, b
	if incomeB > incomeA then
		main, other = b, a
	end
	local mutation = a.Mutation
	if GameConfig.GetMutationMultiplier(b.Mutation) > GameConfig.GetMutationMultiplier(a.Mutation) then
		mutation = b.Mutation
	end
	return {
		Name = main.Name,
		Partner = other.Name,
		Mutation = mutation,
		Tier = math.max(a.Tier or 1, b.Tier or 1) + 1,
		Power = math.floor((incomeA + incomeB) * GameConfig.FusionBonus * 10) / 10,
	}
end

function GameConfig.RebirthCost(rebirths)
	return math.floor(GameConfig.RebirthBaseCost * (GameConfig.RebirthCostGrowth ^ rebirths))
end

function GameConfig.RebirthMultiplier(rebirths)
	return 1 + rebirths * GameConfig.RebirthIncomeBonusPerLevel
end

function GameConfig.FormatNumber(amount)
	amount = math.floor(amount)
	local absAmount = math.abs(amount)
	if absAmount >= 1000000000000 then
		return string.format("%.1fT", amount / 1000000000000)
	elseif absAmount >= 1000000000 then
		return string.format("%.1fB", amount / 1000000000)
	elseif absAmount >= 1000000 then
		return string.format("%.1fM", amount / 1000000)
	elseif absAmount >= 1000 then
		return string.format("%.1fK", amount / 1000)
	end
	return tostring(amount)
end

return GameConfig
