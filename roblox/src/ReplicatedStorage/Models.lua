-- Models (ModuleScript) - v2
-- Yumurta, yaratik ve bekci modellerini kodla uretir. Mesh ID'si gerekmez.
-- Nereye: ReplicatedStorage > ModuleScript, adi "Models"
-- Tum modeller -Z yonune bakar. Istemci "Anim" attribute'una gore oynatir:
--   WingL/WingR kanat, LegA/LegB bacak, Tail kuyruk, Hue gokkusagi rengi.

local Models = {}

local WHITE = Color3.fromRGB(255, 255, 255)
local DARK = Color3.fromRGB(25, 25, 38)
local CREAM = Color3.fromRGB(252, 244, 226)
local CRYSTAL = Color3.fromRGB(170, 240, 255)
local BLUSH = Color3.fromRGB(255, 150, 180)

local function shade(color, amount)
	-- amount > 0 acar, < 0 koyulastirir
	if amount >= 0 then
		return color:Lerp(WHITE, amount)
	end
	return color:Lerp(Color3.new(0, 0, 0), -amount)
end

-- kit: olcekli parca ureticisi. Konumlar kok merkezine gore stud cinsinden.
-- hueColor verilirse o renkteki parcalar gokkusagi (Hue) olarak isaretlenir.
local function makeKit(model, origin, scale, hueColor)
	local kit = {}

	local function base(name, size, offset, color, material, rotation, anim)
		local p = Instance.new("Part")
		p.Name = name
		p.Size = size * scale
		p.Color = color
		p.Material = material or Enum.Material.SmoothPlastic
		p.TopSurface = Enum.SurfaceType.Smooth
		p.BottomSurface = Enum.SurfaceType.Smooth
		p.Anchored = true
		p.CanCollide = false
		p.CanQuery = false
		p.CanTouch = false
		p.Massless = true
		local cf = origin * CFrame.new(offset * scale)
		if rotation then
			cf = cf * CFrame.Angles(math.rad(rotation.X), math.rad(rotation.Y), math.rad(rotation.Z))
		end
		p.CFrame = cf
		if anim then
			p:SetAttribute("Anim", anim)
		end
		if hueColor and color == hueColor then
			p:SetAttribute("Hue", true)
		end
		p.Parent = model
		return p
	end

	-- Elipsoid. Part.Shape=Ball elipsoid cizemez (en kisa kenara gore kure olur),
	-- bu yuzden SpecialMesh Sphere kullanilir.
	function kit.ball(name, size, offset, color, material, rotation, anim)
		local p = base(name, size, offset, color, material, rotation, anim)
		local mesh = Instance.new("SpecialMesh")
		mesh.MeshType = Enum.MeshType.Sphere
		mesh.Parent = p
		return p
	end
	kit.block = base

	-- Kristal: ince uzun, 45 derece donuk blok
	function kit.gem(name, size, offset, color, rotation, anim)
		local r = rotation or Vector3.new(0, 0, 0)
		return base(name, size, offset, color, Enum.Material.Neon, Vector3.new(r.X, r.Y + 45, r.Z), anim)
	end

	-- Buyuk parlak gozler: beyaz + bebek + isilti
	function kit.eyes(y, z, spread, size, iris)
		for _, side in ipairs({ -1, 1 }) do
			local x = side * spread
			kit.ball("EyeWhite", Vector3.new(size, size * 1.2, size * 0.45), Vector3.new(x, y, z), WHITE)
			kit.ball("EyeIris", Vector3.new(size * 0.72, size * 0.92, size * 0.35),
				Vector3.new(x * 0.95, y - size * 0.04, z - size * 0.13), iris or DARK)
			kit.ball("EyePupil", Vector3.new(size * 0.48, size * 0.66, size * 0.3),
				Vector3.new(x * 0.93, y - size * 0.04, z - size * 0.19), DARK)
			kit.ball("EyeShine", Vector3.new(size * 0.22, size * 0.24, size * 0.14),
				Vector3.new(x * 0.93 + size * 0.12, y + size * 0.2, z - size * 0.31), WHITE, Enum.Material.Neon)
			kit.ball("Cheek", Vector3.new(size * 0.6, size * 0.34, size * 0.25),
				Vector3.new(x * 1.45, y - size * 0.78, z + size * 0.13), BLUSH)
		end
	end

	function kit.pair(callback)
		for _, side in ipairs({ -1, 1 }) do
			callback(side)
		end
	end
	return kit
end

----------------------------------------------------------------
-- Turler. c = { main, accent, light, dark }. Boy yaklasik 3-4 stud, taban y = -1.6
----------------------------------------------------------------
local V = Vector3.new
local kinds = {}

local function legs(k, color, x, zFront, zBack, height, width)
	k.pair(function(s)
		k.ball("Leg", V(width, height, width), V(s * x, -1.6 + height / 2, zFront), color, nil, nil, s < 0 and "LegA" or "LegB")
		k.ball("Leg", V(width, height, width), V(s * x, -1.6 + height / 2, zBack), color, nil, nil, s < 0 and "LegB" or "LegA")
		k.ball("Paw", V(width * 1.15, width * 0.6, width * 1.4), V(s * x, -1.6 + width * 0.25, zFront - width * 0.2), shade(color, 0.35))
	end)
end

local function quadruped(k, c)
	k.ball("Body", V(2.1, 1.8, 2.8), V(0, -0.35, 0.5), c.main)
	k.ball("Chest", V(1.5, 1.35, 1.1), V(0, -0.45, -0.55), c.light)
	k.ball("Head", V(2.3, 2.1, 2), V(0, 0.95, -0.95), c.main)
	legs(k, c.main, 0.62, -0.35, 1.35, 1.1, 0.68)
	k.eyes(1.05, -1.82, 0.53, 0.58, c.accent)
end

function kinds.Beast(k, c)
	quadruped(k, c)
	k.ball("Snout", V(1.05, 0.72, 0.8), V(0, 0.52, -1.85), c.light)
	k.ball("Nose", V(0.36, 0.25, 0.25), V(0, 0.72, -2.24), DARK)
	k.pair(function(s)
		k.ball("Ear", V(0.72, 0.85, 0.4), V(s * 0.85, 1.95, -0.75), c.main, nil, V(0, 0, s * -22))
		k.ball("EarIn", V(0.42, 0.5, 0.3), V(s * 0.83, 1.93, -0.86), c.accent, nil, V(0, 0, s * -22))
		k.ball("Spot", V(0.35, 0.55, 0.7), V(s * 0.93, 0.05, 0.9), c.dark)
		k.ball("Spot", V(0.4, 0.4, 0.5), V(s * 0.6, 0.38, 1.35), c.dark)
	end)
	k.ball("Tail", V(0.42, 0.42, 1.7), V(0, 0.2, 2.3), c.main, nil, V(35, 0, 0), "Tail")
end

function kinds.Fox(k, c)
	quadruped(k, c)
	k.ball("Snout", V(0.75, 0.55, 1.1), V(0, 0.5, -2), c.light)
	k.ball("Nose", V(0.3, 0.25, 0.25), V(0, 0.6, -2.52), DARK)
	k.pair(function(s)
		k.ball("Ear", V(0.75, 1.5, 0.4), V(s * 0.75, 2.15, -0.75), c.main, nil, V(0, 0, s * -16))
		k.ball("EarIn", V(0.42, 0.95, 0.3), V(s * 0.75, 2.08, -0.87), c.light, nil, V(0, 0, s * -16))
	end)
	k.ball("Tail", V(1.1, 1.1, 2.3), V(0, 0.45, 2.5), c.main, nil, V(38, 0, 0), "Tail")
	k.ball("TailTip", V(0.85, 0.85, 1.1), V(0, 1.15, 3.35), WHITE, nil, V(38, 0, 0), "Tail")
end

function kinds.Bunny(k, c)
	quadruped(k, c)
	k.ball("Muzzle", V(0.8, 0.5, 0.45), V(0, 0.45, -1.88), WHITE)
	k.ball("Nose", V(0.28, 0.2, 0.2), V(0, 0.62, -2.1), BLUSH)
	k.pair(function(s)
		k.ball("Ear", V(0.6, 2.2, 0.4), V(s * 0.5, 2.7, -0.65), c.main, nil, V(6, 0, s * -10))
		k.ball("EarIn", V(0.34, 1.6, 0.3), V(s * 0.5, 2.68, -0.78), BLUSH, nil, V(6, 0, s * -10))
	end)
	k.ball("Tail", V(0.9, 0.9, 0.9), V(0, 0, 1.95), WHITE)
end

function kinds.Deer(k, c)
	quadruped(k, c)
	k.ball("Snout", V(0.85, 0.65, 0.95), V(0, 0.48, -1.9), c.light)
	k.ball("Nose", V(0.32, 0.25, 0.2), V(0, 0.6, -2.35), DARK)
	k.pair(function(s)
		k.ball("Ear", V(1, 0.45, 0.35), V(s * 1.25, 1.5, -0.75), c.main, nil, V(0, 0, s * 22))
		k.gem("Antler", V(0.24, 1.9, 0.24), V(s * 0.7, 2.6, -0.7), c.crystal, V(0, 0, s * -22))
		k.gem("AntlerB", V(0.2, 1, 0.2), V(s * 1.35, 2.95, -0.7), c.crystal, V(0, 0, s * -58))
		k.gem("AntlerC", V(0.18, 0.8, 0.18), V(s * 0.72, 3.4, -0.9), c.crystal, V(25, 0, s * 15))
		k.ball("Spot", V(0.3, 0.35, 0.35), V(s * 0.88, 0.1, 0.9), WHITE)
		k.ball("Spot", V(0.3, 0.3, 0.3), V(s * 0.7, 0.35, 1.45), WHITE)
	end)
	k.ball("Tail", V(0.5, 0.75, 0.5), V(0, 0.2, 1.95), WHITE, nil, V(25, 0, 0), "Tail")
end

function kinds.Lizard(k, c)
	quadruped(k, c)
	k.ball("Snout", V(1.4, 0.7, 1), V(0, 0.45, -1.9), c.light)
	for i = 0, 4 do
		k.gem("Spike", V(0.42, 0.95 - i * 0.1, 0.42), V(0, 2 - i * 0.42, -0.8 + i * 0.72), c.crystal, V(-20, 0, 0))
	end
	k.ball("Tail", V(0.85, 0.8, 2.2), V(0, -0.6, 2.45), c.main, nil, V(-8, 0, 0), "Tail")
	k.ball("TailTip", V(0.5, 0.5, 1.5), V(0, -0.4, 3.75), c.accent, nil, V(15, 0, 0), "Tail")
end

function kinds.Monkey(k, c)
	k.ball("Body", V(1.8, 2.1, 1.6), V(0, -0.5, 0.2), c.main)
	k.ball("Belly", V(1.25, 1.5, 0.7), V(0, -0.55, -0.4), c.light)
	k.ball("Head", V(2.3, 2, 1.9), V(0, 1.15, -0.1), c.main)
	k.ball("Face", V(1.8, 1.4, 0.7), V(0, 1, -0.8), c.light)
	k.eyes(1.15, -1.1, 0.42, 0.5, c.accent)
	k.ball("Nose", V(0.26, 0.18, 0.2), V(0, 0.78, -1.17), DARK)
	k.pair(function(s)
		k.ball("Ear", V(0.45, 0.85, 0.7), V(s * 1.2, 1.15, 0), c.light)
		k.ball("Arm", V(0.5, 1.8, 0.55), V(s * 1.1, -0.35, -0.1), c.main, nil, V(0, 0, s * 28), s < 0 and "LegA" or "LegB")
		k.ball("Foot", V(0.75, 0.5, 1.05), V(s * 0.55, -1.4, -0.1), c.light)
		k.ball("Leaf", V(0.9, 0.22, 0.5), V(s * 0.42, 2.2, 0), c.accent, nil, V(0, 0, s * 28))
	end)
	k.ball("Tail", V(0.34, 2.2, 0.34), V(0, 0.1, 1.35), c.main, nil, V(28, 0, 0), "Tail")
	k.ball("TailCurl", V(0.5, 0.5, 0.75), V(0, 1.1, 1.65), c.dark, nil, nil, "Tail")
end

local function birdBody(k, c, eyeSize)
	k.ball("Body", V(2.5, 2.7, 2.4), V(0, 0, 0), c.main)
	k.ball("Belly", V(1.8, 1.9, 0.9), V(0, -0.35, -0.85), c.light)
	k.eyes(0.62, -1.02, 0.5, eyeSize or 0.62, c.accent)
	k.pair(function(s)
		k.ball("Foot", V(0.65, 0.28, 0.9), V(s * 0.5, -1.45, -0.3), Color3.fromRGB(255, 170, 60))
	end)
end

local BEAK = Color3.fromRGB(255, 180, 50)

function kinds.Bird(k, c)
	birdBody(k, c)
	k.ball("Beak", V(0.55, 0.42, 0.75), V(0, 0.22, -1.42), BEAK)
	k.pair(function(s)
		k.ball("Wing", V(0.4, 1.4, 1.5), V(s * 1.3, 0, 0.15), c.accent, nil, V(12, 0, s * 14), s < 0 and "WingL" or "WingR")
	end)
	for i = -1, 1 do
		k.ball("Crest", V(0.3, 1.05, 0.38), V(i * 0.3, 1.6, 0.05), c.accent, nil, V(12, 0, i * -24))
		k.ball("TailFeather", V(0.42, 0.24, 1.5), V(i * 0.38, -0.1, 1.55), i == 0 and c.dark or c.accent, nil, V(28, i * 18, 0), "Tail")
	end
end

function kinds.Owl(k, c)
	birdBody(k, c, 0.9)
	k.ball("Beak", V(0.34, 0.5, 0.4), V(0, 0.22, -1.32), BEAK)
	k.pair(function(s)
		k.gem("EarTuft", V(0.4, 1.15, 0.4), V(s * 0.78, 1.55, -0.25), c.crystal, V(0, 0, s * -24))
		k.ball("Wing", V(0.42, 1.9, 1.5), V(s * 1.32, -0.1, 0.15), c.dark, nil, V(8, 0, s * 10), s < 0 and "WingL" or "WingR")
	end)
	for i = -1, 1 do
		k.ball("Feather", V(0.42, 0.42, 0.25), V(i * 0.5, -0.45, -1.24), c.main)
	end
	k.gem("BackCrystal", V(0.5, 1.4, 0.5), V(0, 0.6, 1.3), c.crystal, V(35, 0, 0))
end

function kinds.Penguin(k, c)
	k.ball("Body", V(2.3, 3.1, 2.1), V(0, 0, 0), c.main)
	k.ball("Belly", V(1.8, 2.3, 0.9), V(0, -0.3, -0.72), WHITE)
	k.ball("FaceMask", V(1.6, 1, 0.6), V(0, 0.75, -0.75), WHITE)
	k.eyes(0.82, -0.98, 0.42, 0.5, c.accent)
	k.ball("Beak", V(0.55, 0.3, 0.6), V(0, 0.42, -1.22), BEAK)
	k.pair(function(s)
		k.ball("Flipper", V(0.32, 1.65, 0.85), V(s * 1.22, -0.05, 0), c.dark, nil, V(0, 0, s * 20), s < 0 and "WingL" or "WingR")
		k.ball("Foot", V(0.8, 0.28, 1), V(s * 0.5, -1.5, -0.25), BEAK)
	end)
	k.ball("Scarf", V(2.5, 0.5, 2.35), V(0, 0.2, 0), Color3.fromRGB(255, 90, 110))
	k.ball("ScarfEnd", V(0.45, 1, 0.25), V(0.62, -0.25, -1.08), Color3.fromRGB(255, 90, 110), nil, V(0, 0, 10))
	k.gem("IceCrown", V(0.45, 1, 0.45), V(0, 1.75, 0), c.crystal)
end

function kinds.Phoenix(k, c)
	birdBody(k, c)
	local fire, gold = Color3.fromRGB(255, 110, 40), Color3.fromRGB(255, 205, 70)
	k.ball("Beak", V(0.45, 0.45, 0.85), V(0, 0.25, -1.45), gold)
	k.pair(function(s)
		local anim = s < 0 and "WingL" or "WingR"
		for i = 0, 2 do
			k.ball("WingFeather", V(2.2 - i * 0.35, 0.3, 0.75), V(s * (2 - i * 0.15), 0.75 - i * 0.5, 0.25 + i * 0.12),
				i == 1 and gold or fire, Enum.Material.Neon, V(0, s * -14, s * (32 - i * 16)), anim)
		end
	end)
	for i = -1, 1 do
		k.ball("Flame", V(0.42, 1.3, 0.42), V(i * 0.36, 1.75, 0.05), i == 0 and gold or fire, Enum.Material.Neon, V(10, 0, i * -22))
		k.ball("TailFlame", V(0.5, 0.3, 2.6), V(i * 0.55, 0.1, 2.05), i == 0 and gold or fire, Enum.Material.Neon, V(24, i * 18, 0), "Tail")
	end
end

function kinds.Fish(k, c)
	k.ball("Body", V(1.9, 2.3, 2.9), V(0, 0.1, 0), c.main)
	k.ball("Belly", V(1.5, 1.3, 2.3), V(0, -0.5, -0.15), c.light)
	k.eyes(0.42, -1.18, 0.52, 0.62, c.accent)
	k.ball("Lips", V(0.55, 0.35, 0.35), V(0, -0.2, -1.42), BLUSH)
	k.pair(function(s)
		k.ball("Fin", V(1, 0.2, 0.75), V(s * 1.2, -0.25, 0.15), c.accent, nil, V(0, s * -25, s * -22), s < 0 and "WingL" or "WingR")
	end)
	k.ball("TopFin", V(0.25, 1.1, 1.5), V(0, 1.4, 0.3), c.accent, nil, V(-18, 0, 0))
	k.ball("TailUp", V(0.25, 1.5, 0.8), V(0, 0.65, 1.85), c.accent, nil, V(38, 0, 0), "Tail")
	k.ball("TailDown", V(0.25, 1.5, 0.8), V(0, -0.45, 1.85), c.accent, nil, V(-38, 0, 0), "Tail")
	for i = 1, 3 do
		local bubble = k.ball("Bubble", V(0.5, 0.5, 0.5) * (0.6 + i * 0.18), V(0.9 - i * 0.35, 1.2 + i * 0.55, -1.2 + i * 0.1), CRYSTAL, Enum.Material.Glass)
		bubble.Transparency = 0.45
	end
end

function kinds.Turtle(k, c)
	k.ball("Belly", V(2.5, 0.9, 3), V(0, -0.9, 0.3), c.light)
	k.ball("Shell", V(2.9, 2.1, 3.1), V(0, -0.25, 0.35), c.dark)
	k.ball("ShellTop", V(2.1, 1.1, 2.2), V(0, 0.35, 0.35), c.accent)
	for i = -1, 1 do
		k.gem("ShellCrystal", V(0.45, i == 0 and 1.5 or 1, 0.45), V(i * 0.75, 0.95, 0.4), c.crystal, V(-10, 0, i * -26))
	end
	k.ball("Head", V(1.7, 1.6, 1.6), V(0, 0.15, -1.7), c.main)
	k.eyes(0.35, -2.4, 0.4, 0.48, c.accent)
	k.pair(function(s)
		k.ball("Flipper", V(1.3, 0.4, 0.8), V(s * 1.45, -1.2, -0.65), c.main, nil, V(0, s * -28, s * -12), s < 0 and "LegA" or "LegB")
		k.ball("BackFoot", V(0.85, 0.42, 0.7), V(s * 1.15, -1.25, 1.55), c.main)
	end)
	k.ball("Tail", V(0.4, 0.3, 0.8), V(0, -0.9, 2.05), c.main, nil, nil, "Tail")
end

function kinds.Serpent(k, c)
	-- Halka yapan govde + dik boyun
	for i = 0, 7 do
		local a = math.rad(i * 45)
		k.ball("Coil", V(1.15, 1.05, 1.5), V(math.cos(a) * 1.15, -1.05, 0.4 + math.sin(a) * 1.05),
			i % 2 == 0 and c.main or c.accent, nil, V(0, -i * 45, 0))
	end
	k.ball("NeckA", V(1.15, 1.7, 1.15), V(0, -0.2, 0.2), c.main, nil, V(12, 0, 0))
	k.ball("NeckB", V(1.05, 1.6, 1.05), V(0, 0.85, -0.1), c.main, nil, V(18, 0, 0))
	k.ball("Throat", V(0.75, 2.2, 0.5), V(0, 0.3, -0.48), c.light, nil, V(14, 0, 0))
	k.ball("Head", V(1.8, 1.45, 1.9), V(0, 1.95, -0.55), c.main)
	k.ball("Snout", V(1.1, 0.7, 0.8), V(0, 1.65, -1.38), c.light)
	k.eyes(2.1, -1.32, 0.48, 0.52, c.accent)
	k.pair(function(s)
		k.ball("Fin", V(0.22, 1.1, 1), V(s * 1, 2.2, 0.05), c.accent, nil, V(-25, s * 35, s * -20), s < 0 and "WingL" or "WingR")
		k.gem("Horn", V(0.28, 1.1, 0.28), V(s * 0.42, 2.95, -0.25), c.crystal, V(-20, 0, s * -14))
	end)
	k.ball("Pearl", V(0.5, 0.5, 0.5), V(0, 2.62, -0.95), WHITE, Enum.Material.Neon)
	k.ball("TailTip", V(0.45, 1.3, 0.45), V(1.6, -0.45, 1.5), c.accent, nil, V(20, 0, -25), "Tail")
end

function kinds.Jelly(k, c)
	local bell = k.ball("Bell", V(3, 2.2, 3), V(0, 0.95, 0), c.main, Enum.Material.Glass)
	bell.Transparency = 0.2
	k.ball("Core", V(1.7, 1.2, 1.7), V(0, 1.05, 0), c.light, Enum.Material.Neon)
	k.ball("Rim", V(3.1, 0.55, 3.1), V(0, 0.2, 0), c.accent)
	k.eyes(0.95, -1.38, 0.52, 0.56, c.accent)
	for i = 0, 5 do
		local a = math.rad(i * 60)
		k.ball("Tentacle", V(0.36, 1.9 + (i % 2) * 0.5, 0.36), V(math.cos(a) * 0.95, -0.7, math.sin(a) * 0.95),
			i % 2 == 0 and c.main or c.light, i % 2 == 0 and nil or Enum.Material.Neon, nil, i % 2 == 0 and "LegA" or "LegB")
	end
	k.gem("MoonGem", V(0.5, 0.85, 0.5), V(0, 2.3, 0), c.crystal)
end

function kinds.Golem(k, c)
	k.block("Torso", V(2.5, 2, 1.8), V(0, 0.1, 0), c.main, Enum.Material.Slate, V(0, 4, 2))
	k.block("Hips", V(1.6, 0.7, 1.4), V(0, -1, 0), c.dark, Enum.Material.Slate)
	k.gem("Heart", V(0.7, 0.7, 0.7), V(0, 0.15, -0.8), c.crystal, V(0, 0, 45))
	k.block("Head", V(1.7, 1.3, 1.5), V(0, 1.75, -0.1), c.main, Enum.Material.Slate, V(0, -5, -2))
	k.block("Brow", V(1.8, 0.32, 0.4), V(0, 2.12, -0.82), c.dark, Enum.Material.Slate)
	k.pair(function(s)
		k.ball("Eye", V(0.42, 0.42, 0.25), V(s * 0.42, 1.78, -0.86), c.crystal, Enum.Material.Neon)
		k.block("Shoulder", V(1.1, 1, 1.2), V(s * 1.7, 0.75, 0), c.dark, Enum.Material.Slate, V(10, 12, s * 12))
		k.block("Arm", V(0.8, 1.5, 0.9), V(s * 1.85, -0.3, -0.05), c.main, Enum.Material.Slate, V(0, 0, s * 8), s < 0 and "LegA" or "LegB")
		k.block("Fist", V(1.05, 0.85, 1.1), V(s * 2, -1.1, -0.1), c.dark, Enum.Material.Slate, nil, s < 0 and "LegA" or "LegB")
		k.block("Leg", V(0.8, 0.9, 1), V(s * 0.6, -1.25, -0.05), c.main, Enum.Material.Slate)
		k.gem("ShoulderCrystal", V(0.42, 1.2, 0.42), V(s * 1.75, 1.6, 0.1), c.crystal, V(0, 0, s * -22))
		k.gem("HeadCrystal", V(0.35, 0.9, 0.35), V(s * 0.45, 2.7, 0.1), c.crystal, V(0, 0, s * -16))
	end)
	k.block("Moss", V(1.5, 0.25, 1.3), V(0.1, 2.44, 0), c.accent, Enum.Material.Grass)
end

function kinds.Sprite(k, c)
	k.ball("Body", V(1.4, 1.8, 1.3), V(0, -0.4, 0), c.main)
	k.ball("Head", V(2.1, 2, 1.9), V(0, 1, -0.05), c.light)
	k.eyes(1, -0.9, 0.45, 0.58, c.accent)
	k.gem("HairMid", V(0.6, 1.3, 0.6), V(0, 2.3, 0.05), c.crystal)
	k.pair(function(s)
		local anim = s < 0 and "WingL" or "WingR"
		k.gem("Hair", V(0.45, 1, 0.45), V(s * 0.62, 2.05, 0.05), c.crystal, V(0, 0, s * -34))
		local wing = k.ball("WingTop", V(2, 1.3, 0.16), V(s * 1.5, 0.55, 0.75), c.crystal, Enum.Material.Glass, V(0, s * -22, s * 28), anim)
		wing.Transparency = 0.3
		local low = k.ball("WingLow", V(1.4, 0.95, 0.16), V(s * 1.25, -0.5, 0.7), c.accent, Enum.Material.Glass, V(0, s * -22, s * -24), anim)
		low.Transparency = 0.3
		k.ball("Hand", V(0.42, 0.42, 0.42), V(s * 0.85, -0.45, -0.35), c.light)
		k.ball("Foot", V(0.45, 0.55, 0.5), V(s * 0.32, -1.32, -0.05), c.main)
	end)
end

function kinds.Queen(k, c)
	k.ball("Gown", V(3, 1.9, 2.8), V(0, -0.95, 0), c.main)
	k.ball("GownTop", V(2.1, 1.9, 1.9), V(0, -0.35, 0), c.accent)
	k.ball("Bodice", V(1.3, 1.5, 1.1), V(0, 0.45, 0), c.light)
	k.ball("Head", V(1.9, 1.8, 1.7), V(0, 1.75, -0.05), CREAM)
	k.ball("HairBack", V(2.1, 2.2, 1.4), V(0, 1.65, 0.45), c.accent)
	k.eyes(1.72, -0.84, 0.4, 0.5, c.accent)
	for i = -2, 2 do
		k.gem("Crown", V(0.32, 1.25 - math.abs(i) * 0.24, 0.32), V(i * 0.36, 2.95 - math.abs(i) * 0.14, -0.1), c.crystal, V(0, 0, i * -10))
	end
	for i = 0, 7 do
		local a = math.rad(i * 45)
		k.gem("Hem", V(0.3, 0.75, 0.3), V(math.cos(a) * 1.35, -1.25, math.sin(a) * 1.25), c.crystal)
	end
	k.pair(function(s)
		k.ball("Sleeve", V(0.55, 1.3, 0.6), V(s * 0.88, 0.35, -0.15), c.main, nil, V(-20, 0, s * 24))
	end)
	k.block("Staff", V(0.18, 3.6, 0.18), V(1.4, 0.3, -0.6), Color3.fromRGB(255, 215, 110), Enum.Material.Metal)
	k.gem("StaffGem", V(0.62, 0.95, 0.62), V(1.4, 2.4, -0.6), c.crystal)
end

function kinds.Dragon(k, c)
	quadruped(k, c)
	k.ball("Snout", V(1.25, 0.85, 1.1), V(0, 0.5, -1.95), c.light)
	k.pair(function(s)
		local anim = s < 0 and "WingL" or "WingR"
		k.ball("Nostril", V(0.16, 0.14, 0.12), V(s * 0.25, 0.7, -2.46), DARK)
		k.gem("Horn", V(0.36, 1.6, 0.36), V(s * 0.65, 2.45, -0.5), c.crystal, V(-28, 0, s * -18))
		k.block("WingBone", V(2.7, 0.24, 0.24), V(s * 2.05, 1.55, 0.35), c.dark, nil, V(0, s * -10, s * 30), anim)
		for i = 0, 2 do
			local web = k.ball("WingWeb", V(1.15, 1.9 - i * 0.3, 0.16), V(s * (1.2 + i * 0.8), 0.75 + i * 0.35, 0.5 + i * 0.12),
				i == 1 and c.accent or c.crystal, Enum.Material.Glass, V(0, s * -10, s * 24), anim)
			web.Transparency = 0.2
		end
	end)
	for i = 0, 3 do
		k.gem("Spine", V(0.36, 0.85 - i * 0.1, 0.36), V(0, 0.75 - i * 0.18, 0.05 + i * 0.65), c.crystal, V(-18, 0, 0))
	end
	k.ball("Tail", V(0.85, 0.8, 2), V(0, -0.35, 2.4), c.main, nil, V(12, 0, 0), "Tail")
	k.ball("TailMid", V(0.55, 0.55, 1.6), V(0, 0.15, 3.65), c.main, nil, V(28, 0, 0), "Tail")
	k.gem("TailGem", V(0.7, 1.1, 0.7), V(0, 0.9, 4.45), c.crystal, V(35, 0, 0), "Tail")
end

Models.Kinds = kinds

----------------------------------------------------------------
-- Disari acilan ureticiler
----------------------------------------------------------------
local RARITY_SCALE = { Common = 0.85, Rare = 0.95, Epic = 1.05, Legendary = 1.18, Mythic = 1.32 }

-- info: { Creature, Partner?, Mutation, Tier, RarityColor }. groundPosition = ayak hizasi.
function Models.Creature(info, groundPosition)
	local creature = info.Creature
	local tier = info.Tier or 1
	local scale = (RARITY_SCALE[creature.Rarity] or 1) * (1 + (tier - 1) * 0.12)
	local main = creature.Color
	local accent = info.RarityColor
	if info.Partner then
		-- Hibrit: govde rengi ana turden, vurgular digerinden
		accent = info.Partner.Color
	end
	if info.Mutation == "Golden" then
		main = Color3.fromRGB(255, 200, 55)
		accent = Color3.fromRGB(255, 240, 160)
	end
	local c = {
		main = main,
		accent = accent,
		light = shade(main, 0.6),
		dark = shade(main, -0.35),
		crystal = shade(accent, 0.45),
	}
	local model = Instance.new("Model")
	model.Name = creature.Name
	local origin = CFrame.new(groundPosition + Vector3.new(0, 1.6 * scale, 0))

	local root = Instance.new("Part")
	root.Name = "Root"
	root.Size = Vector3.new(1, 1, 1)
	root.Transparency = 1
	root.Anchored = true
	root.CanCollide = false
	root.CanQuery = false
	root.CanTouch = false
	root.CFrame = origin
	root.Parent = model
	model.PrimaryPart = root

	local kit = makeKit(model, origin, scale, info.Mutation == "Rainbow" and c.main or nil)
	local build = kinds[creature.Kind] or kinds.Beast
	build(kit, c)

	if tier >= 2 then
		-- Fusion halkasi: tier kadar buyuyen, donen kristaller
		local count = tier == 2 and 4 or 8
		for i = 1, count do
			local a = math.rad(i * 360 / count)
			kit.gem("Orbit", Vector3.new(0.34, 0.8, 0.34),
				Vector3.new(math.cos(a) * 2.7, 0.5, math.sin(a) * 2.7), c.crystal, nil, "Orbit")
		end
	end
	if info.Mutation == "Golden" then
		for _, p in ipairs(model:GetChildren()) do
			if p ~= root and p.Material == Enum.Material.SmoothPlastic then
				p.Reflectance = 0.18
			end
		end
	end
	model:SetAttribute("Height", 4.2 * scale)
	return model
end

-- Gercek yumurta bicimi. Donen Part oyun mantiginin tasidigi tek parcadir;
-- susler Weld ile bagli oldugu icin onunla birlikte hareket eder.
function Models.Egg(color, rarity, mutation, scale)
	scale = scale or 1
	local shell = color
	if mutation == "Golden" then
		shell = Color3.fromRGB(255, 205, 60)
	elseif mutation == "Rainbow" then
		shell = Color3.fromRGB(255, 120, 220)
	end
	local egg = Instance.new("Part")
	egg.Name = "CrystalEgg"
	egg.Size = Vector3.new(2.5, 2.7, 2.5) * scale
	egg.Color = shell
	egg.Material = Enum.Material.SmoothPlastic
	egg.Reflectance = mutation == "Golden" and 0.25 or 0.06
	egg.Anchored = true
	egg.CanCollide = false
	local mesh = Instance.new("SpecialMesh")
	mesh.MeshType = Enum.MeshType.Sphere
	mesh.Parent = egg

	local function attach(name, size, offset, partColor, material, isBall)
		local p = Instance.new("Part")
		p.Name = name
		p.Size = size * scale
		p.Color = partColor
		p.Material = material
		p.CanCollide = false
		p.CanQuery = false
		p.CanTouch = false
		p.Massless = true
		local cf = CFrame.new(offset.Position * scale) * offset.Rotation
		p.CFrame = egg.CFrame * cf
		if isBall then
			local m = Instance.new("SpecialMesh")
			m.MeshType = Enum.MeshType.Sphere
			m.Parent = p
		end
		local weld = Instance.new("Weld")
		weld.Part0 = egg
		weld.Part1 = p
		weld.C0 = cf
		weld.Parent = p
		p.Parent = egg
		return p
	end

	-- Yukari dogru daralan elipsoidler ust uste binerek puruzsuz yumurta profili verir
	for _, layer in ipairs({ { 2.44, 2.8, 0.1 }, { 2.34, 2.9, 0.22 }, { 2.2, 3, 0.35 }, { 2.02, 3.08, 0.48 } }) do
		local part = attach("Shell", Vector3.new(layer[1], layer[2], layer[1]), CFrame.new(0, layer[3], 0),
			shell, Enum.Material.SmoothPlastic, true)
		part.Reflectance = egg.Reflectance
	end
	-- Benekler
	local spots = { { 20, 0.15 }, { 95, 0.75 }, { 160, -0.2 }, { 235, 0.55 }, { 310, -0.1 }, { 355, 1.1 } }
	for i, spot in ipairs(spots) do
		local a, y = math.rad(spot[1]), spot[2]
		local ringRadius = 1.2 * math.sqrt(math.max(0.05, 1 - (y / 1.95) ^ 2))
		local size = 0.5 + (i % 3) * 0.12
		attach("Spot", Vector3.new(size, size * 1.15, 0.2),
			CFrame.new(math.sin(a) * ringRadius, y, math.cos(a) * ringRadius) * CFrame.Angles(0, a, 0),
			shade(shell, 0.55), Enum.Material.Neon, true)
	end
	-- Taban kristalleri (nadirlikle artar)
	local crystals = ({ Common = 3, Rare = 4, Epic = 5, Legendary = 7, Mythic = 9 })[rarity] or 3
	for i = 1, crystals do
		local a = math.rad(i * 360 / crystals)
		attach("Shard", Vector3.new(0.38, 1.05 + (i % 2) * 0.45, 0.38),
			CFrame.new(math.cos(a) * 1.15, -0.95, math.sin(a) * 1.15)
				* CFrame.Angles(math.sin(a) * 0.45, 0, -math.cos(a) * 0.45) * CFrame.Angles(0, math.rad(45), 0),
			shade(color, 0.3), Enum.Material.Neon, false)
	end

	local light = Instance.new("PointLight")
	light.Color = shell
	light.Brightness = 1.2
	light.Range = 11
	light.Parent = egg

	if rarity == "Legendary" or rarity == "Mythic" or mutation ~= "Normal" then
		local sparkle = Instance.new("ParticleEmitter")
		sparkle.Name = "Sparkle"
		sparkle.Color = ColorSequence.new(shade(shell, 0.4))
		sparkle.Size = NumberSequence.new({
			NumberSequenceKeypoint.new(0, 0.3),
			NumberSequenceKeypoint.new(1, 0),
		})
		sparkle.LightEmission = 0.8
		sparkle.Rate = 8
		sparkle.Speed = NumberRange.new(1, 2.5)
		sparkle.Lifetime = NumberRange.new(0.8, 1.4)
		sparkle.SpreadAngle = Vector2.new(180, 180)
		sparkle.Parent = egg
	end
	return egg
end

-- Bekci: iri kristal zirhli golem. Tamami Anchored; sunucu yalnizca gorunmez
-- "Root" parcasini tasir, istemci "Visual" modelini yumusakca pesinden goturur.
function Models.Guard(zone, groundPosition)
	local guard = Instance.new("Model")
	guard.Name = "Guard"
	local origin = CFrame.new(groundPosition + Vector3.new(0, 4, 0))

	local root = Instance.new("Part")
	root.Name = "Root"
	root.Size = Vector3.new(3, 8, 3)
	root.Transparency = 1
	root.Anchored = true
	root.CanCollide = false
	root.CanQuery = false
	root.CanTouch = false
	root.CFrame = origin
	root.Parent = guard
	guard.PrimaryPart = root

	local visual = Instance.new("Model")
	visual.Name = "Visual"
	visual.Parent = guard
	local pivot = root:Clone()
	pivot.Name = "Pivot"
	pivot.Size = Vector3.new(1, 1, 1)
	pivot.Parent = visual
	visual.PrimaryPart = pivot

	local k = makeKit(visual, origin, 1)
	local stone = zone.AccentColor
	local dark = shade(stone, -0.4)
	local glow = shade(zone.AccentColor, 0.55)
	local red = Color3.fromRGB(255, 60, 60)
	local slate = Enum.Material.Slate
	k.block("Torso", V(4.4, 3.2, 2.8), V(0, 0.9, 0), stone, slate, V(6, 0, 0))
	k.block("Chest", V(3.2, 1.8, 0.6), V(0, 1.2, -1.45), dark, slate, V(6, 0, 0))
	k.gem("Core", V(1.1, 1.1, 0.8), V(0, 1.2, -1.7), glow, V(0, 0, 45))
	k.block("Hips", V(2.9, 1.2, 2.2), V(0, -1.2, 0), dark, slate)
	k.block("Head", V(2.4, 2, 2.2), V(0, 3.5, -0.5), stone, slate)
	k.block("Jaw", V(2, 0.7, 0.7), V(0, 2.8, -1.45), dark, slate)
	k.block("Brow", V(2.6, 0.5, 0.7), V(0, 4, -1.5), dark, slate, V(12, 0, 0))
	k.pair(function(s)
		local legAnim, armAnim = s < 0 and "LegA" or "LegB", s < 0 and "LegB" or "LegA"
		k.ball("Eye", V(0.62, 0.42, 0.3), V(s * 0.6, 3.6, -1.62), red, Enum.Material.Neon, V(0, 0, s * 14))
		k.block("Tusk", V(0.28, 0.9, 0.28), V(s * 0.7, 3.2, -1.75), CREAM, nil, V(0, 0, s * -8))
		k.block("Shoulder", V(2, 1.7, 2.2), V(s * 3, 2, 0), dark, slate, V(0, 8, s * 14))
		k.gem("ShoulderCrystal", V(0.7, 2.2, 0.7), V(s * 3.2, 3.5, 0.1), glow, V(0, 0, s * -24))
		k.gem("ShoulderCrystalB", V(0.5, 1.4, 0.5), V(s * 2.4, 3.2, 0.6), glow, V(18, 0, s * -8))
		k.block("Arm", V(1.4, 2.6, 1.5), V(s * 3.3, 0, -0.1), stone, slate, V(0, 0, s * 6), armAnim)
		k.block("Fist", V(1.9, 1.5, 1.9), V(s * 3.5, -1.7, -0.2), dark, slate, nil, armAnim)
		k.block("Leg", V(1.5, 1.9, 1.6), V(s * 1, -2.4, 0), stone, slate, nil, legAnim)
		k.block("Foot", V(1.8, 0.8, 2.3), V(s * 1, -3.6, -0.3), dark, slate, nil, legAnim)
		k.gem("Horn", V(0.6, 2, 0.6), V(s * 1.1, 5, -0.3), glow, V(0, 0, s * -28))
	end)
	for i = 0, 2 do
		k.gem("BackCrystal", V(0.8, 2.6 - i * 0.5, 0.8), V((i - 1) * 1.1, 2.6 - i * 0.2, 1.7), glow, V(32, 0, (1 - i) * 14))
	end
	return guard
end

return Models
