-- esit.mjs çalıştırır: Roblox'taki require(script.Parent.X) yerine aynı klasörden yükler
script = { Parent = setmetatable({}, { __index = function(_, ad) return ad end }) }
require = yukle
local Veri, Savas = yukle("Veri"), yukle("Savas")
local ids = {}
for _, h in Veri.KADRO do table.insert(ids, h.id) end
for no = 1, 270 do
	local takim = {}
	for i = 0, no % 4 do table.insert(takim, { id = ids[(no * 3 + i * 7) % #ids + 1], lv = 1 + no % 11, yil = 1 + no % 4 }) end
	local p: any = { takim = takim, tohum = no * 7919, oto = no % 3 == 0 }
	if no > 240 then
		local Q = Savas.kule(no)
		p.dalga, p.g, p.art, p.iyi = Q.dalga, Q.g, Q.art, Q.iyi
	else
		p.bolum = (no - 1) % #Veri.BOLUM + 1
	end
	local S = Savas.kur(p)
	local n = 0
	while S.faz ~= "bitti" and n < 24000 do
		n += 1
		Savas.adim(S, 1 / 60)
		if no % 3 ~= 0 and n % 40 == 0 then
			for _, u in Savas.canli(S, 0) do if Savas.hazir(S, u) then Savas.guc(S, u.id) break end end
		end
	end
	local t, h = 0, 7
	for _, o in S.olay do
		if o.tip == "vurus" then t += o.d end
		for _, s in { o.tip, o.kim or "", o.kime or "", tostring(o.d or ""), o.k or "" } do for i = 1, #s do h = (h * 31 + string.byte(s, i)) % 1000000007 end end
	end
	print(no, n, #S.olay, t, #S.fuzyon, tostring(S.kazandi), h)
end
for lv = 1, 30 do print("lv", lv, Veri.lvBedel(lv), Veri.odul(lv, lv % 2 == 0, lv % 4).altin, Veri.kuleOdul(lv)) end
