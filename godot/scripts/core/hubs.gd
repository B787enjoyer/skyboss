extends Node
## Autoload "Hubs": rozbudowa baz (terminale, gate'y, saloniki, MRO, cargo, paliwo).

const KEYS := ["terminal", "gates", "lounge", "mro", "cargo", "fuel"]
const UPG := {
	"terminal": {"name": "Terminal pasażerski", "icon": "🏢", "max": 5, "cost": [0, 0, 18e6, 45e6, 100e6, 200e6], "days": [0, 0, 4, 6, 8, 10],
		"desc": "Większy, nowocześniejszy terminal przyciąga pasażerów i podnosi ich zadowolenie."},
	"gates": {"name": "Gate'y i rękawy", "icon": "🛬", "max": 6, "cost": [0, 0, 4e6, 9e6, 18e6, 32e6, 55e6], "days": [0, 0, 2, 3, 4, 5, 6], "count": [0, 4, 8, 14, 22, 32, 44],
		"desc": "Więcej stanowisk = więcej samolotów obsłużonych bez czekania. Gdy flota przerośnie liczbę gate'ów, w hubie robią się korki i opóźnienia."},
	"lounge": {"name": "Salonik biznes", "icon": "🥂", "max": 3, "cost": [0, 12e6, 30e6, 60e6], "days": [0, 3, 4, 6], "pax": true,
		"desc": "Ekskluzywny salonik dla klasy biznes i first. Bogaci klienci chętniej wybierają Twoją linię."},
	"mro": {"name": "Hangar obsługowy (MRO)", "icon": "🛠️", "max": 3, "cost": [0, 15e6, 35e6, 70e6], "days": [0, 4, 5, 7],
		"desc": "Własna baza techniczna: tańsze i szybsze serwisy samolotów w tym hubie."},
	"cargo": {"name": "Terminal cargo", "icon": "📦", "max": 3, "cost": [0, 10e6, 25e6, 55e6], "days": [0, 3, 4, 6],
		"desc": "Magazyny i sortownie przesyłek. Przyciąga klientów cargo (w liniach pasażerskich – ładunek w lukach daje drobny zysk)."},
	"fuel": {"name": "Skład paliwa", "icon": "⛽", "max": 2, "cost": [0, 8e6, 20e6], "days": [0, 3, 4],
		"desc": "Własne zbiorniki i hurtowe zakupy paliwa – tańsze tankowanie przy odlotach z hubu."},
}

func effect_text(key: String, l: int) -> String:
	match key:
		"terminal": return "Popyt w hubie +%d%%, zadowolenie +%.1f pkt" % [roundi((l - 1) * 6.0), (l - 1) * 1.2]
		"gates": return "%d stanowisk, krótszy postój o %d%%" % [UPG.gates.count[l], roundi((l - 1) * 4.0)]
		"lounge": return "Popyt biznes/first w hubie +%d%%, zadowolenie premium +%d pkt" % [l * 12, l * 2]
		"mro": return "Serwis w hubie −%d%% kosztu i −%d%% czasu" % [l * 10, l * 15]
		"cargo": return ("Popyt cargo w hubie +%d%%" % (l * 10)) if Game.mode == "cargo" else ("+%d%% przychodu z lotów z hubu (bagaż i poczta)" % (l * 2))
		"fuel": return "Paliwo przy odlotach z hubu −%d%%" % (l * 3)
	return ""

func _need(key: String, l: int) -> Dictionary:
	if key == "gates": return {"terminal": maxi(1, l - 1)}
	if key == "lounge": return {"terminal": l + 1}
	return {}

func ensure(iata: String) -> Dictionary:
	var s := Game.s
	if not s.has("hubData"): s.hubData = {}
	if not s.hubData.has(iata):
		s.hubData[iata] = {"terminal": 1, "gates": 1, "lounge": 0, "mro": 0, "cargo": 0, "fuel": 0, "build": null}
	return s.hubData[iata]

func get_hub(iata: Variant) -> Dictionary:
	if iata == null or not Game.s.has("hubData"): return {}
	return Game.s.hubData.get(iata, {})

func lvl(iata: String, key: String) -> int:
	return int(get_hub(iata).get(key, 0))

func cost(iata: String, key: String, l: int) -> float:
	var a: Dictionary = Data.AP[iata]
	return UPG[key].cost[l] * (0.7 + a.size * 0.1) * (1.3 if a.premium else 1.0)

## Powód, dla którego nie można budować, albo ""
func can_build(iata: String, key: String) -> String:
	var h := get_hub(iata)
	var u: Dictionary = UPG[key]
	if h.is_empty(): return "To nie jest Twoja baza"
	var nxt := int(h[key]) + 1
	if u.get("pax", false) and Game.mode == "cargo": return "Tylko dla linii pasażerskich"
	if nxt > u.max: return "Maksymalny poziom"
	if h.build: return "Trwa budowa: " + UPG[h.build.key].name
	var need := _need(key, nxt)
	for k in need:
		if h[k] < need[k]: return "Wymaga: %s poz. %d" % [UPG[k].name, need[k]]
	return ""

func start_build(iata: String, key: String) -> bool:
	var why := can_build(iata, key)
	if why != "":
		Game.say(why, "bad")
		return false
	var h := get_hub(iata)
	var l := int(h[key]) + 1
	var c := cost(iata, key, l)
	if not Game.spend("rozbudowa hubów", c, UPG[key].name): return false
	h.build = {"key": key, "lvl": l, "start": Game.s.t, "until": Game.s.t + UPG[key].days[l] * 1440}
	Game.news("🏗️ %s: rusza budowa – %s poz. %d (%s, %d dni)." % [Data.AP[iata].city, UPG[key].name, l, U.money(c), UPG[key].days[l]])
	Sfx.play("purchase")
	Game.emit_change()
	return true

func progress(iata: String) -> float:
	var h := get_hub(iata)
	if h.is_empty() or not h.build: return 0.0
	return clampf((Game.s.t - h.build.start) / maxf(1, h.build.until - h.build.start), 0, 1)

func daily() -> void:
	var upkeep := 0.0
	for iata in Game.s.hubs:
		var h := ensure(iata)
		for k in KEYS: upkeep += maxi(0, int(h[k]) - (1 if k == "terminal" or k == "gates" else 0)) * Data.bal.hub_upkeep
	if upkeep: Game.book("rozbudowa hubów", -upkeep)

## Co godzinę gry – koniec budowy
func tick() -> void:
	for iata in Game.s.hubs:
		var h := get_hub(iata)
		if h.is_empty() or not h.build or Game.s.t < h.build.until: continue
		var b: Dictionary = h.build
		h[b.key] = int(b.lvl)
		Game.news("🎉 %s: oddano do użytku – %s poz. %d!" % [Data.AP[iata].city, UPG[b.key].name, b.lvl], "good")
		Game.say("%s %s poz. %d gotowy!" % [UPG[b.key].icon, UPG[b.key].name, b.lvl], "good")
		h.build = null
		Sfx.play("levelup", 0.7)
		Game.emit_change()

# ---------------------------------------------------------------- efekty w ekonomii
func demand_mult(iata: String) -> float:
	var h := get_hub(iata)
	if h.is_empty(): return 1.0
	var m: float = 1 + (h.terminal - 1) * 0.06
	if Game.mode == "cargo": m *= 1 + h.cargo * 0.1
	return m

func prem_mult(iata: String) -> float:
	var h := get_hub(iata)
	return 1.0 if h.is_empty() else 1 + h.lounge * 0.12

func sat_bonus(iata: Variant, prem_share := 0.0) -> float:
	var h := get_hub(iata)
	if h.is_empty(): return 0.0
	return (h.terminal - 1) * 1.2 + h.lounge * 2 * minf(1, prem_share * 4) - congestion(iata) * 6

func rev_mult(iata: Variant) -> float:
	var h := get_hub(iata)
	return 1 + h.cargo * 0.02 if not h.is_empty() and Game.mode != "cargo" else 1.0

func fuel_mult(iata: Variant) -> float:
	var h := get_hub(iata)
	return 1.0 if h.is_empty() else 1 - h.fuel * 0.03

func turn_mult(iata: Variant) -> float:
	var h := get_hub(iata)
	return 1.0 if h.is_empty() else 1 - (h.gates - 1) * 0.04

func mro(iata: Variant) -> Dictionary:
	var h := get_hub(iata)
	var l: float = 0.0 if h.is_empty() else h.mro
	return {"cost": 1 - l * 0.1, "time": 1 - l * 0.15}

func gates(iata: Variant) -> int:
	var h := get_hub(iata)
	return 0 if h.is_empty() else UPG.gates.count[int(h.gates)]

func based(iata: String) -> int:
	var n := 0
	for a in Game.s.fleet:
		var r := Game.route(a.routeId)
		if not r.is_empty() and (r.from == iata or r.to == iata): n += 1
	return n

## 0..1 – jak bardzo zatłoczony jest hub
func congestion(iata: Variant) -> float:
	var g := gates(iata)
	if g == 0: return 0.0
	var b := based(iata)
	return 0.0 if b <= g else minf(1, float(b - g) / g)
