--!nonstrict
-- Fusion Squad savaş kuralları. savas.js'in Roblox karşılığı: sunucuda çalışır, ekranı bilmez.
-- Savas.kur(...) maçı kurar, Savas.adim(S, dt) ilerletir, Savas.guc(S, id) gücü sıraya koyar. Olanlar S.olay listesine yazılır.
-- İki sürümün aynı sonucu verdiği test/esit.mjs ile denetlenir.
local Veri = require(script.Parent.Veri)

local Savas = {}

local A = Veri.AYAR
local VUR = { yakin = { isabet = 0.42, sure = 0.86 }, uzak = { isabet = 0.56, sure = 0.8 } }
local BAG = 6
local ENERJI = { vur = 21, yara = 6, basla = 45 }
Savas.VUR, Savas.BAG = VUR, BAG

local min, max, floor = math.min, math.max, math.floor
local band, bxor, bor, rshift = bit32.band, bit32.bxor, bit32.bor, bit32.rshift

local function round(x: number): number
	return floor(x + 0.5)
end

-- 32 bit çarpma (sayılar 2^53'ü aşmasın diye iki parça)
local function carp(a: number, b: number): number
	local al, ah, bl, bh = band(a, 0xFFFF), rshift(a, 16), band(b, 0xFFFF), rshift(b, 16)
	return (al * bl + ((ah * bl + al * bh) % 65536) * 65536) % 4294967296
end

local function rast(tohum: number)
	local t = tohum % 4294967296
	return function(): number
		t = (t + 0x6D2B79F5) % 4294967296
		local r = carp(bxor(t, rshift(t, 15)), bor(1, t))
		r = bxor((r + carp(bxor(r, rshift(r, 7)), bor(61, r))) % 4294967296, r)
		return bxor(r, rshift(r, 14)) / 4294967296
	end
end

function Savas.gucu(h, lv: number?, yil: number?)
	local k = (1 + A.lvKat * ((lv or 1) - 1)) * (1 + A.yilKat * ((yil or 1) - 1))
	return { hp = round(h.hp * k), atk = h.atk * k, def = h.def }
end

local function ev(S, tip: string, o)
	o.tip = tip
	table.insert(S.olay, o)
end

local function canli(S, taraf: number)
	local L = {}
	for _, u in S.b do
		if u.taraf == taraf and u.hp > 0 then
			table.insert(L, u)
		end
	end
	return L
end
Savas.canli = canli

local function bul(S, id)
	for _, u in S.b do
		if u.id == id then
			return u
		end
	end
	return nil
end
Savas.bul = bul

local function birimKur(o)
	o.hal, o.ht, o.don, o.sers, o.kalkan, o.hizT, o.zayif, o.kor = "dur", 0, 0, 0, 0, 0, 0, 0
	return o
end

-- Bitmeyen modun dalgaları: her 5 dalga bir dünyadan, beşincisi boss
function Savas.kule(tohum: number)
	local r, Q, D = rast(tohum + 77), Veri.AYAR.kule, {}
	for n = 0, Q.dalga - 1 do
		local w = Veri.DUNYA[n // 5 % #Veri.DUNYA + 1]
		local L = {}
		if n % 5 == 4 then
			table.insert(L, w.boss)
		else
			for _ = 1, min(4, 2 + (if n % 5 > 1 then 1 else 0) + (if n > 9 then 1 else 0)) do
				table.insert(L, w.dus[r() * #w.dus // 1 + 1])
			end
		end
		table.insert(D, L)
	end
	return { dalga = D, g = Q.g, art = Q.art, iyi = Q.iyi }
end

function Savas.kur(p)
	local B = if p.bolum then Veri.BOLUM[p.bolum] else { dalga = p.dalga, g = p.g }
	local S = { t = 0, r = rast(p.tohum or 1), b = {}, olay = {}, dalgalar = B.dalga, g = B.g, art = p.art or 1, iyi = p.iyi or 0.1, dalga = 0, faz = "gecis", ft = 1.1, sira = {}, oto = p.oto or false, dusen = 0, fuzyon = {}, no = 0 }
	for i, k in p.takim do
		local h = Veri.bul(k.id)
		local s = Savas.gucu(h, k.lv, k.yil)
		table.insert(S.b, birimKur({ id = k.id, taraf = 0, yer = i, h = h, ad = h.kisa, el = h.el, on = h.on == true, uzak = h.uzak == true, hp = s.hp, atk = s.atk, def = s.def, enk = s.hp, en = ENERJI.basla, hiz = h.hiz, say = 0.4 + (i - 1) * 0.3 }))
	end
	return S
end

local function dalgaKur(S)
	S.dalga += 1
	if S.dalga > 1 then
		S.g *= S.art
	end
	local T = {}
	for _, u in S.b do
		if u.taraf == 0 then
			table.insert(T, u)
		end
	end
	S.b = T
	for i, tur in S.dalgalar[S.dalga] do
		local d = Veri.DUSMAN[tur]
		local hp = round(d.hp * S.g)
		table.insert(S.b, birimKur({ id = "d" .. S.no, tur = tur, taraf = 1, yer = i, h = d, ad = d.ad, on = not d.uzak, uzak = d.uzak == true, boss = d.boss == true, hp = hp, enk = hp, atk = d.atk * S.g, def = d.def, hiz = d.hiz, say = 0.9 + (i - 1) * 0.35 + S.r() * 0.4, sarj = if d.guc then d.guc.bekle * 0.7 else 0 }))
		S.no += 1
	end
	S.odak = nil
	ev(S, "dalga", { n = S.dalga, son = S.dalga == #S.dalgalar })
end

local function oldu(S, b)
	b.hal, b.ht, b.yan, b.don, b.sers = "ol", 0, nil, 0, 0
	if b.taraf == 0 then
		S.dusen += 1
		local i = table.find(S.sira, b.id)
		if i then
			table.remove(S.sira, i)
		end
	end
	if S.odak == b.id then
		S.odak = nil
	end
	if S.tahrik and S.tahrik.id == b.id then
		S.tahrik = nil
	end
	ev(S, "ol", { kim = b.id, taraf = b.taraf })
end

local function yarala(S, a, b, kat: number, o)
	o = o or {}
	if b.hp <= 0 then
		return 0
	end
	if not o.dot and not o.guc and a.kor > 0 and S.r() < 0.5 then
		ev(S, "iska", { kime = b.id })
		return 0
	end
	local k = false
	if not o.dot then
		if o.krit ~= nil then
			k = o.krit
		else
			k = S.r() < 0.12
		end
	end
	local d = a.atk * kat * 100 / (100 + b.def) * (if o.dot then 1 else 0.93 + S.r() * 0.14) * (if k then 1.6 else 1) * (if b.zayif > 0 then 1.3 else 1)
	d = max(1, round(d))
	local e = d
	if b.kalkan > 0 then
		local s = min(b.kalkan, e)
		b.kalkan -= s
		e -= s
		if b.kalkan <= 0 then
			ev(S, "kalkanKir", { kim = b.id })
		end
	end
	b.hp = max(0, b.hp - e)
	if b.taraf == 0 and not o.dot then
		b.en = min(100, b.en + ENERJI.yara)
	end
	ev(S, "vurus", { kim = a.id, kime = b.id, d = d, krit = k, dot = o.dot == true, guc = o.guc == true })
	if b.hp <= 0 then
		oldu(S, b)
	end
	return d
end

local function iyiles(S, b, oran: number)
	local d = round(min(b.enk - b.hp, b.enk * oran))
	b.hp += d
	if d > 0 then
		ev(S, "iyi", { kime = b.id, d = d })
	end
end

local function onSira(L)
	local P = {}
	for _, x in L do
		if x.on then
			table.insert(P, x)
		end
	end
	return P
end

local function hedefSec(S, u)
	local L = canli(S, 1 - u.taraf)
	if #L == 0 then
		return nil
	end
	if u.taraf == 1 and S.tahrik then
		local t = bul(S, S.tahrik.id)
		if t and t.hp > 0 then
			return t
		end
	end
	local on = onSira(L)
	if u.taraf == 0 then
		for _, x in L do
			if S.odak and x.id == S.odak then
				return x
			end
		end
		return (if #on > 0 then on else L)[1]
	end
	local P = if #on > 0 and S.r() < (if u.uzak then 0.35 else 0.8) then on else L
	return P[floor(S.r() * #P) + 1]
end

local function secili(S, u, h: string)
	local L = canli(S, 1 - u.taraf)
	if h == "hepsi" then
		return L
	end
	if h == "zayif" or h == "guclu" then
		local s = L[1]
		for _, x in L do
			if (h == "zayif" and x.hp < s.hp) or (h == "guclu" and x.hp > s.hp) then
				s = x
			end
		end
		return if s then { s } else {}
	end
	local x = hedefSec(S, u)
	return if x then { x } else {}
end

-- Güç: enerji dolunca sıraya girer. Arka arkaya iki güç birleşime döner.
function Savas.guc(S, id: string): boolean
	local u = bul(S, id)
	if not u or u.taraf ~= 0 or u.hp <= 0 or u.en < 100 or S.faz ~= "savas" or #canli(S, 1) == 0 then
		return false
	end
	u.en = 0
	table.insert(S.sira, id)
	ev(S, "sira", { kim = id })
	return true
end

function Savas.hazir(S, u): boolean
	return u.hp > 0 and u.en >= 100 and not table.find(S.sira, u.id)
end

function Savas.aday(S, u)
	local e = if S.film and not S.film.f then { el = S.film.u.el, kim = S.film.u.id } else S.bag
	return if e and e.kim ~= u.id and e.el ~= u.el then Veri.cift(e.el, u.el) else nil
end

local function filmBasla(S, id: string)
	local u = bul(S, id)
	if not u or u.hp <= 0 then
		return
	end
	local b = S.bag
	local f = if b and b.kim ~= id and b.el ~= u.el then Veri.cift(b.el, u.el) else nil
	local g = f or u.h.guc
	local o = if f then bul(S, b.kim) else nil
	u.don, u.sers, u.hal, u.ht = 0, 0, "guc", 0
	if o and o.hp > 0 then
		o.hal, o.ht = "guc", 0
	end
	local hedef = {}
	for _, x in secili(S, u, g.hedef) do
		table.insert(hedef, x.id)
	end
	S.film = { u = u, f = f, g = g, o = o, t = 0, i = 0, hedef = hedef }
	S.bag = nil
	if f then
		local k = Veri.ciftId(b.el, u.el)
		table.insert(S.fuzyon, k)
		ev(S, "fuzyon", { kim = id, es = b.kim, k = k, hedef = hedef })
	else
		ev(S, "guc", { kim = id, hedef = hedef })
	end
end

local function isabet(S, F, atk)
	local u, g = F.u, F.g
	F.i += 1
	local ilk, son = F.i == 1, F.i == #g.vt
	ev(S, "isabet", { i = F.i, son = son, f = F.f ~= nil, kim = u.id, hedef = F.hedef })
	if g.kat then
		for _, id in F.hedef do
			local b = bul(S, id)
			if not b or b.hp <= 0 then
				continue
			end
			yarala(S, atk, b, g.kat / #g.vt, { krit = if g.krit then true else nil, guc = true })
			if b.hp > 0 and (son or (ilk and (g.don or g.sers))) then
				local bk = if b.boss then 0.5 else 1
				if g.don then
					b.don = max(b.don, g.don * bk)
				end
				if g.sers then
					b.sers = max(b.sers, g.sers * bk)
				end
				if (g.don or g.sers) and b.hal == "sarj" then
					b.hal, b.sarj = "dur", b.h.guc.bekle
					ev(S, "kesildi", { kim = b.id })
				end
				if son then
					if g.yan then
						b.yan = { d = atk.atk * g.yan[1], t = g.yan[2], n = 1, kim = { id = u.id, atk = atk.atk, taraf = 0 } }
					end
					if g.zayif then
						b.zayif = g.zayif
					end
					if g.kor then
						b.kor = g.kor
					end
				end
			end
		end
	end
	if not son then
		return
	end
	local D = canli(S, 0)
	if g.iyi then
		for _, x in D do
			iyiles(S, x, g.iyi)
		end
	end
	for _, x in D do
		if g.hizT then
			x.hizT = g.hizT
		end
		if g.enerji and x ~= u then
			local e = x.en
			x.en = min(100, e + g.enerji)
			if e < 100 and x.en >= 100 then
				ev(S, "dolu", { kim = x.id })
			end
		end
		if g.kalkan then
			x.kalkan = max(x.kalkan, round(u.enk * g.kalkan))
		end
	end
	if g.kendi and u.hp > 0 then
		iyiles(S, u, g.kendi)
	end
	if g.dirilt then
		for _, x in S.b do
			if x.taraf == 0 and x.hp <= 0 then
				x.hp = round(x.enk * g.dirilt)
				x.hal, x.ht, x.say, x.en, x.kalkan = "dur", 0, 0.8, ENERJI.basla, 0
				ev(S, "diril", { kime = x.id, d = x.hp })
				break
			end
		end
	end
	if g.tahrik then
		S.tahrik = { id = u.id, t = g.tahrik }
	end
end

local function filmAdim(S, dt: number)
	local F = S.film
	local u, g, f, o = F.u, F.g, F.f, F.o
	F.t += dt
	u.ht = F.t
	if o then
		o.ht = F.t
	end
	local atk = { id = u.id, taraf = 0, kor = 0, atk = if f and o then (u.atk + o.atk) / 2 * 1.1 else u.atk }
	while F.i < #g.vt and F.t >= g.vt[F.i + 1] do
		isabet(S, F, atk)
	end
	if F.t >= g.sure then
		u.hal, u.ht = if u.hp > 0 then "dur" else "ol", 0
		if o and o.hp > 0 then
			o.hal, o.ht = "dur", 0
		end
		S.film = nil
		if not f and #canli(S, 1) > 0 then
			S.bag = { el = u.el, kim = u.id, t = BAG }
			ev(S, "bag", { kim = u.id, el = u.el })
		end
	end
end

local function birim(S, u, dt: number)
	if u.hp <= 0 then
		u.ht += dt
		return
	end
	u.hizT, u.zayif, u.kor = max(0, u.hizT - dt), max(0, u.zayif - dt), max(0, u.kor - dt)
	if u.yan then
		u.yan.t -= dt
		u.yan.n -= dt
		if u.yan.n <= 0 then
			u.yan.n += 1
			yarala(S, u.yan.kim, u, u.yan.d / u.yan.kim.atk, { dot = true })
			if u.hp <= 0 then
				return
			end
		end
		if u.yan.t <= 0 then
			u.yan = nil
		end
	end
	if u.don > 0 or u.sers > 0 then
		u.don, u.sers = max(0, u.don - dt), max(0, u.sers - dt)
		if u.hal == "vur" then
			u.hal = "dur"
		end
		return
	end
	u.ht += dt
	if u.hal == "sarj" then
		if u.ht >= u.h.guc.sarj then
			u.hal, u.ht, u.vurdu = "bguc", 0, false
			ev(S, "bossGuc", { kim = u.id })
		end
		return
	end
	if u.hal == "bguc" then
		if not u.vurdu and u.ht >= 0.55 then
			u.vurdu = true
			ev(S, "bossVur", { kim = u.id })
			for _, b in canli(S, 0) do
				local g = u.h.guc
				yarala(S, u, b, g.kat, { krit = false, guc = true })
				if b.hp > 0 then
					if g.don then
						b.don = max(b.don, g.don)
					end
					if g.yan then
						b.yan = { d = u.atk * g.yan[1], t = g.yan[2], n = 1, kim = { id = u.id, atk = u.atk, taraf = 1 } }
					end
				end
			end
			if u.h.guc.em and u.hp > 0 then
				iyiles(S, u, u.h.guc.em)
			end
		end
		if u.ht >= 1.1 then
			u.hal, u.sarj, u.say = "dur", u.h.guc.bekle, 0.8
		end
		return
	end
	if u.hal == "vur" then
		local z = if u.uzak then VUR.uzak else VUR.yakin
		if not u.vurdu and u.ht >= z.isabet then
			u.vurdu = true
			local b = bul(S, u.hedef)
			if b and b.hp > 0 then
				yarala(S, u, b, 1)
				if u.taraf == 0 then
					local e = u.en
					u.en = min(100, e + ENERJI.vur)
					if e < 100 and u.en >= 100 then
						ev(S, "dolu", { kim = u.id })
					end
				end
			end
		end
		if u.ht >= z.sure then
			u.hal, u.ht, u.say = "dur", 0, max(0.1, u.hiz - z.sure) * (0.92 + S.r() * 0.16)
		end
		return
	end
	if u.boss then
		u.sarj -= dt
		if u.sarj <= 0 then
			u.hal, u.ht = "sarj", 0
			ev(S, "sarj", { kim = u.id })
			return
		end
	end
	u.say -= dt * (if u.hizT > 0 then 1.45 else 1)
	if u.say <= 0 then
		local b = hedefSec(S, u)
		if not b then
			return
		end
		u.hal, u.ht, u.vurdu, u.hedef = "vur", 0, false, b.id
		ev(S, "vur", { kim = u.id, kime = b.id })
	end
end

local function otoGuc(S)
	for _, u in S.b do
		if u.taraf == 0 and Savas.hazir(S, u) and #S.sira == 0 then
			local bekle = u.h.guc.iyi ~= nil and not S.bag
			if bekle then
				for _, x in canli(S, 0) do
					if x.hp <= x.enk * 0.8 then
						bekle = false
					end
				end
			end
			if not bekle then
				Savas.guc(S, u.id)
			end
		end
	end
end

local function sonBak(S)
	local D, R = canli(S, 0), canli(S, 1)
	if #D == 0 then
		S.faz, S.kazandi = "bitti", false
		ev(S, "bitti", { kazandi = false })
	elseif #R == 0 then
		for _, id in S.sira do
			local u = bul(S, id)
			if u then
				u.en = 100
			end
		end
		S.sira, S.bag = {}, nil
		for _, u in D do
			u.hal, u.don, u.sers, u.yan = "dur", 0, 0, nil
		end
		if S.dalga >= #S.dalgalar then
			S.faz, S.kazandi = "bitti", true
			S.yildiz = if S.dusen == 0 then 3 elseif S.dusen == 1 then 2 else 1
			ev(S, "bitti", { kazandi = true, yildiz = S.yildiz })
		else
			S.faz, S.ft = "gecis", 2
			for _, u in D do
				iyiles(S, u, S.iyi)
			end
			ev(S, "gecis", {})
		end
	end
end

function Savas.adim(S, dt: number)
	if S.faz == "bitti" then
		return
	end
	S.t += dt
	if S.faz == "gecis" then
		S.ft -= dt
		if S.ft <= 0 then
			dalgaKur(S)
			S.faz, S.ft = "gir", 0.9
		end
		return
	end
	if S.faz == "gir" then
		S.ft -= dt
		if S.ft <= 0 then
			S.faz = "savas"
		end
		return
	end
	if S.film then
		filmAdim(S, dt)
	else
		if #S.sira > 0 and #canli(S, 1) > 0 then
			filmBasla(S, table.remove(S.sira, 1))
			return
		end
		if S.bag then
			S.bag.t -= dt
			if S.bag.t <= 0 then
				S.bag = nil
				ev(S, "bagBitti", {})
			end
		end
		if S.tahrik then
			S.tahrik.t -= dt
			if S.tahrik.t <= 0 then
				S.tahrik = nil
			end
		end
		if S.oto then
			otoGuc(S)
		end
		for _, u in S.b do
			birim(S, u, dt)
		end
	end
	if not S.film then
		sonBak(S)
	end
end

return Savas
