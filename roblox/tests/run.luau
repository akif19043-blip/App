--!nocheck
-- Kullanim (roblox/ klasorunden): lune run tests/run.luau <senaryo>
local process = require("@lune/process")
local fs = require("@lune/fs")
local serde = require("@lune/serde")
local M = require("./mock")
local V3 = require("@lune/roblox").Vector3
local C = M.config
local passed = 0
local function check(ok, label)
	if not ok then
		error("BASARISIZ: " .. label, 2)
	end
	passed += 1
end
local function eq(a, b, label)
	check(a == b, label .. " (" .. tostring(a) .. " ~= " .. tostring(b) .. ")")
end

local function base(p)
	return M.map.Bases["Base" .. p:GetAttribute("BaseId")]
end
local function steal(p, zone, index)
	local egg = M.nestEgg(zone, index)
	for _ = 1, 60 do
		if egg then
			break
		end
		M.step(1)
		egg = M.nestEgg(zone, index)
	end
	assert(egg, "yumurta yok")
	M.moveTo(p, egg.Position + V3.new(0, 0, 3))
	M.trigger(egg.EggPrompt, p)
	return egg
end
local function place(p, pen)
	local pad = base(p).Pens["Pen" .. pen]
	M.moveTo(p, pad.Position + V3.new(0, 3, 3))
	M.trigger(pad.PlacePrompt, p)
end
local function hatch(p, zone, index, pen)
	local egg = steal(p, zone, index)
	place(p, pen)
	M.step(egg and 62)
end
local function data(p)
	return M.stores.CrystalEggSave_v1["player_" .. p.UserId]
end
local function seed(id, t)
	M.stores.CrystalEggSave_v1 = M.stores.CrystalEggSave_v1 or {}
	M.stores.CrystalEggSave_v1["player_" .. id] = t
end

local S = {}

function S.dongu() -- cal, koy, catlat, sat, birlestir, kaydet, geri yukle
	M.boot()
	local p = M.join(1)
	check(M.sync(p).Coins == 100, "baslangic parasi")
	for pen = 1, 3 do
		hatch(p, "Forest", pen, pen)
	end
	local s = M.sync(p)
	eq(#s.Creatures, 3, "3 yaratik catladi")
	check(s.IncomePerSecond >= 6, "gelir var")
	eq(#M.map.Creatures:GetChildren(), 3, "3 model")
	steal(p, "Forest", 4)
	place(p, 2)
	check(string.find(M.last(p, "Notify"), "pen is full"), "dolu yuva uyarisi")
	local before = M.sync(p)
	M.fire(p, "Action", "Sell", 2)
	s = M.last(p, "SyncData")
	eq(#s.Creatures, 2, "satinca yuva bosalir")
	check(s.Coins > before.Coins, "satis para verir")
	place(p, 2)
	M.step(62)
	s = M.sync(p)
	eq(#s.Creatures, 3, "bosalan yuva yeniden kullanildi")
	M.fire(p, "Action", "RedeemCode", " welcome ")
	for code in C.Codes do
		M.fire(p, "Action", "RedeemCode", code)
	end
	s = M.sync(p)
	local a, b
	for _, e in s.Creatures do
		if e.Pen == 1 then a = e elseif e.Pen == 3 then b = e end
	end
	local expected = C.FuseEntries(a, b)
	M.fire(p, "Action", "Fuse", 1, 3)
	s = M.last(p, "SyncData")
	eq(#s.Creatures, 2, "fusion iki yaratigi bire indirir")
	eq(s.Fusions, 1, "fusion sayaci")
	local hybrid
	for _, e in s.Creatures do
		if e.Pen == 1 then hybrid = e end
	end
	eq(hybrid.Power, expected.Power, "hibrit geliri")
	eq(#M.map.Creatures:GetChildren(), 2, "eski modeller silindi")
	-- kotu istekler
	for _, args in { { "Fuse", 1, 1 }, { "Fuse", 1, 6 }, { "Fuse", 0 / 0, 2 }, { "Fuse", "x", 2 }, { "Sell", 99 }, { "Sell" }, { 5 } } do
		M.fire(p, "Action", table.unpack(args))
	end
	eq(#M.last(p, "SyncData").Creatures, 2, "gecersiz istek bir sey bozmaz")
	M.fire(p, "Action", "Fuse", 1, 2)
	s = M.last(p, "SyncData")
	eq(s.Creatures[1].Tier, 3, "mega hibrit")
	local mega = s.Creatures[1].Power
	M.leave(p)
	eq(#M.map.Creatures:GetChildren(), 0, "cikinca us temizlenir")
	local q = M.join(1)
	s = M.sync(q)
	eq(s.Creatures[1].Power, mega, "hibrit kayittan aynen geldi")
	eq(s.Creatures[1].Tier, 3, "tier kayittan geldi")
	check(#s.Discovered >= 1, "index korundu")
end

function S.kodlar() -- kodlar bolge atlatmaz
	M.boot()
	local p = M.join(1)
	for code in C.Codes do
		M.fire(p, "Action", "RedeemCode", code)
	end
	local s = M.sync(p)
	check(s.Speed > 0 and s.Speed < 500, "tum kodlar Moon Lake'i acmaz: " .. s.Speed)
	M.moveTo(p, V3.new(0, 4, -60))
	M.step(0.5)
	check(p.Character.HumanoidRootPart.Position.Z > -2, "hiz kapisi disari atar")
	check(string.find(M.last(p, "Notify"), "You need"), "hiz uyarisi")
end

function S.sans() -- Luck Potion gercekten calisir
	C.DeveloperProducts.InstantHatch.Id = 11
	C.DeveloperProducts.LuckPotion.Id = 12
	M.boot()
	local p = M.join(1)
	local n = 0
	local function sample(count)
		local normal, turned = 0, 0
		while normal < count do
			for pen = 1, 3 do
				local egg = steal(p, "Forest", pen)
				local wasNormal = egg:GetAttribute("Mutation") == "Normal"
				place(p, pen)
				n += 1
				eq(M.receipt(p, 11, "h" .. n), "PurchaseGranted", "instant hatch")
				local s = M.last(p, "SyncData")
				if wasNormal then
					normal += 1
					if s.Creatures[1].Mutation ~= "Normal" then turned += 1 end
				end
				M.fire(p, "Action", "Sell", pen)
			end
			M.step(18, 0.1)
		end
		return turned / normal
	end
	eq(sample(60), 0, "iksirsiz normal yumurta normal kalir")
	eq(M.receipt(p, 12, "luck"), "PurchaseGranted", "iksir alindi")
	for i = 1, 60 do
		M.receipt(p, 12, "luck" .. i)
	end
	local rate = sample(400)
	print(string.format("  iksirle donusum: %%%.1f (hedef %%30)", rate * 100))
	check(rate > 0.22 and rate < 0.38, "iksir orani")
end

function S.satin_alma() -- Robux alimi asla kaybolmaz / iki kez verilmez
	C.DeveloperProducts.CoinsPack.Id = 13
	M.boot()
	M.failGet = true
	local p = M.join(1)
	M.step(8)
	eq(M.receipt(p, 13, "A"), "NotProcessedYet", "veri yuklenmediyse verildi denmez")
	M.leave(p)
	check(data(p) == nil, "yuklenemeyen veri ustune yazilmaz")
	M.failGet = false
	p = M.join(1)
	M.failSet = true
	eq(M.receipt(p, 13, "A"), "NotProcessedYet", "kayit yazilamadiysa verildi denmez")
	local coins = M.sync(p).Coins
	check(coins >= C.CoinsPackAmount, "urun oturumda verildi")
	M.failSet = false
	eq(M.receipt(p, 13, "A"), "PurchaseGranted", "tekrar denemede kaydolur")
	eq(M.sync(p).Coins, coins, "ikinci kez para verilmez")
	M.leave(p)
	p = M.join(1)
	eq(M.receipt(p, 13, "A"), "PurchaseGranted", "sonraki oturumda taninir")
	eq(M.sync(p).Coins, coins, "sonraki oturumda da tekrar verilmez")
	for i = 1, 230 do
		M.receipt(p, 13, "R" .. i)
	end
	M.leave(p)
	local list = data(p).ProcessedReceipts
	eq(#list, 200, "makbuz siniri")
	eq(list[200], "R230", "en yeni makbuzlar tutulur")
end

function S.bekci() -- bekciler dengeli
	M.boot()
	local ids = 0
	local function chase(zone, speed, nest, dir, seconds)
		ids += 1
		seed(ids, { Coins = 0, Speed = speed })
		local p = M.join(ids)
		M.step(6, 0.1) -- bekci evine donsun
		local egg = steal(p, zone, nest)
		eq(p:GetAttribute("Carrying"), true, "yumurta alindi")
		local v = p.Character.Humanoid.WalkSpeed
		local pos = p.Character.HumanoidRootPart.Position
		local t = 0
		while t < seconds and p:GetAttribute("Carrying") do
			pos += dir * v / 30
			M.moveTo(p, pos)
			M.step(1 / 30)
			t += 1 / 30
		end
		local caught = not p:GetAttribute("Carrying")
		if caught then
			check(egg.Parent ~= nil and egg.Position.Y < 5, "yumurta yuvaya dondu")
		end
		M.leave(p)
		return caught
	end
	local south = V3.new(0, 0, 1)
	for _, zone in C.Zones do
		local s = zone.RequiredSpeed
		eq(chase(zone.Name, s, 4, V3.zero, 8), true, zone.Name .. ": duran yakalanir")
		eq(chase(zone.Name, s, 4, south, 8), false, zone.Name .. ": on yuvadan kacilabilir")
		eq(chase(zone.Name, s, 2, south, 8), true, zone.Name .. ": arka yuvadan duz kosan yakalanir")
	end
	eq(chase("Lake", 40000, 2, south, 8), false, "antrenman arka yuvayi da actirir")
end

function S.pvp() -- calma, kilit, sopa, tuzak, cikis, bosluk
	M.boot()
	local a, b = M.join(1), M.join(2)
	local egg = steal(a, "Forest", 1)
	place(a, 1)
	M.trigger(egg.EggPrompt, a)
	eq(a:GetAttribute("Carrying"), false, "kendi yumurtasini yanlislikla almaz")
	M.fire(a, "Action", "LockBase")
	M.moveTo(b, egg.Position)
	M.trigger(egg.EggPrompt, b)
	check(not b:GetAttribute("Carrying"), "kilitli us calinmaz")
	M.leave(a)
	a = M.join(1)
	egg = steal(a, "Forest", 2)
	place(a, 1)
	M.moveTo(b, egg.Position)
	M.trigger(egg.EggPrompt, b)
	eq(b:GetAttribute("Carrying"), true, "acik us calinir")
	M.moveTo(a, b.Character.HumanoidRootPart.Position + V3.new(0, 0, 4)) -- -Z'ye bakar
	M.signal(a.Backpack.Bat, "Activated"):Fire()
	eq(b:GetAttribute("Carrying"), false, "sopa dusurur")
	check(typeof(M.last(b, "Knockback")) == "Vector3", "itme istemciye gider")
	-- tasirken bosluga dusme yuvayi kilitlememeli
	egg = steal(b, "Forest", 3)
	b.Character.HumanoidRootPart.CFrame = require("@lune/roblox").CFrame.new(0, -400, 0)
	egg:Destroy()
	b.Character.HumanoidRootPart:Destroy()
	M.signal(b.Character.Humanoid, "Died"):Fire()
	M.step(25, 0.1)
	check(M.nestEgg("Forest", 3) ~= nil, "bosluga dusen yumurtanin yuvasi yenilenir")
	-- tuzak
	M.spawnCharacter(b)
	M.step(1)
	steal(b, "Forest", 4)
	M.moveTo(a, V3.new(50, 4, 50))
	for _, tool in a.Backpack:GetChildren() do
		if tool:GetAttribute("IsTrapTool") then
			M.signal(tool, "Activated"):Fire()
		end
	end
	M.signal(M.map.Traps:GetChildren()[1], "Touched"):Fire(b.Character.Head)
	eq(b:GetAttribute("Carrying"), false, "tuzak dusurur")
	eq(b.Character.Humanoid.WalkSpeed, 0, "tuzak dondurur")
	M.step(4)
	check(b.Character.Humanoid.WalkSpeed >= 16, "donma biter")
	steal(b, "Forest", 1)
	M.leave(b)
	check(M.nestEgg("Forest", 1) ~= nil, "cikan oyuncunun yumurtasi yuvaya doner")
	M.step(125, 0.1)
	check(M.map.Eggs:FindFirstChild("CrystalEgg") ~= nil, "meteor/yenileme dongusu calisir")
	for _, f in M.closers do
		M.task.spawn(f)
	end
	M.step(1)
	check(data(a) ~= nil, "sunucu kapanirken kaydeder")
end

function S.tam_oyun() -- 6 oyuncu, tum turler, 12 dakika
	local all = {}
	for _, zone in C.Zones do
		for _, c in zone.Creatures do
			table.insert(all, c.Name)
		end
	end
	local muts = { "Normal", "Golden", "Rainbow" }
	for id = 1, 6 do
		local list = {}
		for pen = 1, 6 do
			local name = all[((id - 1) * 6 + pen - 1) % 24 + 1]
			table.insert(list, id > 4 and { Name = name, Partner = all[pen], Tier = id - 3, Power = 50, Mutation = muts[pen % 3 + 1], Pen = pen }
				or { Name = name, Mutation = "Normal", Pen = pen })
		end
		seed(id, { Coins = 1e9, Speed = 1e6, Pens = 6, Creatures = list, LastSeen = M.epoch + 1000 - 7200, Rebirths = id })
	end
	M.boot()
	local players = {}
	for id = 1, 6 do
		players[id] = M.join(id)
	end
	eq(#M.map.Creatures:GetChildren(), 36, "36 yaratik modeli")
	check(string.find(M.last(players[1], "Notify"), "Welcome back"), "cevrimdisi kazanc")
	for _, p in players do
		M.fire(p, "Buy", "Treadmill")
		M.fire(p, "ClaimDaily")
		M.fire(p, "Action", "Rebirth")
		eq(M.last(p, "SyncData").Rebirths, p.UserId + 1, "rebirth")
	end
	M.step(720, 0.2)
	local n = 0
	for _, d in M.map:GetDescendants() do
		if d:IsA("BasePart") then n += 1 end
	end
	print("  haritadaki parca sayisi: " .. n)
	check(n < 6000, "parca butcesi")
end

function S.harita() -- us cikisi ve yollar acik
	M.boot()
	local function blocked(minC, maxC)
		for _, d in M.map:GetDescendants() do
			if d:IsA("BasePart") and d.CanCollide then
				local cf, sz = d.CFrame, d.Size
				local r = cf.RightVector * (sz.X / 2)
				local u = cf.UpVector * (sz.Y / 2)
				local l = cf.LookVector * (sz.Z / 2)
				local h = V3.new(math.abs(r.X) + math.abs(u.X) + math.abs(l.X), math.abs(r.Y) + math.abs(u.Y) + math.abs(l.Y), math.abs(r.Z) + math.abs(u.Z) + math.abs(l.Z))
				local lo, hi = cf.Position - h, cf.Position + h
				if lo.X < maxC.X and hi.X > minC.X and lo.Y < maxC.Y and hi.Y > minC.Y and lo.Z < maxC.Z and hi.Z > minC.Z then
					return d.Name
				end
			end
		end
		return nil
	end
	for i = 1, 6 do
		local f = M.map.Bases["Base" .. i].Floor.Position
		eq(blocked(V3.new(f.X - 3, 2.5, 160), V3.new(f.X + 3, 9, f.Z - 14)), nil, "us " .. i .. " cikisi acik")
	end
	eq(blocked(V3.new(-5, 2, -110), V3.new(5, 9, 155)), nil, "meydandan Moon Lake'e yol acik")
	for _, zone in C.Zones do
		local m = M.map.Zones["Zone_" .. zone.Name]
		local x, z = m:GetAttribute("CenterX"), m:GetAttribute("CenterZ") + 58
		eq(blocked(V3.new(x - 10, 2.5, z - 8), V3.new(x + 10, 9, z + 12)), nil, zone.Name .. " girisi acik")
	end
end

---------------------------------------------------------------- arayuz
local function layout(gui, w, h)
	local out = {}
	local function walk(inst, x, y, pw, ph, scale, visible, clip)
		local kids = inst:GetChildren()
		table.sort(kids, function(a, b)
			local la = a:IsA("GuiObject") and a.LayoutOrder or 0
			local lb = b:IsA("GuiObject") and b.LayoutOrder or 0
			return la < lb
		end)
		local list, grid = inst:FindFirstChildOfClass("UIListLayout"), inst:FindFirstChildOfClass("UIGridLayout")
		local cursor, n = 0, 0
		for _, kid in kids do
			if kid:IsA("GuiObject") then
				local us = kid:FindFirstChildOfClass("UIScale")
				local own = scale * (us and us.Scale or 1)
				local size = grid and grid.CellSize or kid.Size
				local sw = (size.X.Scale * pw) + size.X.Offset * own
				local sh = (size.Y.Scale * ph) + size.Y.Offset * own
				local px = x + kid.Position.X.Scale * pw + kid.Position.X.Offset * scale - kid.AnchorPoint.X * sw
				local py = y + kid.Position.Y.Scale * ph + kid.Position.Y.Offset * scale - kid.AnchorPoint.Y * sh
				local vis = visible and kid.Visible
				if list and vis then
					px, py = x, y + cursor
					cursor += sh + list.Padding.Offset * scale
				elseif grid then
					local cw, ch = grid.CellSize.X.Offset + grid.CellPadding.X.Offset, grid.CellSize.Y.Offset + grid.CellPadding.Y.Offset
					px, py = x + (n % 2) * cw * scale, y + (n // 2) * ch * scale
					n += 1
				end
				if vis then
					local isText = kid:IsA("TextLabel") or kid:IsA("TextButton") or kid:IsA("TextBox")
					local bg, tc = kid.BackgroundColor3, isText and kid.TextColor3
					table.insert(out, { name = kid.Name, x = px, y = py, w = sw, h = sh, bg = { bg.R, bg.G, bg.B }, bt = kid.BackgroundTransparency,
						text = isText and (kid.Text ~= "" and kid.Text or kid:IsA("TextBox") and kid.PlaceholderText) or nil,
						tc = tc and { tc.R, tc.G, tc.B }, ts = isText and kid.TextSize * own, left = isText and kid.TextXAlignment.Name == "Left",
						z = kid.ZIndex, clip = clip, button = kid:IsA("TextButton") })
				end
				local nextClip = kid:IsA("ScrollingFrame") and { px, py, sw, sh } or clip
				walk(kid, px, py, sw, sh, own, vis, nextClip)
			end
		end
	end
	walk(gui, 0, 0, w, h, 1, true, nil)
	return out
end

local SCREENS = { { "telefon", 844, 354 }, { "kucuk-telefon", 667, 339 }, { "tablet", 1024, 732 }, { "pc", 1920, 1022 }, { "dikey", 390, 786 } }

function S.arayuz()
	M.boot()
	seed(1, { Coins = 54000, Speed = 6200, Pens = 5, Rebirths = 2, Fusions = 4, Discovered = { "Moss Chick", "Dew Fox" }, Creatures = {
		{ Name = "Moss Chick", Mutation = "Golden", Pen = 1 }, { Name = "Dew Fox", Mutation = "Normal", Pen = 2 },
		{ Name = "Moon Jelly", Partner = "Pebble Pup", Tier = 2, Power = 442.5, Mutation = "Normal", Pen = 3 },
		{ Name = "Crystal Owl", Mutation = "Rainbow", Pen = 4 }, { Name = "Bubble Fish", Mutation = "Normal", Pen = 5 } } })
	local Players = M.game:GetService("Players")
	local p = M.join(1)
	M.localPlayer = p
	M.raw[Players].fields.LocalPlayer = p
	local cam = M.new("Camera")
	cam.CFrame = require("@lune/roblox").CFrame.new(0, 30, 150)
	M.workspace.CurrentCamera = cam
	M.run("StarterPlayerScripts/Client.client.lua")
	M.step(0.1)
	local gui = p.PlayerGui:FindFirstChild("CrystalEggGui")
	check(gui ~= nil, "arayuz kuruldu")
	M.step(3)
	local function press(name, where)
		for _, d in (where or gui):GetDescendants() do
			if d.Name == name and d:IsA("TextButton") then
				M.signal(d, "Activated"):Fire()
				return
			end
		end
		error("dugme yok " .. name)
	end
	local shots = {}
	for _, screen in SCREENS do
		local name, w, h = table.unpack(screen)
		M.raw[gui].fields = { AbsoluteSize = require("@lune/roblox").Vector2.new(w, h) }
		M.signal(gui, "prop_AbsoluteSize"):Fire()
		for _, panel in { "", "ShopPanel", "PetsPanel", "IndexPanel", "RebirthPanel", "CodesPanel" } do
			if panel ~= "" then
				press(panel .. "Button")
			end
			local rects = layout(gui, w, h)
			table.insert(shots, { screen = name, w = w, h = h, panel = panel, rects = rects })
			for _, r in rects do
				if not r.clip then
					check(r.x >= -1 and r.y >= -1 and r.x + r.w <= w + 1 and r.y + r.h <= h + 1,
						name .. "/" .. panel .. "/" .. r.name .. " ekrana sigar")
				end
				if panel == "" and r.button then
					check(r.y + r.h < h - 75 or r.x + r.w < w / 2 - 180, name .. ": " .. r.name .. " envanterle cakismaz")
					check(r.h >= 34, name .. ": " .. r.name .. " parmakla basilir")
				end
			end
			if panel ~= "" then
				press("CloseButton", gui[panel])
			end
		end
	end
	-- fusion akisi arayuzden
	press("PetsPanelButton")
	local rows = gui.PetsPanel.PetsScroll:GetChildren()
	local picked = 0
	for _, row in rows do
		if row.Name == "PetRow" and picked < 2 then
			press("PickButton", row)
			picked += 1
		end
	end
	check(string.find(gui.PetsPanel.FusionPreview.Text, "="), "fusion onizlemesi")
	table.insert(shots, { screen = "telefon", w = 390, h = 786, panel = "PetsPick", rects = layout(gui, 390, 786) })
	press("FuseButton")
	M.step(2.5)
	eq(M.last(p, "SyncData").Fusions, 5, "arayuzden fusion")
	local count = 0
	for _, row in gui.PetsPanel.PetsScroll:GetChildren() do
		if row.Name == "PetRow" then count += 1 end
	end
	eq(count, 4, "liste yenilendi")
	-- satis iki dokunus ister
	for _ = 1, 2 do
		press("SellButton", gui.PetsPanel.PetsScroll)
	end
	M.step(0.6)
	eq(#M.last(p, "SyncData").Creatures, 3, "arayuzden satis")
	-- yerlestirme istemi yalniz kendi ussunde ve tasirken
	local pad = base(p).Pens.Pen5
	eq(pad.PlacePrompt.Enabled, false, "tasimazken istem kapali")
	steal(p, "Forest", 1)
	M.step(0.5)
	eq(pad.PlacePrompt.Enabled, true, "tasirken istem acik")
	eq(M.map.Bases.Base2.Pens.Pen1.PlacePrompt.Enabled, false, "baskasinin ussunde kapali")
	if process.args[2] then
		fs.writeFile(process.args[2], serde.encode("json", shots))
	end
end

function S.dokum() -- 3B onizleme icin dunya dokumu
	M.boot()
	local out = {}
	local function dump(inst)
		for _, d in inst:GetDescendants() do
			if d:IsA("BasePart") and d.Transparency < 1 then
				local c, col = { d.CFrame:GetComponents() }, d.Color
				local mesh = d:FindFirstChildOfClass("SpecialMesh")
				table.insert(out, { s = { d.Size.X, d.Size.Y, d.Size.Z }, c = c, col = { col.R, col.G, col.B }, m = d.Material.Name, t = d.Transparency,
					k = mesh and "ball" or d.Shape.Name })
			end
		end
	end
	local i = 0
	for id = 1, 4 do
		local pens = {}
		for pen = 1, 6 do
			i += 1
			local z = C.Zones[(i - 1) // 4 + 1]
			table.insert(pens, { Name = z.Creatures[(i - 1) % 4 + 1].Name, Mutation = "Normal", Pen = pen })
		end
		seed(id, { Pens = 6, Creatures = pens })
		M.join(id)
	end
	seed(5, { Pens = 6, Creatures = {
		{ Name = "Moon Jelly", Partner = "Dew Fox", Tier = 2, Power = 9, Mutation = "Normal", Pen = 1 }, { Name = "Dew Fox", Mutation = "Golden", Pen = 2 },
		{ Name = "Crystal Owl", Partner = "Magma Golem", Tier = 3, Power = 9, Mutation = "Normal", Pen = 3 }, { Name = "Prism Dragon", Partner = "Aurora Deer", Tier = 3, Power = 9, Mutation = "Golden", Pen = 4 },
		{ Name = "Snow Bunny", Partner = "Vine Monkey", Tier = 2, Power = 9, Mutation = "Rainbow", Pen = 5 }, { Name = "Ice Penguin", Mutation = "Golden", Pen = 6 } } })
	M.join(5)
	dump(M.map)
	fs.writeFile(process.args[2], serde.encode("json", out))
	check(#out > 500, "dokum")
end

local name = process.args[1]
local start = os.clock()
local ok, err = pcall(S[name])
for _, e in M.errors do
	print("SCRIPT HATASI: " .. e)
end
if not ok then
	print(tostring(err))
end
print(string.format("%s %s: %d kontrol, %.1f sn", (ok and #M.errors == 0) and "GECTI" or "KALDI", name, passed, os.clock() - start))
process.exit((ok and #M.errors == 0) and 0 or 1)
