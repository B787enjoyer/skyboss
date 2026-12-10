extends Node
## Autoload "World": kalendarz, sezony, pogoda.

const BEACH := "PMI AGP ALC IBZ TFS LPA FAO HER RHO JMK JTR AYT HRG SSH DJE CUN PUJ HKT DPS MLE MRU ZNZ SPU DBV MLA LCA CTA NAP VAR NAN CNS HNL MCO MIA NCE HAV RAK TUN SKG BRS"
const SKI := "SZG GVA ASE ZQN TOS RVN CTS YYC SLC DEN ALA TBS"
const AP_TYPE_NAME := {"beach": "🏖️ wakacyjne (szczyt latem)", "ski": "⛷️ zimowe (szczyt zimą)", "city": "🏙️ miejskie (szczyt w święta)"}
const WX := {
	"storm": {"icon": "⛈️", "name": "Burza"}, "fog": {"icon": "🌫️", "name": "Mgła"}, "snow": {"icon": "❄️", "name": "Śnieżyca"},
	"wind": {"icon": "💨", "name": "Silny wiatr"}, "fire": {"icon": "🔥", "name": "Pożary i dym"}, "ash": {"icon": "🌋", "name": "Pył wulkaniczny"},
	"hurricane": {"icon": "🌀", "name": "Huragan"}, "quake": {"icon": "🏚️", "name": "Po trzęsieniu ziemi"}, "flood": {"icon": "🌊", "name": "Powódź"}, "heat": {"icon": "🥵", "name": "Upał"},
}
var _ap_type := {}

func _ready() -> void:
	for i in BEACH.split(" "): _ap_type[i] = "beach"
	for i in SKI.split(" "): _ap_type[i] = "ski"

func _t(t: float) -> float:
	return Game.s.t if t < 0 else t

func day(t := -1.0) -> int:
	return floori(_t(t) / 1440.0) + 1

func year_len() -> int:
	var n := 0
	for d in Data.bal.month_days: n += d
	return maxi(1, n)

## Kalendarz: dzień 1 gry = 1 stycznia roku 1. Zwraca {year, month (0-11), dom (1-31), doy (0..)}.
func cal(t := -1.0) -> Dictionary:
	var d0 := day(t) - 1
	var yl := year_len()
	var doy := d0 % yl
	var m := 0
	var rest := doy
	while m < 11 and rest >= Data.bal.month_days[m]:
		rest -= Data.bal.month_days[m]
		m += 1
	return {"year": d0 / yl + 1, "month": m, "dom": rest + 1, "doy": doy}

func month_idx(t := -1.0) -> int:
	return cal(t).month

func year(t := -1.0) -> int:
	return cal(t).year

## "❄️ 15 stycznia, rok 1"
func date_label(t := -1.0) -> String:
	var c := cal(t)
	return "%s %d %s, rok %d" % [Data.MONTH_ICON[c.month], c.dom, Data.MONTHS_GEN[c.month], c.year]

## "15 sty" – krótko, na pasek telefonu
func date_short(t := -1.0) -> String:
	var c := cal(t)
	return "%d %s" % [c.dom, Data.MONTHS_SHORT[c.month]]

func ap_type(iata: String) -> String:
	return _ap_type.get(iata, "city")

## Mnożnik sezonowy popytu na lotnisku
func season_mult(iata: String, t := -1.0) -> float:
	var m := month_idx(t)
	if Game.mode == "cargo": return [0.85, 0.9, 1, 1, 1, 1, 0.95, 0.95, 1.05, 1.1, 1.25, 1.3][m]
	if Data.AP[iata].lat < 0: m = (m + 6) % 12   # półkula południowa – pory roku odwrócone
	match ap_type(iata):
		"beach": return [0.7, 0.7, 0.85, 1, 1.15, 1.4, 1.6, 1.6, 1.25, 0.95, 0.75, 0.85][m]
		"ski": return [1.6, 1.6, 1.4, 1, 0.7, 0.6, 0.65, 0.65, 0.7, 0.8, 1.1, 1.5][m]
	return [0.9, 0.92, 1, 1.02, 1.03, 1.05, 1.08, 1.08, 1.05, 1, 0.98, 1.15][m]

func route_season(a: String, b: String) -> float:
	return (season_mult(a) + season_mult(b)) / 2.0

func weather_at(iata: String) -> Dictionary:
	for w in Game.s.weather:
		if w.iata == iata and w.until > Game.s.t: return w
	return {}

## Sieć gracza: huby + lotniska na trasach
func my_airports() -> Array:
	var set := {}
	for h in Game.s.hubs: set[h] = true
	for r in Game.s.routes:
		set[r.from] = true
		set[r.to] = true
	return set.keys()

func tick_weather() -> void:
	var s := Game.s
	s.weather = s.weather.filter(func(w): return w.until > s.t)
	var pool := my_airports()
	var tries := 1 + pool.size() / 6
	for i in tries:
		if randf() > Data.bal.wx_chance_per_hour: continue
		var iata: String = U.pick(pool) if randf() < 0.75 and pool.size() > 0 else U.pick(Data.AP_LIST).iata
		if not weather_at(iata).is_empty(): continue
		var a: Dictionary = Data.AP[iata]
		var m := month_idx()
		if a.lat < 0: m = (m + 6) % 12
		var winter := m in [11, 0, 1, 2]
		var summer := m in [5, 6, 7, 8]
		var opts := ["wind", "fog"]
		if winter and absf(a.lat) > 38: opts.append_array(["snow", "snow", "fog"])
		if summer or absf(a.lat) < 25: opts.append_array(["storm", "storm"])
		if m in [9, 10]: opts.append_array(["fog", "storm"])
		var type: String = U.pick(opts)
		var sev := 1 if randf() < 0.6 else (2 if randf() < 0.75 else 3)
		s.weather.append({"iata": iata, "type": type, "sev": sev, "until": s.t + randi_range(2, 6 + sev * 3) * 60})
		if sev >= 2 and iata in pool:
			Game.news("%s %s w %s (%s)%s." % [WX[type].icon, WX[type].name, a.city, iata, " – lotnisko ZAMKNIĘTE" if sev == 3 else " – możliwe opóźnienia"], "bad" if sev == 3 else "info")

## Opóźnienie (min) z powodu pogody na lotnisku startu i celu; 0 = brak
func weather_delay(from: String, to: String) -> int:
	var delay := 0
	for iata in [from, to]:
		var w := weather_at(iata)
		if w.is_empty(): continue
		if w.sev == 3: delay = maxi(delay, int(w.until - Game.s.t) + randi_range(10, 40))
		elif w.sev == 2: delay = maxi(delay, randi_range(40, 150))
		elif randf() < 0.5: delay = maxi(delay, randi_range(15, 60))
	return delay
