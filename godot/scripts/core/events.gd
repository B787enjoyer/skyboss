extends Node
## Autoload "Events": losowe wydarzenia świata + gazeta „Kurier Lotniczy”.
## Każde wydarzenie ma wagę (szansę), warunek i funkcję make_<id>(), która zwraca opis
## do gazety oraz `apply` – zmianę świata gry. Ważne wydarzenia pokazują gazetę (czas stoi).

signal paper(p: Dictionary)

const ZONES := {
	"volcano": ["KEF", "CTA", "NAP", "DPS", "CGK", "MEX", "UIO", "LIM", "NRT", "KOJ", "ANC", "SCL", "AKL", "MNL", "GUA", "SJO"],
	"hurricane": ["MIA", "MCO", "CUN", "HAV", "PUJ", "IAH", "MSY", "TPA", "SJU", "ATL", "NAS", "MBJ"],
	"typhoon": ["HKG", "MNL", "TPE", "OKA", "CAN", "SZX", "SGN", "HAN", "NRT", "HND", "KIX", "PVG", "ICN", "BOM", "DAC", "CEB"],
	"quake": ["NRT", "HND", "KIX", "IST", "SAW", "ATH", "SCL", "LIM", "MEX", "CGK", "DPS", "LAX", "SFO", "SEA", "AKL", "WLG", "NAP", "FCO", "TPE", "MNL", "THR", "IKA", "KTM"],
	"fire": ["LAX", "SFO", "SYD", "MEL", "BNE", "PER", "ATH", "LCA", "AYT", "LIS", "FAO", "MAD", "AGP", "NCE", "MRS", "CTA", "YVR", "YYC", "SCL", "CPT", "HNL", "PHX", "DEN", "SKG", "SPU", "IZM", "DLM", "OLB", "PMI"],
}
const SPORT_CITIES := ["LHR", "CDG", "MAD", "BCN", "FCO", "MXP", "MUC", "FRA", "AMS", "IST", "LIS", "WAW", "JFK", "LAX", "MIA", "ORD", "GRU", "EZE", "DXB", "DOH", "NRT", "SIN", "SYD", "MEL", "MEX", "JNB", "PEK", "ICN", "BUD", "VIE", "MAN", "ATL", "YYZ", "BOM", "KUL", "CAI"]

## id, waga, czy gazeta, kategoria
const LIST := [
	{"id": "olympics", "w": 0.25, "paper": true, "cat": "sport"},
	{"id": "final", "w": 0.8, "paper": true, "cat": "sport"},
	{"id": "f1", "w": 0.6, "paper": true, "cat": "sport"},
	{"id": "worldcup", "w": 0.2, "paper": true, "cat": "sport"},
	{"id": "marathon", "w": 0.7, "paper": false, "cat": "sport"},
	{"id": "concert", "w": 0.9, "paper": true, "cat": "culture"},
	{"id": "summit", "w": 0.6, "paper": true, "cat": "business"},
	{"id": "royal", "w": 0.3, "paper": true, "cat": "culture"},
	{"id": "newyear", "w": 1.2, "paper": true, "cat": "culture"},
	{"id": "boom", "w": 1.0, "paper": false, "cat": "economy"},
	{"id": "wildfire", "w": 0.8, "paper": true, "cat": "disaster"},
	{"id": "volcano", "w": 0.35, "paper": true, "cat": "disaster"},
	{"id": "hurricane", "w": 0.6, "paper": true, "cat": "disaster"},
	{"id": "quake", "w": 0.35, "paper": true, "cat": "disaster"},
	{"id": "flood", "w": 0.5, "paper": true, "cat": "disaster"},
	{"id": "blizzard", "w": 0.7, "paper": true, "cat": "disaster"},
	{"id": "heatwave", "w": 0.5, "paper": false, "cat": "disaster"},
	{"id": "fuel", "w": 0.7, "paper": true, "cat": "economy"},
	{"id": "fuelDrop", "w": 0.7, "paper": false, "cat": "economy"},
	{"id": "strike", "w": 0.8, "paper": true, "cat": "economy"},
	{"id": "flu", "w": 0.25, "paper": true, "cat": "economy"},
	{"id": "viral", "w": 0.5, "paper": true, "cat": "pr"},
	{"id": "award", "w": 0.4, "paper": false, "cat": "pr"},
	{"id": "celebrity", "w": 0.3, "paper": true, "cat": "pr"},
]

var papers_on := true
## Wydarzenia bliżej niż tyle km od Twojej bazy zawsze trafiają na pierwszą stronę gazety
var paper_radius_km := 2000.0
## Najdłuższa przerwa (dni gry) bez gazety – potem pokazujemy też wydarzenie z dalszego świata
var paper_max_gap_days := 3

func _ready() -> void:
	papers_on = Settings.get_value("papers", true)

func set_papers(on: bool) -> void:
	papers_on = on
	Settings.set_value("papers", on)

var IDS: Array:
	get: return LIST.map(func(e): return e.id)

# ---------------------------------------------------------------- pomocnicze
func mine() -> Dictionary:
	var set := {}
	for i in World.my_airports(): set[i] = true
	return set

## Lotnisko: częściej z Twojej siatki, czasem z listy; {} gdy brak
func pick_ap(list: Variant = null, prefer_mine := 0.65, min_size := 1) -> Dictionary:
	var m: Array = mine().keys().filter(func(i): return Data.AP.has(i) and Data.AP[i].size >= min_size and (list == null or i in list))
	if m.size() > 0 and randf() < prefer_mine: return Data.AP[U.pick(m)]
	var pool: Array
	if list != null: pool = list.filter(func(i): return Data.AP.has(i))
	else: pool = Data.AP_LIST.filter(func(a): return a.size >= min_size).map(func(a): return a.iata)
	if pool.is_empty(): return {}
	var near: Array = pool.filter(func(i): return Game.s.hubs.any(func(h): return Game.dist(h, i) < 3500))
	return Data.AP[U.pick(near if near.size() > 0 and randf() < 0.6 else pool)]

func around(iata: String, km: float) -> Array:
	var a: Dictionary = Data.AP[iata]
	return Data.AP_LIST.filter(func(x): return U.dist(a.lat, a.lon, x.lat, x.lon) <= km).map(func(x): return x.iata)

func close_airports(list: Array, type: String, sev: int, hours: float) -> void:
	var s := Game.s
	for i in list:
		s.weather = s.weather.filter(func(w): return w.iata != i)
		s.weather.append({"iata": i, "type": type, "sev": sev, "until": s.t + hours * 60, "event": true})

func demand(target: Dictionary, mult: float, days: float) -> void:
	var e := {"kind": "demand", "mult": mult, "until": Game.s.t + days * 1440}
	e.merge(target, true)
	Game.s.effects.append(e)

func hemi_month(a: Dictionary) -> int:
	var m := World.month_idx()
	return (m + 6) % 12 if a.lat < 0 else m

func country(a: Dictionary) -> String:
	return Data.country_name(a.cc)

func _ok(id: String) -> bool:
	match id:
		"newyear": return World.month_idx() == 11
		"viral": return Game.s.routes.size() > 0
		"award": return Game.s.satisfaction > 70
		"celebrity": return Game.s.routes.size() > 0 and Game.s.reputation > 45
	return true

# ---------------------------------------------------------------- losowanie
func daily() -> void:
	if not Game.s.has("lastPaper"): Game.s.lastPaper = int(Game.s.t / 1440)
	var overdue := papers_on and int(Game.s.t / 1440) - int(Game.s.lastPaper) >= paper_max_gap_days
	if not overdue and randf() > Data.bal.event_chance: return
	var list: Array = LIST.filter(func(e): return _ok(e.id) and (e.paper or not overdue))
	for tries in 6:
		var total := 0.0
		for e in list: total += e.w
		var x := randf() * total
		var ev: Dictionary = list[0]
		for e in list:
			x -= e.w
			if x <= 0:
				ev = e
				break
		var r := make(ev.id)
		if r.is_empty(): continue
		fire(ev, r)
		return

func make(id: String) -> Dictionary:
	var fn := "make_" + id.to_lower()
	return call(fn) if has_method(fn) else {}

func fire(ev: Dictionary, r: Dictionary, forced := false) -> void:
	r.apply.call()
	var a: Dictionary = r.get("a", {})
	var mine_hit: bool = r.get("mine", false) or r.get("global", false) or (not a.is_empty() and (mine().has(a.iata) or Game.s.hubs.any(func(h): return Game.dist(h, a.iata) < paper_radius_km)))
	# Gazeta ma się pojawiać regularnie: jeśli dawno jej nie było, pokaż też wydarzenie z dalszego świata.
	var today := int(Game.s.t / 1440)
	if today - int(Game.s.get("lastPaper", -99)) >= paper_max_gap_days: mine_hit = true
	if ev.paper and r.has("headline"):
		var bad: bool = ev.cat == "disaster" or r.get("kind") == "bad" or ev.id in ["fuel", "strike", "flu"]
		Game.news("%s %s – %s" % [r.icon, r.headline, r.effect], "bad" if bad else "good")
		if (mine_hit or forced) and papers_on:
			var p := r.duplicate()
			p.erase("apply")
			p.cat = ev.cat
			p.id = ev.id
			p.bad = bad
			Game.s.lastPaper = today
			paper.emit(p)
		else: Sfx.play("notify", 0.4)
	elif r.has("msg"):
		Game.news(r.msg, r.get("kind", "info"))
		Sfx.play("notify", 0.4)
	Game.emit_change()

## Z konsoli/admina: wymuś wydarzenie
func force(id: String) -> bool:
	for ev in LIST:
		if ev.id == id:
			var r := make(id)
			if r.is_empty(): return false
			fire(ev, r, true)
			return true
	return false

# ---------------------------------------------------------------- SPORT
func make_olympics() -> Dictionary:
	var a := pick_ap(SPORT_CITIES.filter(func(i): return Data.AP.has(i) and Data.AP[i].size >= 5), 0.5)
	if a.is_empty(): return {}
	return {"a": a, "icon": "🏅", "headline": "IGRZYSKA OLIMPIJSKIE: %s!" % a.city.to_upper(), "sub": "Miasto szykuje się na przyjazd setek tysięcy kibiców z całego świata",
		"body": "Ceremonia otwarcia już za kilka dni, a hotele w mieście %s są niemal pełne. Linie lotnicze dokładają rejsy, bo chętnych na bilety nie brakuje. „To będzie najlepsza olimpiada w historii” – zapewniają organizatorzy." % a.city,
		"effect": "Popyt na loty do/z %s +120%% przez 5 dni." % a.iata, "apply": func(): demand({"iata": a.iata}, 2.2, 5)}

func make_final() -> Dictionary:
	var a := pick_ap(SPORT_CITIES, 0.6)
	if a.is_empty(): return {}
	var w: Array = U.pick([["Finał Ligi Mistrzów", "⚽"], ["Finał Mistrzostw Europy", "🏆"], ["Finał Pucharu Świata w rugby", "🏉"], ["Wielki finał ligi koszykówki", "🏀"], ["Turniej tenisowy Wielkiego Szlema", "🎾"]])
	return {"a": a, "icon": w[1], "headline": "%s: %s" % [w[0].to_upper(), a.city.to_upper()], "sub": "Kibice ruszają w drogę – bilety lotnicze znikają w kilka godzin",
		"body": "%s odbędzie się w mieście %s. Stadion na %d tys. miejsc wyprzedał się w rekordowym tempie. Eksperci przewidują ogromny ruch na lotnisku %s." % [w[0], a.city, randi_range(55, 95), a.name],
		"effect": "Popyt na loty do/z %s +90%% przez 3 dni." % a.iata, "apply": func(): demand({"iata": a.iata}, 1.9, 3)}

func make_f1() -> Dictionary:
	var a := pick_ap(SPORT_CITIES, 0.6)
	if a.is_empty(): return {}
	return {"a": a, "icon": "🏎️", "headline": "GRAND PRIX FORMUŁY 1: %s" % a.city.to_upper(), "sub": "Weekend wyścigowy przyciąga fanów motorsportu i bogatych gości",
		"body": "Na ulicach miasta %s trwają ostatnie przygotowania do wyścigu. Zespoły już przyleciały, a za nimi ruszają tysiące kibiców – wielu z nich w klasie biznes." % a.city,
		"effect": "Popyt %s +70%% (biznes i first jeszcze więcej) przez 3 dni." % a.iata, "apply": func():
			demand({"iata": a.iata}, 1.7, 3)
			demand({"kind": "prem", "iata": a.iata}, 1.6, 3)}

func make_worldcup() -> Dictionary:
	var a := pick_ap(null, 0.7, 4)
	if a.is_empty(): return {}
	return {"a": a, "icon": "⚽", "headline": "MUNDIAL W KRAJU: %s" % country(a).to_upper(), "sub": "Mistrzostwa świata ruszają – cały kraj żyje piłką",
		"body": "Przez najbliższe dni %s będzie gospodarzem mistrzostw świata. Kibice podróżują między miastami-gospodarzami, a lotniska notują rekordy." % country(a),
		"effect": "Popyt na wszystkie lotniska w kraju %s +50%% przez 5 dni." % country(a), "apply": func(): demand({"cc": a.cc}, 1.5, 5)}

func make_marathon() -> Dictionary:
	var a := pick_ap(null, 0.7, 3)
	if a.is_empty(): return {}
	return {"a": a, "msg": "🏃 Maraton w mieście %s przyciąga biegaczy z całego świata – popyt %s +35%% przez 2 dni." % [a.city, a.iata], "kind": "good", "apply": func(): demand({"iata": a.iata}, 1.35, 2)}

# ---------------------------------------------------------------- KULTURA I BIZNES
func make_concert() -> Dictionary:
	var a := pick_ap(null, 0.65, 3)
	if a.is_empty(): return {}
	return {"a": a, "icon": "🎤", "headline": "GWIAZDA POPU ZAGRA: %s!" % a.city.to_upper(), "sub": "Jedyny koncert w tej części świata – fani szturmują kasy",
		"body": "Światowa trasa koncertowa jednej z największych gwiazd muzyki zawita do miasta %s. Bilety rozeszły się w 9 minut, a wielu fanów przyleci z zagranicy." % a.city,
		"effect": "Popyt %s +60%% przez 2 dni." % a.iata, "apply": func(): demand({"iata": a.iata}, 1.6, 2)}

func make_summit() -> Dictionary:
	var a := pick_ap(null, 0.6, 4)
	if a.is_empty(): return {}
	var what: String = U.pick(["Szczyt G20", "Światowe Forum Ekonomiczne", "Targi EXPO", "Międzynarodowe targi technologiczne", "Szczyt klimatyczny ONZ"])
	return {"a": a, "icon": "💼", "headline": "%s: %s" % [what.to_upper(), a.city.to_upper()], "sub": "Do miasta zjeżdżają prezesi, ministrowie i delegacje z całego świata",
		"body": "%s potrwa trzy dni. Hotele podniosły ceny, a przewoźnicy notują wyjątkowy popyt na miejsca w klasie biznes i first." % what,
		"effect": "%s: biznes i first +150%%, ogólny popyt +30%% przez 3 dni." % a.iata, "apply": func():
			demand({"iata": a.iata}, 1.3, 3)
			demand({"kind": "prem", "iata": a.iata}, 2.5, 3)}

func make_royal() -> Dictionary:
	var a := pick_ap(null, 0.6, 4)
	if a.is_empty(): return {}
	var w: Array = U.pick([["Królewski ślub", "👑"], ["Wizyta papieża", "⛪"], ["Wielki festiwal filmowy", "🎬"], ["Karnawał stulecia", "🎭"], ["Otwarcie nowego cudu architektury", "🏛️"]])
	return {"a": a, "icon": w[1], "headline": "%s: %s" % [w[0].to_upper(), a.city.to_upper()], "sub": "Media z całego świata transmitują wydarzenie na żywo",
		"body": "%s w mieście %s to wydarzenie, które przyciągnie tłumy turystów i dziennikarzy. Miasto przygotowuje dodatkowe połączenia z lotniskiem." % [w[0], a.city],
		"effect": "Popyt %s +80%% przez 2 dni." % a.iata, "apply": func(): demand({"iata": a.iata}, 1.8, 2)}

func make_newyear() -> Dictionary:
	var a := pick_ap(["JFK", "LHR", "CDG", "SYD", "DXB", "BER", "PRG", "BUD", "GIG", "HKG", "SIN", "NRT", "BCN", "LIS", "AMS", "WAW", "KRK", "VIE", "EDI", "KEF"].filter(func(i): return Data.AP.has(i)), 0.5)
	if a.is_empty(): return {}
	return {"a": a, "icon": "🎆", "headline": "SYLWESTER: %s – BILETY ROZCHWYTANE" % a.city.to_upper(), "sub": "Największy pokaz fajerwerków w historii miasta",
		"body": "Na sylwestra do miasta %s wybiera się rekordowa liczba turystów. Przewoźnicy dokładają samoloty, a ceny biletów idą w górę." % a.city,
		"effect": "Popyt %s +70%% przez 3 dni." % a.iata, "apply": func(): demand({"iata": a.iata}, 1.7, 3)}

func make_boom() -> Dictionary:
	var a := pick_ap(null, 0.7)
	if a.is_empty(): return {}
	return {"a": a, "msg": "📈 Boom turystyczny: %s – popyt +35%% przez 3 dni!" % country(a), "kind": "good", "apply": func(): demand({"cc": a.cc}, 1.35, 3)}

# ---------------------------------------------------------------- KATASTROFY NATURALNE
func make_wildfire() -> Dictionary:
	var cands: Array = ZONES.fire.filter(func(i): return Data.AP.has(i) and hemi_month(Data.AP[i]) in [5, 6, 7, 8])
	if cands.is_empty(): return {}
	var a := pick_ap(cands, 0.7)
	if a.is_empty(): return {}
	var aps := around(a.iata, 180)
	return {"a": a, "icon": "🔥", "headline": "POŻARY LASÓW: OKOLICE MIASTA %s" % a.city.to_upper(), "sub": "Dym nad lotniskiem, strażacy walczą z żywiołem",
		"body": "Gwałtowne pożary trawią lasy wokół miasta %s. Gęsty dym ogranicza widoczność, a kontrola ruchu lotniczego wprowadziła ograniczenia. Część turystów odwołuje przyjazdy." % a.city,
		"effect": "Opóźnienia na %s przez ok. 2 dni, popyt −25%% przez 4 dni." % ", ".join(aps),
		"apply": func():
			close_airports(aps, "fire", 2, randi_range(36, 54))
			for i in aps: demand({"iata": i}, 0.75, 4)}

func make_volcano() -> Dictionary:
	var a := pick_ap(ZONES.volcano, 0.3)
	if a.is_empty(): return {}
	var km := 1700.0 if a.iata == "KEF" else 500.0
	var aps := around(a.iata, km)
	return {"a": a, "icon": "🌋", "headline": "ERUPCJA WULKANU! CHMURA PYŁU NAD %s" % ("EUROPĄ" if a.iata == "KEF" else "REGIONEM " + a.iata), "sub": "Lotniska zamknięte – tysiące pasażerów utknęło w terminalach",
		"body": "Wulkan w pobliżu miasta %s wyrzucił kolumnę popiołu na wysokość %d km. Pył wulkaniczny jest groźny dla silników odrzutowych, dlatego władze zamknęły przestrzeń powietrzną w promieniu %d km." % [a.city, randi_range(8, 14), km],
		"effect": "%d lotnisk zamkniętych na 1–2 dni (%s%s)." % [aps.size(), ", ".join(aps.slice(0, 8)), "…" if aps.size() > 8 else ""],
		"apply": func():
			close_airports(aps, "ash", 3, randi_range(20, 44))
			for i in aps: demand({"iata": i}, 0.8, 3)}

func make_hurricane() -> Dictionary:
	var m := World.month_idx()
	var list: Array = []
	if m >= 5 and m <= 10: list.append_array(ZONES.hurricane)
	if m >= 6 and m <= 10: list.append_array(ZONES.typhoon)
	list = list.filter(func(i): return Data.AP.has(i))
	if list.is_empty(): return {}
	var a := pick_ap(list, 0.6)
	if a.is_empty(): return {}
	var typh: bool = a.iata in ZONES.typhoon
	var nm: String = U.pick(["Alicja", "Bruno", "Celina", "Dorian", "Emilia", "Felix", "Greta", "Hugo", "Irena", "Jonasz", "Kira", "Leon"])
	var aps := around(a.iata, 350)
	return {"a": a, "icon": "🌀", "headline": "%s „%s” UDERZA: %s" % ["TAJFUN" if typh else "HURAGAN", nm.to_upper(), a.city.to_upper()], "sub": "Wiatr do %d km/h, lotniska wstrzymują ruch" % randi_range(180, 260),
		"body": "%s %s kategorii %d dotarł do wybrzeża w rejonie miasta %s. Władze apelują o pozostanie w domach, a linie lotnicze odwołują rejsy." % ["Tajfun" if typh else "Huragan", nm, randi_range(3, 5), a.city],
		"effect": "Lotniska %s zamknięte ok. 1–2 dni, popyt −30%% przez 5 dni." % ", ".join(aps),
		"apply": func():
			close_airports(aps, "hurricane", 3, randi_range(24, 40))
			for i in aps: demand({"iata": i}, 0.7, 5)}

func make_quake() -> Dictionary:
	var a := pick_ap(ZONES.quake, 0.4)
	if a.is_empty(): return {}
	var mag := "%.1f" % (5.8 + randf() * 1.6)
	return {"a": a, "icon": "🏚️", "headline": "TRZĘSIENIE ZIEMI %s – REJON: %s" % [mag, a.city.to_upper()], "sub": "Lotnisko sprawdza stan pasów i terminali",
		"body": "Silny wstrząs o magnitudzie %s odczuli mieszkańcy miasta %s. Lotnisko %s wstrzymało operacje do czasu inspekcji infrastruktury. Turyści przekładają przyjazdy." % [mag, a.city, a.name],
		"effect": "%s zamknięte na ok. 1 dzień, popyt −40%% przez 5 dni." % a.iata, "apply": func():
			close_airports([a.iata], "quake", 3, randi_range(14, 26))
			demand({"iata": a.iata}, 0.6, 5)}

func make_flood() -> Dictionary:
	var a := pick_ap(null, 0.6, 2)
	if a.is_empty(): return {}
	return {"a": a, "icon": "🌊", "headline": "POWÓDŹ: %s" % a.city.to_upper(), "sub": "Ulewy paraliżują miasto – dojazd na lotnisko utrudniony",
		"body": "Po kilku dniach intensywnych opadów rzeki wystąpiły z brzegów. Część dróg do lotniska jest nieprzejezdna, a obsługa naziemna pracuje w trudnych warunkach.",
		"effect": "Duże opóźnienia na %s przez 2 dni, popyt −20%% przez 3 dni." % a.iata, "apply": func():
			close_airports([a.iata], "flood", 2, 48)
			demand({"iata": a.iata}, 0.8, 3)}

func make_blizzard() -> Dictionary:
	var cands: Array = mine().keys().filter(func(i): return Data.AP.has(i) and absf(Data.AP[i].lat) > 40 and hemi_month(Data.AP[i]) in [11, 0, 1, 2])
	if cands.is_empty(): return {}
	var a: Dictionary = Data.AP[U.pick(cands)]
	var aps: Array = Data.AP_LIST.filter(func(x): return x.cc == a.cc and U.dist(a.lat, a.lon, x.lat, x.lon) < 900).map(func(x): return x.iata)
	return {"a": a, "icon": "🌨️", "headline": "ATAK ZIMY! ŚNIEŻYCA SPARALIŻOWAŁA: %s" % country(a).to_upper(), "sub": "Odladzarki pracują bez przerwy, pasy zasypane",
		"body": "Nawet %d cm śniegu w ciągu doby. Służby lotniskowe nie nadążają z odśnieżaniem, a samoloty czekają w kolejce do odladzania." % randi_range(30, 70),
		"effect": "Lotniska %s: zamknięte lub mocno opóźnione przez ok. 1 dzień." % ", ".join(aps), "apply": func(): close_airports(aps, "snow", 3, randi_range(12, 24))}

func make_heatwave() -> Dictionary:
	var a := pick_ap(null, 0.7, 2)
	if a.is_empty() or not hemi_month(a) in [5, 6, 7]: return {}
	return {"a": a, "msg": "🥵 Fala upałów w mieście %s: samoloty startują z mniejszą wydajnością – opóźnienia na %s." % [a.city, a.iata], "kind": "bad", "apply": func(): close_airports([a.iata], "heat", 1, 36)}

# ---------------------------------------------------------------- GOSPODARKA
func make_fuel() -> Dictionary:
	return {"icon": "🛢️", "headline": "ROPA DROŻEJE! PALIWO LOTNICZE W GÓRĘ O 25%", "sub": "Kraje eksportujące ropę ograniczają wydobycie",
		"body": "Ceny ropy wystrzeliły po decyzji o cięciu wydobycia. Analitycy ostrzegają, że linie lotnicze mogą być zmuszone podnieść ceny biletów lub ograniczyć siatkę połączeń.",
		"effect": "Cena paliwa +25% (potem stopniowo wraca do normy).", "global": true, "apply": func(): Game.s.fuelPrice = minf(1.6, Game.s.fuelPrice * 1.25)}

func make_fueldrop() -> Dictionary:
	return {"msg": "⛽ Ceny paliwa spadły o 18%.", "kind": "good", "apply": func(): Game.s.fuelPrice = maxf(0.5, Game.s.fuelPrice * 0.82)}

func make_strike() -> Dictionary:
	var a := pick_ap(null, 0.75)
	if a.is_empty(): return {}
	return {"a": a, "icon": "✊", "headline": "STRAJK KONTROLERÓW: %s BEZ LOTÓW" % country(a).to_upper(), "sub": "Związkowcy żądają podwyżek, niebo nad krajem puste",
		"body": "Kontrolerzy ruchu lotniczego w kraju %s rozpoczęli 24-godzinny strajk. Odloty są wstrzymane, a pasażerowie koczują w terminalach." % country(a),
		"effect": "Brak odlotów z lotnisk w kraju %s przez 1 dzień." % country(a), "apply": func(): Game.s.effects.append({"kind": "strike", "cc": a.cc, "until": Game.s.t + 1440})}

func make_flu() -> Dictionary:
	return {"icon": "🤧", "headline": "FALA GRYPY: LUDZIE ODWOŁUJĄ PODRÓŻE", "sub": "Lekarze apelują o ostrożność w zatłoczonych miejscach",
		"body": "Sezon grypowy okazał się wyjątkowo ciężki. Biura podróży notują falę rezygnacji, a linie lotnicze – spadek sprzedaży biletów na całym świecie.",
		"effect": "Popyt na całym świecie −15% przez 4 dni.", "global": true, "apply": func(): demand({}, 0.85, 4)}

# ---------------------------------------------------------------- WIZERUNEK
func make_viral() -> Dictionary:
	var s := Game.s
	var good: bool = s.satisfaction > 60
	var nm: String = s.airline.name
	return {"icon": "📱" if good else "😡",
		"headline": ("FILM Z POKŁADU %s HITEM INTERNETU" if good else "SKANDAL W %s! NAGRANIE OBIEGA SIEĆ") % nm.to_upper(),
		"sub": "Miliony wyświetleń, internauci zachwyceni obsługą" if good else "Pasażerowie skarżą się na obsługę – firma przeprasza",
		"body": ("Nagranie, na którym załoga %s świętuje z pasażerką jej setne urodziny, obejrzano już %d mln razy. „Tak powinno wyglądać latanie” – piszą internauci." % [nm, randi_range(3, 12)]) if good else "Film pokazujący chaos przy wejściu na pokład i niemiłą obsługę stał się viralem. Eksperci radzą liniom zainwestować w szkolenia załogi.",
		"effect": "Reputacja +4, zadowolenie +2." if good else "Reputacja −4.", "mine": true, "kind": "good" if good else "bad",
		"apply": func():
			s.reputation = clampf(s.reputation + (4 if good else -4), 0, 100)
			if good: s.satisfaction = minf(100, s.satisfaction + 2)}

func make_award() -> Dictionary:
	var s := Game.s
	return {"msg": "🏆 %s nagrodzona przez magazyn podróżniczy za jakość obsługi! Zadowolenie +3." % s.airline.name, "kind": "good", "apply": func():
		s.satisfaction = minf(100, s.satisfaction + 3)
		s.reputation = minf(100, s.reputation + 2)}

func make_celebrity() -> Dictionary:
	var s := Game.s
	var r: Dictionary = U.pick(s.routes)
	var nm: String = s.airline.name
	return {"a": Data.AP[r.to], "icon": "🌟", "headline": "GWIAZDA HOLLYWOOD LECIAŁA %s" % nm.to_upper(), "sub": "Zdjęcie z rejsu %s–%s podbija media społecznościowe" % [r.from, r.to],
		"body": "Słynny aktor wybrał rejs %s z %s do %s i nie szczędził pochwał. Fani już pytają o bilety na „ten sam lot co gwiazda”." % [nm, Data.AP[r.from].city, Data.AP[r.to].city],
		"effect": "Reputacja +3, popyt na trasie %s–%s +40%% przez 3 dni." % [r.from, r.to], "mine": true, "kind": "good",
		"apply": func():
			s.reputation = minf(100, s.reputation + 3)
			demand({"iata": r.to}, 1.4, 3)}
