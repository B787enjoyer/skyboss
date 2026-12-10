extends Node
## Autoload "Game": stan gry i cała symulacja (port js/game.js z wersji web).
## Stan `s` ma TEN SAM układ co w wersji przeglądarkowej, więc zapisy (także w chmurze)
## działają w obu wersjach.

signal changed                       # coś się zmieniło – odśwież UI (najwyżej raz na klatkę)
signal toast(msg: String, kind: String)
signal news_added(msg: String, kind: String)
signal day_passed(day: int)
signal departed(ac: Dictionary)
signal arrived(ac: Dictionary, profit: float)
signal awards(year: int, res: Array)
signal game_started
signal game_closed

const SAVE_VERSION := 5

var s: Dictionary = {}
var _dirty := false
var _cabin_ok: Dictionary = {}

var bal: Balance:
	get: return Data.bal

func has_game() -> bool:
	return not s.is_empty()

func _process(_d: float) -> void:
	if _dirty:
		_dirty = false
		changed.emit()

## Zaznacz, że stan się zmienił (UI odświeży się w następnej klatce)
func emit_change() -> void:
	if has_game(): update_coverage()
	_dirty = true

# ---------------------------------------------------------------- nowa gra
## cfg: {name, code, country, home, logo, primary, livery, mode}
func new_game(cfg: Dictionary) -> Dictionary:
	var livery: Dictionary = cfg.get("livery", {"pattern": "classic", "colors": [cfg.get("primary", "#1565c0"), "#90caf9", "#ffffff"]})
	s = {
		"version": SAVE_VERSION, "created": U.now_ms(), "tutorial": {"step": 0, "done": true},
		"airline": {"name": cfg.name, "code": cfg.code, "country": cfg.country, "home": cfg.home, "logo": cfg.logo,
			"color": cfg.get("primary", livery.colors[0]), "accent": livery.colors[1], "livery": livery, "mode": cfg.mode},
		"unlocks": {"palette": false},
		"reputation": bal.start_reputation, "weather": [], "hubData": {}, "ai": [], "aiRoutes": [],
		"staff": {"cabin": {"n": 0, "lvl": 0, "training": null}, "mech": {"n": 0, "lvl": 0, "training": null}},
		"achievements": {}, "awards": [], "awardLog": [],
		"cash": bal.start_cash, "t": 6 * 60, "speed": 1,
		"satisfaction": bal.start_satisfaction, "fuelPrice": bal.fuel_base,
		"hubs": [cfg.home], "fleet": [], "pilots": [], "routes": [], "pools": {},
		"ledger": {}, "history": [], "news": [], "effects": [],
		"stats": {"pax": 0, "cargo": 0, "flights": 0, "revenue": 0, "bestDay": 0, "timed": 0, "onTime": 0},
		"loan": 0, "regCounter": 0, "adminUnlocked": false,
	}
	Hubs.ensure(cfg.home)
	Rivals.init_world()
	news("Witamy w %s! Twoja baza: %s (%s). Na rynku działa już %d konkurencyjnych linii." % [cfg.name, Data.AP[cfg.home].city, cfg.home, s.ai.size()], "good")
	return s

func load_state(state: Dictionary) -> void:
	s = migrate(state)
	emit_change()

func close_game() -> void:
	s = {}
	game_closed.emit()

# ---------------------------------------------------------------- pomocnicze
var mode: String:
	get: return s.airline.mode

func unit() -> String:
	return "t" if mode == "cargo" else "pax"

func model(ac: Dictionary) -> AircraftType:
	return Data.AC.get(ac.model)

func route(id: Variant) -> Dictionary:
	if id == null: return {}
	for r in s.routes:
		if r.id == id: return r
	return {}

func aircraft(id: Variant) -> Dictionary:
	if id == null: return {}
	for a in s.fleet:
		if a.id == id: return a
	return {}

func pilot(id: Variant) -> Dictionary:
	for p in s.pilots:
		if p.id == id: return p
	return {}

func book(cat: String, amount: float) -> void:
	s.cash += amount
	s.ledger[cat] = s.ledger.get(cat, 0.0) + amount

func spend(cat: String, amount: float, what := "") -> bool:
	if s.cash < amount:
		say("Brak środków: %s kosztuje %s" % [what, U.money(amount)], "bad")
		Sfx.play("error")
		return false
	book(cat, -amount)
	return true

func say(msg: String, kind := "info") -> void:
	toast.emit(msg, kind)

func news(msg: String, kind := "info") -> void:
	s.news.push_front({"t": s.t, "msg": msg, "kind": kind})
	if s.news.size() > 60: s.news.resize(60)
	news_added.emit(msg, kind)

func dist(a: String, b: String) -> float:
	var A: Dictionary = Data.AP[a]
	var B: Dictionary = Data.AP[b]
	return U.dist(A.lat, A.lon, B.lat, B.lon)

func rank(p: Dictionary) -> Dictionary:
	var r: Dictionary = bal.ranks[0]
	for x in bal.ranks:
		if p.hours >= x.h: r = x
	return r

func pilot_salary(p: Dictionary) -> float:
	return bal.pilot_salary * rank(p).sal

func reg_prefix() -> String:
	return Data.REG_PREFIX.get(s.airline.country, s.airline.country + "-")

func next_reg() -> String:
	var n := int(s.regCounter)
	s.regCounter = n + 1
	const L := "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
	var pre := reg_prefix()
	if pre == "N": return "N" + str(100 + n) + String(s.airline.code).substr(0, 2).to_upper()
	return pre + L[(n / 676) % 26] + L[(n / 26) % 26] + L[n % 26]

func effect_mult(kind: String, ap: String) -> float:
	var m := 1.0
	for e in s.effects:
		if e.get("kind") != kind: continue
		if e.get("cc") and Data.AP[ap].cc != e.cc: continue
		if e.get("iata") and e.iata != ap: continue
		m *= float(e.get("mult", 1.0))
	return m

func strike_at(ap: String) -> bool:
	for e in s.effects:
		if e.get("kind") == "strike" and e.get("cc") == Data.AP[ap].cc: return true
	return false

# ---------------------------------------------------------------- ekonomia lotu
func dist_factor(d: float) -> float:
	if d < 100: return 0.5
	if d < 300: return 0.5 + 0.5 * (d - 100) / 200
	if d < 4000: return 1.0
	return maxf(0.6, 1 - (d - 4000) / 20000)

## Dzienny popyt w jedną stronę: {eco, bus, first, prem, total, share}
func daily_demand(from: String, to: String) -> Dictionary:
	var A: Dictionary = Data.AP[from]
	var B: Dictionary = Data.AP[to]
	var d := dist(from, to)
	var base: float = bal.demand_k * pow(A.size * B.size, bal.demand_exp) * dist_factor(d)
	if A.cc != B.cc: base *= 1.1
	if mode == "cargo": base *= bal.cargo_demand_factor
	base *= effect_mult("demand", from) * effect_mult("demand", to)
	base *= World.route_season(from, to)
	base *= Hubs.demand_mult(from) * Hubs.demand_mult(to)
	if mode == "cargo":
		var share: float = (A.premShare + B.premShare) / 2.0
		return {"eco": base * (1 - share), "bus": base * share, "first": 0.0, "prem": base * share, "total": base, "share": share}
	var pm := effect_mult("prem", from) * effect_mult("prem", to) * Hubs.prem_mult(from) * Hubs.prem_mult(to)
	var j := minf(0.45, (A.jShare + B.jShare) / 2.0 * pm)
	var f := minf(0.2, (A.fShare + B.fShare) / 2.0 * pm)
	return {"eco": base * (1 - j - f), "bus": base * j, "first": base * f, "prem": base * (j + f), "total": base, "share": j + f}

## cls: "y" | "j" | "f"  (cargo: "y" = standard, "j" = ekspres)
func fare(d: float, cls := "y") -> float:
	if mode == "cargo": return (bal.cargo_base + bal.cargo_per_km * d) * (bal.express_mult if cls != "y" else 1.0)
	var m := 1.0
	if cls == "f": m = bal.f_fare
	elif cls == "j": m = bal.j_fare
	return (bal.fare_base + bal.fare_per_km * d) * m

# ---------------------------------------------------------------- kabina
func default_cabin(m: AircraftType) -> Dictionary:
	if m.type == "cargo": return {"j": 0, "f": 0}
	if m.is_wide(): return {"j": floori(m.cap * 0.1), "f": floori(m.cap * 0.02) if m.cap >= 350 else 0}
	if m.cap >= 120: return {"j": floori(m.cap * 0.06), "f": 0}
	return {"j": 0, "f": 0}

func cabin_seats(ac: Dictionary, cab: Variant = null) -> Dictionary:
	if cab == null: cab = ac.cabin
	var m := model(ac)
	if m.type == "cargo": return {"y": m.cap, "j": 0, "f": 0, "total": m.cap}
	var j := int(cab.j); var f := int(cab.f)
	var y := maxi(0, floori(m.cap - j * bal.space_j - f * bal.space_f))
	return {"y": y, "j": j, "f": f, "total": y + j + f}

func seats_total(ac: Dictionary) -> float:
	return cabin_seats(ac).total

func max_j(m: AircraftType, f := 0) -> int:
	return floori((m.cap - f * bal.space_f) / bal.space_j)

func demand_mult(r: Variant) -> float:
	var rsat: float = r.sat if r else s.satisfaction
	var sat: float = 0.5 * s.satisfaction + 0.25 * rsat + 0.25 * s.reputation
	var sat_mult := 0.35 + sat / 100.0 * 1.3
	var price_mult := pow(r.price, -1.8) if r else 1.0
	return sat_mult * price_mult

func crew_bonus(ac: Dictionary) -> Dictionary:
	var ps: Array = []
	for id in ac.pilots:
		var p := pilot(id)
		if not p.is_empty(): ps.append(p)
	if ps.is_empty(): return {"earn": 0.0, "speed": 0.0, "service": 0.0}
	var avg := func(k: String) -> float:
		var t := 0.0
		for p in ps: t += p.skills[k]
		return t / ps.size()
	var rank_b := 0.0
	for p in ps: rank_b += rank(p).bonus
	rank_b /= ps.size()
	return {"earn": avg.call("earn") * bal.skill_earn + rank_b, "speed": avg.call("speed") * bal.skill_speed, "service": avg.call("service") * bal.skill_service}

func flight_minutes(ac: Dictionary, d: float) -> float:
	var m := model(ac)
	var b := crew_bonus(ac)
	return d / (m.speed * (1 + b.speed)) * 60 + bal.taxi_min

## Szacunek jednego lotu (do podglądu w UI)
func estimate_leg(model_id: String, from: String, to: String, price_mult := 1.0) -> Dictionary:
	var m: AircraftType = Data.AC[model_id]
	var d := dist(from, to)
	var dem := daily_demand(from, to)
	var fake := {"from": from, "to": to, "price": price_mult, "sat": s.satisfaction, "dist": d}
	var hours := (d / m.speed * 60 + bal.taxi_min) / 60.0
	var legs_per_dir := 1440.0 / (hours * 60 + bal.turnaround_min) / 2.0
	var share := Rivals.share(fake, legs_per_dir * m.cap)
	var avail: float = dem.total * share * demand_mult(fake) / maxf(1, legs_per_dir)
	var load := minf(m.cap, avail)
	var sh: float = dem.share
	var prem_fare: float = fare(d, "j") if mode == "cargo" else (dem.bus * fare(d, "j") + dem.first * fare(d, "f")) / maxf(1e-9, dem.prem)
	var rev := load * ((1 - sh) * fare(d, "y") + sh * prem_fare) * price_mult
	var cost := leg_cost(m, d, hours, load, Data.AP[to])
	var E := bal.econ
	return {"d": d, "hours": hours, "load": load, "lf": load / m.cap, "share": share, "rev": rev * E, "cost": cost.total * E, "profit": (rev - cost.total) * E, "inRange": d <= m.range_km}

func leg_cost(m: AircraftType, d: float, hours: float, load: float, dest: Dictionary) -> Dictionary:
	var fuel: float = (m.burn * d + m.burn * m.speed * bal.taxi_min / 60.0) * s.fuelPrice
	var cap_eq := m.cap * 10 if m.type == "cargo" else m.cap
	var landing: float = (50 + cap_eq * 2.5) * dest.feeMult
	var handling: float = (20.0 if m.type == "cargo" else 4.0) * load * dest.feeMult
	var maint := m.maint * hours
	return {"fuel": fuel, "landing": landing, "handling": handling, "maint": maint, "total": fuel + landing + handling + maint}

# ---------------------------------------------------------------- pętla symulacji
func advance(minutes: float) -> void:
	while minutes > 0:
		var step := minf(minutes, 5)
		var before: float = s.t
		s.t += step
		minutes -= step
		if floori(before / 1440) != floori(s.t / 1440): end_of_day(floori(before / 1440))
		if floori(before / 60) != floori(s.t / 60):
			World.tick_weather()
			Hubs.tick()
		update_coverage()
		for ac in s.fleet.duplicate(): update_aircraft(ac)
		update_pilots()
		update_staff_training()

func update_pilots() -> void:
	for p in s.pilots:
		if p.training and s.t >= p.training.until:
			var k: String = p.training.skill
			p.skills[k] = int(p.skills[k]) + 1
			p.training = null
			news("🎓 %s ukończył(a) szkolenie: %s → poziom %d" % [p.name, Data.SKILL_NAMES[k], p.skills[k]], "good")
			Sfx.play("levelup", 0.7)
			emit_change()

func crew_ready(ac: Dictionary) -> bool:
	var n := 0
	for id in ac.pilots:
		var p := pilot(id)
		if not p.is_empty() and not p.training: n += 1
	return n >= model(ac).crew

## Powód uziemienia albo "" gdy samolot może latać
func why_grounded(ac: Dictionary) -> String:
	var m := model(ac)
	if ac.status == "maint": return "W serwisie"
	if ac.status == "broken": return "Awaria"
	if ac.hold: return "Uziemiony (decyzja zarządu)"
	if not ac.routeId: return "Brak trasy"
	if ac.pilots.size() < m.crew: return "Brak pilotów (%d/%d)" % [ac.pilots.size(), m.crew]
	if not crew_ready(ac): return "Pilot na szkoleniu"
	if not _cabin_ok.has(ac.id): return "Brak załogi kabinowej (potrzeba %d)" % cabin_need(ac)
	if ac.at and strike_at(ac.at): return "Strajk na lotnisku"
	return ""

func update_aircraft(ac: Dictionary) -> void:
	var t: float = s.t
	if ac.status == "flying":
		if t >= ac.arrT: arrive(ac)
		return
	if ac.status == "maint" or ac.status == "broken":
		if t >= ac.readyT:
			ac.status = "ground"; ac.readyT = t
			if ac.get("maintKind") == "cabin": news("💺 %s: przebudowa kabiny zakończona." % ac.reg)
			else:
				ac.condition = 100
				news("🔧 %s wrócił z serwisu (stan 100%%)." % ac.reg)
			ac.maintKind = null
			emit_change()
		return
	# na ziemi
	if t < ac.readyT: return
	if process_pending(ac): return
	if ac.autoMaint and ac.condition < ac.maintAt:
		var at_hub := is_hub(ac.at)
		if at_hub or ac.condition < bal.auto_maint_away_below:
			service(ac, true)
			return
		if not ac.pending.any(func(x): return x.kind == "maint"):
			ac.pending.append({"kind": "maint", "where": "hub", "auto": true})
			news("🗓️ %s: serwis zaplanowany w najbliższym hubie (stan %d%%)." % [ac.reg, roundi(ac.condition)])
	if ac.hold: return
	if not ac.routeId and ac.pending.any(func(x): return x.get("where") == "hub") and not is_hub(ac.at):
		ferry_to_hub(ac)
		return
	if why_grounded(ac) != "": return
	var r := route(ac.routeId)
	if r.is_empty():
		ac.routeId = null
		return
	var dest: String
	var ferry := false
	if ac.at == r.from: dest = r.to
	elif ac.at == r.to: dest = r.from
	else:
		dest = r.from
		ferry = true
	# pogoda i drobne usterki – opóźnienie odlotu (losowane raz na postój)
	if ac.get("delayChecked") != ac.readyT:
		var dl := World.weather_delay(ac.at, dest)
		var why := "pogoda"
		if dl == 0 and ac.condition < 55 and randf() < (55 - ac.condition) / 200.0 * mech_factor().breakdown:
			dl = randi_range(20, 75); why = "usterka techniczna"
		var cong := Hubs.congestion(ac.at)
		if dl == 0 and cong > 0 and randf() < 0.25 + cong * 0.6:
			dl = randi_range(15, 50); why = "brak wolnych gate'ów w hubie"
		if dl > 0:
			ac.wxDelay = float(ac.get("wxDelay", 0)) + dl
			ac.delayWhy = why
			ac.readyT = t + dl
			ac.delayChecked = ac.readyT
			return
		ac.delayChecked = ac.readyT
	depart(ac, r, dest, ferry)

func depart(ac: Dictionary, r: Dictionary, dest: String, ferry: bool) -> void:
	var m := model(ac)
	var t: float = s.t
	var from: String = ac.at
	var d := dist(from, dest)
	if d > m.range_km and not ferry:
		ac.routeId = null
		news("⚠️ %s: trasa %s–%s poza zasięgiem samolotu." % [ac.reg, from, dest], "bad")
		return
	# awaria przy starcie
	if ac.condition < bal.breakdown_below and randf() < (bal.breakdown_below - ac.condition) / 150.0 * mech_factor().breakdown:
		ac.status = "broken"; ac.readyT = t + 24 * 60
		var cost: float = m.price * bal.maint_cost * (100 - ac.condition) * 2
		book("serwis", -cost)
		s.satisfaction = clampf(s.satisfaction - 2, 0, 100)
		s.reputation = clampf(s.reputation - 1.5, 0, 100)
		news("💥 Awaria %s w %s! Naprawa %s, samolot uziemiony na 24 h. Klienci niezadowoleni." % [ac.reg, from, U.money(cost)], "bad")
		Sfx.play("error")
		emit_change()
		return
	var Y := 0.0; var J := 0.0; var F := 0.0; var down := 0.0
	if not ferry:
		var key := from + ">" + dest
		var dem := daily_demand(from, dest)
		var share := Rivals.share(r)
		var pool: Dictionary = s.pools.get(key, {})
		if pool.is_empty():
			pool = {"eco": dem.eco * share * 0.25, "bus": dem.bus * share * 0.25, "first": dem.first * share * 0.25, "t": t}
			s.pools[key] = pool
		var dt_days: float = (t - pool.t) / 1440.0
		pool.t = t
		for c in ["eco", "bus", "first"]:
			pool[c] = minf(dem[c] * share * 1.5, float(pool.get(c, 0)) + dem[c] * share * dt_days)
		var mult := demand_mult(r)
		var wY: float = pool.eco * mult
		var wJ: float = pool.bus * mult
		var wF: float = pool.first * mult
		if mode == "cargo":
			J = minf(m.cap, wJ); Y = minf(m.cap - J, wY)
			J = roundf(J * 10) / 10.0; Y = roundf(Y * 10) / 10.0
			pool.bus = maxf(0, pool.bus - J / mult); pool.eco = maxf(0, pool.eco - Y / mult)
		else:
			var seats := cabin_seats(ac)
			F = floorf(minf(seats.f, wF)); var rem_f := wF - F
			J = floorf(minf(seats.j, wJ)); var rem_j := wJ - J
			var dF := floorf(minf(rem_f * 0.5, seats.j - J)); J += dF
			Y = floorf(minf(seats.y, wY))
			var dJ := floorf(minf(rem_j * 0.4, seats.y - Y)); Y += dJ
			down = dF + dJ
			pool.first = maxf(0, pool.first - (F + dF) / mult)
			pool.bus = maxf(0, pool.bus - (J - dF + dJ) / mult)
			pool.eco = maxf(0, pool.eco - (Y - dJ) / mult)
	var dur := flight_minutes(ac, d)
	ac.status = "flying"; ac.from = from; ac.to = dest; ac.at = null
	ac.depT = t; ac.arrT = t + dur
	ac.leg = {"eco": Y, "prem": J + F, "y": Y, "j": J, "f": F, "down": down, "d": d, "dur": dur, "ferry": ferry,
		"routeId": r.id if not r.is_empty() else null, "fuelPrice": s.fuelPrice * Hubs.fuel_mult(from),
		"delay": float(ac.get("wxDelay", 0)), "delayWhy": ac.get("delayWhy")}
	ac.wxDelay = 0; ac.delayWhy = null
	if s.speed <= 1: Sfx.play("takeoff", 0.25, 1500)
	departed.emit(ac)

func arrive(ac: Dictionary) -> void:
	var m := model(ac)
	var L: Dictionary = ac.leg
	var dest: Dictionary = Data.AP[ac.to]
	var r := route(L.routeId)
	var hours: float = L.dur / 60.0
	var load: float = L.eco + L.prem
	var b := crew_bonus(ac)
	var price: float = r.price if not r.is_empty() else 1.0
	var rev := 0.0
	var cab: Dictionary = s.staff.cabin
	if not L.ferry:
		if mode == "cargo": rev = (L.eco * fare(L.d, "y") + L.prem * fare(L.d, "j")) * price * (1 + b.earn)
		else: rev = (float(L.get("y", L.eco)) * fare(L.d, "y") + float(L.get("j", L.prem)) * fare(L.d, "j") + float(L.get("f", 0)) * fare(L.d, "f")) * price * (1 + b.earn + cab.lvl * bal.cabin_sales)
		rev *= Hubs.rev_mult(ac.from) * Hubs.rev_mult(ac.to)
	var fp: float = s.fuelPrice
	s.fuelPrice = L.fuelPrice
	var c := leg_cost(m, L.d, hours, load, dest)
	s.fuelPrice = fp
	var E := bal.econ
	book("cargo" if mode == "cargo" else "bilety", rev * E)
	book("paliwo", -c.fuel * E)
	book("opłaty lotniskowe", -c.landing * E)
	book("obsługa naziemna", -c.handling * E)
	book("serwis", -c.maint * E * mech_factor().cost)
	var extra := 0.0
	var cat := int(ac.get("catering", 1))
	if mode == "pax" and not L.ferry:
		var cat_cost := load * bal.catering_cost[clampi(cat, 0, 2)]
		var wifi_cost := bal.wifi_cost_hour * hours if ac.wifi else 0.0
		if cat_cost: book("catering", -cat_cost * E)
		if wifi_cost: book("wi-fi", -wifi_cost * E)
		extra += cat_cost + wifi_cost
	if L.delay > bal.comp_delay_min and not L.ferry and rev > 0:
		var comp := load * fare(L.d, "y") * bal.comp_ratio
		book("odszkodowania", -comp * E)
		extra += comp
	var profit: float = (rev - c.total - extra) * E
	if not L.ferry:
		s.stats.timed += 1
		if L.delay <= 15: s.stats.onTime += 1
		# zadowolenie
		var lf := load / m.cap
		var prem_share: float = L.prem / load if load > 0 else 0.0
		var score: float = 52 + m.comfort * 5 + b.service + (ac.condition - 70) * 0.25 - (price - 1) * 60
		score -= minf(25, L.delay / 60.0 * 8)
		if mode == "pax":
			score += cab.lvl * bal.cabin_skill_sat
			score += (-5.0 if hours > 2 else 0.0) if cat == 0 else (2.0 if cat == 1 else 5.0)
			score += (5.0 if hours > 3 else 2.0) if ac.wifi else (-2.0 if hours > 4 else 0.0)
			if load > 0: score -= float(L.get("down", 0)) / load * 25
			if lf > 0.97: score -= 3
			if prem_share > 0.08 and (m.comfort < 3 or cat < 2): score -= 12 * prem_share
		if hours > 6 and m.comfort < 4: score -= 5
		score += Hubs.sat_bonus(ac.from, prem_share) + Hubs.sat_bonus(ac.to, prem_share)
		score = clampf(score + U.rand(-4, 4), 0, 100)
		s.satisfaction = clampf(s.satisfaction * 0.97 + score * 0.03, 0, 100)
		if not r.is_empty(): r.sat = clampf(r.sat * 0.85 + score * 0.15, 0, 100)
		ac.lastScore = score
	# statystyki
	ac.condition = maxf(0, ac.condition - (0.35 + 0.25 * hours) * U.rand(0.8, 1.2) * mech_factor().wear)
	ac.hours += hours
	ac.stats.legs += 1; ac.stats.load += load; ac.stats.rev += rev * E; ac.stats.profit += profit
	ac.lastLeg = {"from": ac.from, "to": ac.to, "load": load, "cap": seats_total(ac), "rev": rev * E, "profit": profit, "ferry": L.ferry, "delay": L.delay, "y": L.y, "j": L.j, "f": L.f}
	if not r.is_empty():
		r.stats.legs += 1; r.stats.load += load; r.stats.rev += rev * E; r.stats.profit += profit
	for id in ac.pilots:
		var p := pilot(id)
		if p.is_empty(): continue
		var rk: String = rank(p).name
		p.hours += hours
		if rank(p).name != rk: news("⭐ %s awansował(a): %s!" % [p.name, rank(p).name], "good")
	s.stats.flights += 1
	if mode == "cargo": s.stats.cargo += load
	else: s.stats.pax += load
	s.stats.revenue += rev * E
	ac.status = "ground"; ac.at = ac.to; ac.readyT = s.t + bal.turnaround_min * Hubs.turn_mult(ac.to)
	ac.leg = null
	if s.speed <= 1:
		Sfx.play("landing", 0.2, 1500)
		if not L.ferry and rev > 0: Sfx.play("cash", 0.25, 400)
	arrived.emit(ac, profit)

# ---------------------------------------------------------------- koniec dnia
func end_of_day(day_idx: int) -> void:
	var sal := 0.0
	for p in s.pilots: sal += pilot_salary(p)
	if sal: book("pensje", -sal)
	var staff_sal: float = s.staff.cabin.n * bal.cabin_salary + s.staff.mech.n * bal.mech_salary
	if staff_sal: book("pensje", -staff_sal)
	var lease := 0.0
	for a in s.fleet:
		if a.leased: lease += a.leaseDaily
	if lease: book("leasing", -lease)
	if s.loan > 0: book("odsetki", -s.loan * bal.loan_rate_daily)
	var income := 0.0; var expense := 0.0; var op := 0.0
	for k in s.ledger:
		var v: float = s.ledger[k]
		if v > 0: income += v
		else: expense += v
		if not k in Data.CAPITAL_CATS: op += v
	s.history.append({"day": day_idx + 1, "income": income, "expense": expense, "profit": income + expense, "op": op, "cash": s.cash, "sat": s.satisfaction, "ledger": s.ledger.duplicate()})
	if s.history.size() > 120: s.history.pop_front()
	if op > s.stats.bestDay: s.stats.bestDay = op
	s.ledger = {}
	s.fuelPrice = clampf(s.fuelPrice * (1 + U.rand(-0.04, 0.04)) + (bal.fuel_base - s.fuelPrice) * 0.05, 0.5, 1.6)
	s.effects = s.effects.filter(func(e): return e.until > s.t)
	Events.daily()
	Hubs.daily()
	Rivals.daily()
	Rivals.update_reputation()
	Rivals.check_achievements()
	var day := day_idx + 1
	if day % bal.days_per_month == 0:
		var mi := World.month_idx(s.t + 1)
		var tips := {5: " Zaczyna się sezon wakacyjny – lotniska plażowe pękają w szwach!", 11: " Święta – więcej podróży do miast i w góry.", 0: " Sezon narciarski w pełni.", 9: " Po wakacjach ruch turystyczny słabnie."}
		var tip: String = " Szczyt przedświąteczny w cargo!" if mode == "cargo" and mi >= 10 else tips.get(mi, "")
		news("📅 Nowy miesiąc: %s.%s" % [Data.MONTHS[mi], tip])
	if day % (bal.days_per_month * 12) == 0: Rivals.year_end(World.year(s.t - 10))
	if s.cash < 0: news("⚠️ Ujemne saldo! Weź kredyt lub sprzedaj samolot.", "bad")
	day_passed.emit(day)
	emit_change()

# ---------------------------------------------------------------- akcje gracza
func buy_aircraft(model_id: String, leased := false, free := false) -> Dictionary:
	var m: AircraftType = Data.AC[model_id]
	var cost := 0.0 if free else (m.price * bal.lease_deposit if leased else m.price)
	if not spend("leasing" if leased else "zakupy", cost, m.name): return {}
	var ac := {
		"id": U.uid("ac"), "model": model_id, "reg": next_reg(), "leased": leased, "leaseDaily": m.price * bal.lease_daily if leased else 0.0,
		"condition": 100.0, "hours": 0.0, "routeId": null, "status": "ground", "at": s.hubs[0], "readyT": s.t,
		"pilots": [], "autoMaint": true, "maintAt": 40, "hold": false, "pending": [], "cabin": default_cabin(m),
		"catering": 0 if m.type == "cargo" else 1, "wifi": false, "stats": {"legs": 0, "load": 0.0, "rev": 0.0, "profit": 0.0}, "bought": s.t, "paid": cost,
	}
	s.fleet.append(ac)
	news("✈️ Nowy samolot: %s (%s)%s." % [m.name, ac.reg, " – leasing" if leased else ""], "good")
	Sfx.play("purchase")
	emit_change()
	return ac

func sell_value(ac: Dictionary) -> float:
	if ac.leased: return 0.0
	return model(ac).price * bal.sell_ratio * (0.5 + ac.condition / 200.0)

func rename(new_name: String, code: String) -> bool:
	new_name = new_name.strip_edges().substr(0, 28)
	var rx := RegEx.create_from_string("[^A-Z0-9]")
	code = rx.sub(code.strip_edges().to_upper(), "", true).substr(0, 3)
	if new_name.length() < 2 or code.length() < 2:
		say("Podaj nazwę (min. 2 znaki) i kod (2–3 znaki).", "bad")
		return false
	if new_name == s.airline.name and code == s.airline.code: return true
	if not spend("zakupy", bal.rebrand_cost, "Zmiana nazwy"): return false
	var old: String = s.airline.name
	s.airline.name = new_name; s.airline.code = code
	news("🪧 %s zmienia nazwę na %s (%s)." % [old, new_name, code], "good")
	emit_change()
	return true

func unlock_palette() -> bool:
	if s.unlocks.get("palette", false): return true
	if not spend("zakupy", bal.palette_unlock, "Pełna paleta kolorów"): return false
	s.unlocks.palette = true
	say("🔓 Odblokowano pełną paletę kolorów!", "good")
	Sfx.play("levelup")
	emit_change()
	return true

func sell_aircraft(ac: Dictionary) -> void:
	if ac.status == "flying":
		say("Samolot jest w powietrzu – poczekaj aż wyląduje.", "bad")
		return
	var v := sell_value(ac)
	if v: book("sprzedaż", v)
	for id in ac.pilots:
		var p := pilot(id)
		if not p.is_empty(): p.aircraftId = null
	s.fleet.erase(ac)
	news(("↩️ Zwrócono leasingowany %s." % ac.reg) if ac.leased else ("💵 Sprzedano %s za %s." % [ac.reg, U.money(v)]))
	Sfx.play("cash")
	emit_change()

func is_hub(iata: Variant) -> bool:
	return iata != null and iata in s.hubs

func next_port(ac: Dictionary) -> String:
	return ac.to if ac.status == "flying" else ac.at

func service_cost(ac: Dictionary, at_hub: bool) -> float:
	var np := next_port(ac)
	var mult: float = mech_factor().cost * Hubs.mro(np if is_hub(np) else s.hubs[0]).cost if at_hub else bal.away_service_mult
	return model(ac).price * bal.maint_cost * (100 - ac.condition) * mult

## Zlecenie: kind = maint | hold | train | cabin ; where = next | hub
func order(ac: Dictionary, item: Dictionary) -> void:
	ac.pending = ac.pending.filter(func(x): return not (x.kind == item.kind and (item.kind != "train" or x.get("pilotId") == item.get("pilotId"))))
	ac.pending.append(item)
	if ac.status == "ground": process_pending(ac)
	else: say(("%s: zaplanowano w hubie." % ac.reg) if item.get("where") == "hub" else ("%s: zaplanowano po lądowaniu w %s." % [ac.reg, next_port(ac)]))
	emit_change()

func cancel_order(ac: Dictionary, item: Dictionary) -> void:
	ac.pending.erase(item)
	emit_change()

## Wykonuje zlecenia możliwe tutaj; zwraca true, jeśli samolot ma zostać na ziemi
func process_pending(ac: Dictionary) -> bool:
	if ac.pending.is_empty() or ac.status != "ground": return false
	var at_hub := is_hub(ac.at)
	for it in ac.pending.duplicate():
		if it.get("where") == "hub" and not at_hub: continue
		ac.pending.erase(it)
		match it.kind:
			"hold":
				ac.hold = true
				news("⛔ %s uziemiony w %s." % [ac.reg, ac.at])
			"train":
				var p := pilot(it.pilotId)
				if not p.is_empty() and p.aircraftId == ac.id: start_training(p, it.skill, at_hub)
			"maint":
				service(ac, bool(it.get("auto", false)))
				if ac.status == "maint":
					emit_change()
					return true
			"cabin":
				apply_cabin(ac, it.cabin, it.wifi, at_hub)
				if ac.status == "maint":
					emit_change()
					return true
	emit_change()
	return ac.hold or ac.status != "ground"

func ferry_to_hub(ac: Dictionary) -> void:
	var m := model(ac)
	var best := ""
	var best_d := INF
	for h in s.hubs:
		var d := dist(ac.at, h)
		if d <= m.range_km and d < best_d:
			best = h; best_d = d
	if best == "":
		ac.pending = ac.pending.filter(func(x): return x.get("where") != "hub")
		news("⚠️ %s: żaden hub nie jest w zasięgu – zlecenie anulowane." % ac.reg, "bad")
		return
	var why := why_grounded(ac)
	if why != "" and why != "Brak trasy": return
	depart(ac, {}, best, true)

func service(ac: Dictionary, auto := false) -> void:
	if ac.status in ["flying", "maint", "broken"]: return
	var at_hub := is_hub(ac.at)
	var cost := service_cost(ac, at_hub)
	if not spend("serwis", cost, "Serwis"): return
	ac.status = "maint"; ac.maintKind = "service"
	ac.readyT = s.t + (6 * 60 + (100 - ac.condition) * 6) * mech_factor().time * (Hubs.mro(ac.at).time if at_hub else 1.0)
	if not at_hub: ac.readyT += 4 * 60
	if not auto: say("%s w serwisie w %s (%s%s)" % [ac.reg, ac.at, U.money(cost), "" if at_hub else ", poza hubem"])
	else: news("🔧 Automatyczny serwis %s w %s (%s)." % [ac.reg, ac.at, U.money(cost)])
	emit_change()

func cabin_change_cost(ac: Dictionary, cab: Dictionary, wifi: bool, at_hub: bool) -> float:
	var changed_seats := absi(int(cab.j) - int(ac.cabin.j)) + absi(int(cab.f) - int(ac.cabin.f))
	var c := changed_seats * bal.cabin_seat_cost
	if wifi and not ac.wifi: c += bal.wifi_install_base + seats_total(ac) * bal.wifi_install_seat
	return c * (1.0 if at_hub else bal.away_service_mult)

func apply_cabin(ac: Dictionary, cab: Dictionary, wifi: bool, at_hub: bool) -> void:
	var cost := cabin_change_cost(ac, cab, wifi, at_hub)
	if not spend("zakupy", cost, "Przebudowa kabiny"): return
	var big: bool = absi(int(cab.j) - int(ac.cabin.j)) + absi(int(cab.f) - int(ac.cabin.f)) > 0 or (wifi and not ac.wifi)
	ac.cabin = {"j": int(cab.j), "f": int(cab.f)}
	ac.wifi = wifi
	if big:
		ac.status = "maint"; ac.maintKind = "cabin"
		ac.readyT = s.t + bal.cabin_refit_hours * 60 * (1.0 if at_hub else 1.5)
	var cs := cabin_seats(ac)
	news("💺 %s: nowa kabina %s%dJ / %dY%s (%s)." % [ac.reg, ("%dF / " % cs.f) if cs.f else "", cs.j, cs.y, " + Wi‑Fi" if ac.wifi else "", U.money(cost)])
	emit_change()

# ---------------------------------------------------------------- załoga kabinowa i mechanicy
func cabin_need(ac: Dictionary) -> int:
	return 0 if model(ac).type == "cargo" else ceili(seats_total(ac) / 50.0)

func cabin_required() -> int:
	var n := 0
	for ac in s.fleet: n += cabin_need(ac)
	return n

func mech_required() -> int:
	var n := 0
	for ac in s.fleet: n += 2 if model(ac).is_wide() else 1
	return n

func update_coverage() -> void:
	var left := int(s.staff.cabin.n)
	_cabin_ok.clear()
	for ac in s.fleet:
		var need := cabin_need(ac)
		if need <= left:
			left -= need
			_cabin_ok[ac.id] = true

func mech_factor() -> Dictionary:
	var st: Dictionary = s.staff.mech
	var req := maxi(1, mech_required())
	var c := minf(1.25, st.n / float(req))
	var lvl: float = st.lvl
	return {"cover": st.n / float(req), "wear": 1.35 - 0.35 * minf(c, 1) - 0.04 * lvl,
		"time": (1.0 if c >= 1 else 1 + (1 - c) * 0.8) * (1 - 0.05 * lvl), "cost": 1 - 0.04 * lvl,
		"breakdown": (1.8 if c < 0.5 else 1.0) * (1 - 0.1 * lvl)}

func hire_staff(kind: String, n: int, free := false) -> void:
	if n <= 0: return
	var cost := n * (bal.cabin_hire if kind == "cabin" else bal.mech_hire)
	if not free and not spend("pensje", cost, "Zatrudnienie"): return
	s.staff[kind].n += n
	Sfx.play("purchase", 0.5)
	emit_change()

func fire_staff(kind: String, n: int) -> void:
	var st: Dictionary = s.staff[kind]
	st.n = maxi(0, int(st.n) - n)
	emit_change()

func staff_train_cost(kind: String) -> float:
	var st: Dictionary = s.staff[kind]
	return maxf(1, st.n) * (bal.cabin_train if kind == "cabin" else bal.mech_train) * pow(st.lvl + 1, 1.4)

func train_staff(kind: String) -> void:
	var st: Dictionary = s.staff[kind]
	if st.training or st.lvl >= bal.skill_max or not st.n: return
	if not spend("szkolenia", staff_train_cost(kind), "Szkolenie zespołu"): return
	st.training = {"until": s.t + (st.lvl + 1) * 24 * 60}
	news("🎓 %s rozpoczynają szkolenie na poziom %d." % ["Załoga kabinowa" if kind == "cabin" else "Mechanicy", st.lvl + 1])
	emit_change()

func update_staff_training() -> void:
	for kind in ["cabin", "mech"]:
		var st: Dictionary = s.staff[kind]
		if st.training and s.t >= st.training.until:
			st.lvl = int(st.lvl) + 1
			st.training = null
			news("🎓 %s: szkolenie ukończone – poziom %d!" % ["Załoga kabinowa" if kind == "cabin" else "Mechanicy", st.lvl], "good")
			Sfx.play("levelup", 0.6)
			emit_change()

# ---------------------------------------------------------------- piloci
func hire_pilot(free := false) -> Dictionary:
	if not free and not spend("pensje", bal.pilot_hire, "Zatrudnienie pilota"): return {}
	var p := {"id": U.uid("pl"), "name": U.pick(Data.FIRST) + " " + U.pick(Data.LAST), "skills": {"earn": 0, "speed": 0, "service": 0},
		"hours": 0.0, "training": null, "aircraftId": null, "hired": s.t, "avatar": randi_range(0, 5)}
	s.pilots.append(p)
	Sfx.play("purchase", 0.6)
	emit_change()
	return p

func fire_pilot(p: Dictionary) -> void:
	if p.aircraftId: unassign_pilot(p)
	s.pilots.erase(p)
	emit_change()

func train_cost(p: Dictionary, skill: String) -> float:
	return bal.train_base * pow(p.skills[skill] + 1, bal.train_exp)

## Gdzie jest pilot: lotnisko lub "" (w powietrzu)
func pilot_place(p: Dictionary) -> String:
	var ac := aircraft(p.aircraftId)
	if ac.is_empty(): return s.hubs[0]
	return "" if ac.status == "flying" else ac.at

func train(p: Dictionary, skill: String, where := "next") -> void:
	if p.training: return
	if p.skills[skill] >= bal.skill_max:
		say("Maksymalny poziom!", "bad")
		return
	var ac := aircraft(p.aircraftId)
	if ac.is_empty():
		start_training(p, skill, true)
		return
	order(ac, {"kind": "train", "pilotId": p.id, "skill": skill, "where": where})

func start_training(p: Dictionary, skill: String, at_hub: bool) -> void:
	var c := train_cost(p, skill) * (1.0 if at_hub else bal.away_train_mult)
	if not spend("szkolenia", c, "Szkolenie"): return
	p.training = {"skill": skill, "until": s.t + (p.skills[skill] + 1) * bal.train_hours_per_lvl * 60}
	news("🎓 %s rozpoczyna szkolenie: %s (%s%s)." % [p.name, Data.SKILL_NAMES[skill], U.money(c), "" if at_hub else ", poza hubem"])
	emit_change()

func assign_pilot(p: Dictionary, ac: Dictionary) -> void:
	if p.aircraftId: unassign_pilot(p)
	if ac.pilots.size() >= model(ac).crew + 1:
		say("%s ma już pełną załogę (+1 rezerwowy)." % ac.reg, "bad")
		return
	ac.pilots.append(p.id)
	p.aircraftId = ac.id
	emit_change()

func unassign_pilot(p: Dictionary) -> void:
	var ac := aircraft(p.aircraftId)
	if not ac.is_empty(): ac.pilots.erase(p.id)
	p.aircraftId = null
	emit_change()

func auto_assign() -> void:
	var n := 0
	for ac in s.fleet:
		var m := model(ac)
		while ac.pilots.size() < m.crew:
			var free: Dictionary = {}
			for p in s.pilots:
				if not p.aircraftId:
					free = p
					break
			if free.is_empty(): break
			ac.pilots.append(free.id)
			free.aircraftId = ac.id
			n += 1
	say(("Przydzielono %d pilotów." % n) if n else "Brak wolnych pilotów do przydzielenia.", "good" if n else "bad")
	emit_change()

# ---------------------------------------------------------------- bazy i trasy
func hub_cost(iata: String) -> float:
	var a: Dictionary = Data.AP[iata]
	return bal.hub_cost_per_size * a.size * (1.6 if a.premium else 1.0)

func open_hub(iata: String) -> void:
	if iata in s.hubs: return
	if not spend("zakupy", hub_cost(iata), "Nowa baza"): return
	s.hubs.append(iata)
	Hubs.ensure(iata)
	news("🏢 Otwarto nową bazę: %s (%s)!" % [Data.AP[iata].city, iata], "good")
	Sfx.play("purchase")
	emit_change()

func route_cost(to: String) -> float:
	var a: Dictionary = Data.AP[to]
	return bal.route_open_per_size * a.size * (1.5 if a.premium else 1.0)

func find_route(a: String, b: String) -> Dictionary:
	for r in s.routes:
		if (r.from == a and r.to == b) or (r.from == b and r.to == a): return r
	return {}

func create_route(from: String, to: String) -> Dictionary:
	if from == to: return {}
	if not from in s.hubs:
		say("Trasa musi zaczynać się w Twojej bazie (hubie).", "bad")
		return {}
	var ex := find_route(from, to)
	if not ex.is_empty():
		say("Ta trasa już istnieje.", "bad")
		return ex
	if not spend("opłaty lotniskowe", route_cost(to), "Otwarcie trasy"): return {}
	var r := {"id": U.uid("rt"), "from": from, "to": to, "dist": dist(from, to), "price": 1.0, "sat": s.satisfaction, "created": s.t,
		"stats": {"legs": 0, "load": 0.0, "rev": 0.0, "profit": 0.0}}
	s.routes.append(r)
	news("🛫 Nowa trasa: %s ⇄ %s (%s km)." % [from, to, U.num(r.dist)], "good")
	Sfx.play("purchase", 0.7)
	emit_change()
	return r

func delete_route(r: Dictionary) -> void:
	for ac in s.fleet:
		if ac.routeId == r.id: ac.routeId = null
	s.routes.erase(r)
	emit_change()

func assign_route(ac: Dictionary, r: Dictionary) -> bool:
	if r.is_empty():
		ac.routeId = null
		emit_change()
		return true
	var m := model(ac)
	if r.dist > m.range_km:
		say("Za daleko! %s ma zasięg %s km." % [m.name, U.num(m.range_km)], "bad")
		Sfx.play("error")
		return false
	ac.routeId = r.id
	emit_change()
	return true

# ---------------------------------------------------------------- finanse
func max_loan() -> float:
	return roundf((10e6 + fleet_value() * 0.5) / 1e6) * 1e6

func take_loan(amount: float) -> void:
	amount = minf(amount, max_loan() - s.loan)
	if amount <= 0:
		say("Bank odmówił – limit kredytu wykorzystany.", "bad")
		return
	s.loan += amount
	book("kredyt", amount)
	say("Kredyt %s przyznany." % U.money(amount), "good")
	Sfx.play("cash")
	emit_change()

func repay_loan(amount: float) -> void:
	amount = minf(amount, minf(s.loan, s.cash))
	if amount <= 0: return
	s.loan -= amount
	book("kredyt", -amount)
	emit_change()

func fleet_value() -> float:
	var v := 0.0
	for ac in s.fleet: v += sell_value(ac)
	return v

func net_worth() -> float:
	return s.cash + fleet_value() - s.loan

## Pozycja samolotu na mapie: {lat, lon, rot, f} albo {} gdy nieznana
func position(ac: Dictionary) -> Dictionary:
	if ac.status != "flying":
		var a: Dictionary = Data.AP.get(ac.at, {})
		return {} if a.is_empty() else {"lat": a.lat, "lon": a.lon, "rot": 0.0, "f": 0.0}
	var A: Dictionary = Data.AP[ac.from]
	var B: Dictionary = Data.AP[ac.to]
	var f := clampf((s.t - ac.depT) / maxf(0.001, ac.arrT - ac.depT), 0, 1)
	var p := U.gc_point(A.lat, A.lon, B.lat, B.lon, f)
	var q := U.gc_point(A.lat, A.lon, B.lat, B.lon, minf(1, f + 0.01))
	var dlon := q.y - p.y
	if dlon > 180: dlon -= 360
	if dlon < -180: dlon += 360
	return {"lat": p.x, "lon": p.y, "rot": atan2(-(q.x - p.x), dlon), "f": f}

# ---------------------------------------------------------------- migracje zapisów
func migrate(st: Dictionary) -> Dictionary:
	s = st
	if not st.has("version"): st.version = 1
	if st.version < 2:
		for a in st.fleet:
			a.hold = bool(a.get("hold", false))
			if not a.has("pending"): a.pending = []
		if not st.has("tutorial"): st.tutorial = {"done": true}
		st.version = 2
	if st.version < 3:
		if not st.airline.has("livery"):
			st.airline.livery = {"pattern": "classic", "colors": [st.airline.get("color", "#1565c0"), st.airline.get("accent", "#90caf9"), "#ffffff"]}
		if not st.has("reputation"): st.reputation = bal.start_reputation
		st.weather = []; st.achievements = {}; st.awards = []; st.awardLog = []
		st.stats.timed = st.stats.get("timed", 0); st.stats.onTime = st.stats.get("onTime", 0)
		for k in st.pools:
			var p: Dictionary = st.pools[k]
			if p.has("prem"):
				p.bus = p.prem; p.first = 0; p.erase("prem")
		for a in st.fleet:
			var m: AircraftType = Data.AC[a.model]
			if not a.has("cabin"): a.cabin = {"j": 0, "f": 0} if m.type == "cargo" else default_cabin(m)
			if not a.has("catering"): a.catering = 0 if m.type == "cargo" else 1
			a.wifi = bool(a.get("wifi", false))
		if not st.has("staff"):
			st.staff = {"cabin": {"n": cabin_required(), "lvl": 0, "training": null}, "mech": {"n": mech_required(), "lvl": 0, "training": null}}
		if not st.has("ai") or st.ai.is_empty(): Rivals.init_world()
		st.version = 3
	if st.version < 4:
		if not st.has("hubData"): st.hubData = {}
		for h in st.hubs: Hubs.ensure(h)
		st.version = 4
	if st.version < 5:
		if not st.has("unlocks"): st.unlocks = {"palette": true}
		if not st.airline.get("color"): st.airline.color = st.airline.livery.colors[0]
		st.version = 5
	var max_speed: int = bal.speeds[bal.speeds.size() - 1]
	if st.speed > max_speed: st.speed = max_speed
	for k in ["effects", "news", "history", "weather"]:
		if not st.has(k): st[k] = []
	# JSON zamienia liczby całkowite na float – ujednolicamy pola używane jako liczby całkowite
	st.regCounter = int(st.get("regCounter", 0))
	for a in st.fleet:
		a.cabin = {"j": int(a.cabin.j), "f": int(a.cabin.f)}
		a.catering = int(a.get("catering", 1))
	for p in st.pilots:
		for k in p.skills: p.skills[k] = int(p.skills[k])
	for k in ["cabin", "mech"]:
		st.staff[k].n = int(st.staff[k].n); st.staff[k].lvl = int(st.staff[k].lvl)
	return st
