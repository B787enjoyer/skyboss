extends Node
## Autoload "Rivals": konkurencja AI, reputacja, ranking, nagrody roczne i osiągnięcia.

const AI_NAMES := [
	["Aurora Air", "AU", "#00897b"], ["Meridian Airways", "MR", "#8e24aa"], ["Skyline Express", "SX", "#f4511e"],
	["Polar Wings", "PW", "#3949ab"], ["Sunbird Airlines", "SB", "#fbc02d"], ["Atlas Global", "AG", "#6d4c41"],
	["Zephyr Jet", "ZJ", "#43a047"], ["Orion Airlines", "OR", "#d81b60"], ["Vistula Air", "VA", "#039be5"], ["Pacifica", "PC", "#00acc1"],
]

func ai(id: String) -> Dictionary:
	for a in Game.s.ai:
		if a.id == id: return a
	return {}

func key(a: String, b: String) -> String:
	return a + "-" + b if a < b else b + "-" + a

func _shuffled(arr: Array) -> Array:
	var c := arr.duplicate()
	c.shuffle()
	return c

## Start świata konkurencji
func init_world() -> void:
	var s := Game.s
	var home: Dictionary = Data.AP[s.airline.home]
	var bigs := Data.AP_LIST.filter(func(a): return a.size >= 4 and a.iata != home.iata)
	var near := bigs.filter(func(a): return Game.dist(a.iata, home.iata) < 1500)
	near.sort_custom(func(x, y): return x.size > y.size)
	var hubs: Array = []
	if near.size() > 0: hubs.append(near[0].iata)
	var regions := {}
	for a in bigs:
		var r := Data.region(a.cc)
		if not regions.has(r): regions[r] = []
		regions[r].append(a)
	for r in _shuffled(regions.keys()):
		var c: Array = regions[r].filter(func(a): return not a.iata in hubs and a.size == 5)
		var p: Dictionary = U.pick(c) if c.size() > 0 else U.pick(regions[r])
		if not p.iata in hubs: hubs.append(p.iata)
		if hubs.size() >= 7: break
	var names := _shuffled(AI_NAMES)
	s.ai = []
	for i in hubs.size():
		s.ai.append({"id": "ai%d" % i, "name": names[i][0], "code": names[i][1], "color": names[i][2], "hub": hubs[i],
			"rep": randi_range(45, 72), "sat": randi_range(55, 78), "otp": randi_range(72, 90), "fleet": randi_range(8, 30),
			"aggr": U.rand(0.3, 1), "price": U.rand(0.88, 1.08)})
	s.aiRoutes = []
	for a in s.ai:
		for i in randi_range(6, 11): add_ai_route(a, [], true)

func add_ai_route(a: Dictionary, target: Array = [], silent := false) -> Dictionary:
	var s := Game.s
	var x: String
	var y: String
	if target.is_empty():
		var cands := Data.AP_LIST.filter(func(o): return o.iata != a.hub and o.size >= 2 and Game.dist(a.hub, o.iata) < 9000 and Game.dist(a.hub, o.iata) > 250)
		if cands.is_empty(): return {}
		var scored := cands.map(func(o): return [o.size + U.rand(-1.5, 1.5), o.iata])
		scored.sort_custom(func(p, q): return p[0] > q[0])
		x = a.hub
		y = scored[0][1]
	else:
		x = target[0]
		y = target[1]
	var k := key(x, y)
	for r in s.aiRoutes:
		if r.ai == a.id and r.k == k: return {}
	var dem: float = Game.daily_demand(x, y).total
	var r := {"ai": a.id, "k": k, "a": x, "b": y, "cap": maxf(20, dem * U.rand(0.25, 0.6)), "price": clampf(a.price * U.rand(0.92, 1.05), 0.7, 1.3), "since": s.t, "weak": 0}
	s.aiRoutes.append(r)
	if not silent:
		var mine := Game.find_route(x, y)
		if not mine.is_empty(): Game.news("⚔️ %s wchodzi na Twoją trasę %s–%s! Spodziewaj się walki cenowej." % [a.name, x, y], "bad")
		else: Game.news("🛫 %s otwiera trasę %s–%s." % [a.name, x, y])
	return r

# ---------------------------------------------------------------- samoloty AI na mapie (liczone z czasu)
func hash01(str_: String) -> float:
	var h := 2166136261
	for i in str_.length():
		h = h ^ str_.unicode_at(i)
		h = (h * 16777619) & 0xFFFFFFFF
	return h / 4294967296.0

func route_model(r: Dictionary) -> AircraftType:
	if r.get("model") and Data.AC.has(r.model): return Data.AC[r.model]
	var d := Game.dist(r.a, r.b)
	var h := hash01(r.k + r.ai)
	var pool: Array
	if Game.mode == "cargo":
		pool = ["atr72f", "c408"] if d < 900 else (["b738f", "a321f"] if d < 4000 else (["b763f", "a332f", "b77f"] if d < 9000 else ["b77f", "b748f", "a35f"]))
	else:
		pool = ["atr72", "q400", "e175"] if d < 700 else (["a20n", "b38m", "a223", "e195e2"] if d < 2500 else (["a21n", "b38m", "a21xlr"] if d < 5000 else (["b788", "b789", "a359"] if d < 9000 else ["b77w", "a359", "b78x", "a388"])))
	pool = pool.filter(func(id): return Data.AC.has(id))
	if pool.is_empty(): return Data.AC_LIST[0]
	r.model = pool[int(h * pool.size())]
	return Data.AC[r.model]

func flights() -> Array:
	var s := Game.s
	var out: Array = []
	var bal := Data.bal
	for r in s.aiRoutes:
		var m := route_model(r)
		var a := ai(r.ai)
		if a.is_empty(): continue
		var d := Game.dist(r.a, r.b)
		var leg := d / m.speed * 60 + bal.taxi_min
		var cyc := 2 * (leg + bal.turnaround_min + 20)
		var n := clampi(roundi(r.cap / (m.cap * (1440 / cyc))), 1, 3)
		for i in n:
			var ph := fposmod(s.t + (hash01(r.k + r.ai + str(i)) + float(i) / n) * cyc, cyc)
			var from: String
			var to: String
			var f: float
			if ph < leg:
				from = r.a; to = r.b; f = ph / leg
			elif ph >= cyc / 2 and ph < cyc / 2 + leg:
				from = r.b; to = r.a; f = (ph - cyc / 2) / leg
			else: continue
			var A: Dictionary = Data.AP[from]
			var B: Dictionary = Data.AP[to]
			var p := U.gc_point(A.lat, A.lon, B.lat, B.lon, f)
			var q := U.gc_point(A.lat, A.lon, B.lat, B.lon, minf(1, f + 0.01))
			var dl := q.y - p.y
			if dl > 180: dl -= 360
			if dl < -180: dl += 360
			out.append({"ai": a, "model": m, "from": from, "to": to, "lat": p.x, "lon": p.y, "rot": atan2(-(q.x - p.x), dl), "f": f,
				"id": r.k + r.ai + str(i), "reg": "%s-%d" % [a.code, int(hash01(r.k + str(i)) * 900 + 100)]})
	return out

func competitors(from: String, to: String) -> Array:
	var k := key(from, to)
	return Game.s.aiRoutes.filter(func(r): return r.k == k)

## Dzienna oferta miejsc gracza na trasie (w jedną stronę)
func my_cap(r: Dictionary) -> float:
	var cap := 0.0
	for ac in Game.s.fleet:
		if ac.routeId == r.get("id"):
			var cycle := Game.flight_minutes(ac, r.dist) + Data.bal.turnaround_min
			cap += (1440 / cycle / 2) * Game.seats_total(ac)
	return cap

## Udział gracza w rynku trasy 0..1
func share(r: Dictionary, cap_override := -1.0) -> float:
	var comp := competitors(r.from, r.to)
	if comp.is_empty(): return 1.0
	var cap := my_cap(r) if cap_override < 0 else cap_override
	var mine: float = (0.4 + (0.5 * Game.s.reputation + 0.5 * r.sat) / 100.0) * pow(r.price, -1.8) * sqrt(maxf(10, cap) / 100.0)
	var other := 0.0
	for c in comp:
		var a := ai(c.ai)
		var rep: float = a.rep if not a.is_empty() else 50.0
		other += (0.4 + rep / 100.0) * pow(c.price, -1.8) * sqrt(maxf(10, c.cap) / 100.0)
	return mine / (mine + other)

## Dzienna tura AI
func daily() -> void:
	var s := Game.s
	for a in s.ai:
		a.rep = clampf(a.rep + U.rand(-1.2, 1.4), 30, 92)
		a.sat = clampf(a.sat + U.rand(-1.5, 1.5), 40, 95)
		a.otp = clampf(a.otp + U.rand(-1.5, 1.5), 60, 97)
		if randf() < 0.05: a.fleet += 1
		if randf() < 0.12: add_ai_route(a)
		# atak na dochodową trasę gracza
		if World.day() > Data.bal.ai_grace_days and randf() < Data.bal.ai_attack * a.aggr and s.routes.size() > 0:
			var good: Array = s.routes.filter(func(r): return r.stats.legs > 5)
			good.sort_custom(func(x, y): return y.stats.profit / maxf(1, y.stats.legs) < x.stats.profit / maxf(1, x.stats.legs))
			if good.size() > 0:
				var best: Dictionary = good[0]
				var comp := competitors(best.from, best.to)
				if not comp.any(func(r): return r.ai == a.id) and comp.size() < 2 and best.stats.profit / best.stats.legs > 20000:
					add_ai_route(a, [best.from, best.to])
	# wojny cenowe i wycofania
	for r in s.aiRoutes.duplicate():
		var mine := Game.find_route(r.a, r.b)
		if not mine.is_empty():
			var sh := share(mine)
			if mine.price < r.price - 0.02 or sh > 0.6: r.price = maxf(0.7, r.price * 0.97)
			elif sh < 0.3: r.price = minf(1.3, r.price * 1.015)
			r.weak = r.weak + 1 if sh > 0.75 else 0
			if r.weak > 6 and randf() < 0.3:
				s.aiRoutes.erase(r)
				Game.news("🏳️ %s wycofuje się z trasy %s–%s. Wygrałeś!" % [ai(r.ai).get("name", "Konkurent"), r.a, r.b], "good")
		elif randf() < 0.01:
			s.aiRoutes.erase(r)

# ---------------------------------------------------------------- reputacja i ranking
func otp() -> float:
	var st: Dictionary = Game.s.stats
	return st.onTime / st.timed * 100.0 if st.timed > 0 else 90.0

func update_reputation() -> void:
	var s := Game.s
	var net := World.my_airports().size()
	var target: float = 0.45 * s.satisfaction + 0.25 * otp() + 0.15 * minf(100, s.fleet.size() * 5) + 0.15 * minf(100, net * 4)
	s.reputation = clampf(s.reputation + (target - s.reputation) * 0.06, 0, 100)

func ranking() -> Array:
	var s := Game.s
	var list: Array = [{"me": true, "name": s.airline.name, "color": s.airline.livery.colors[0], "rep": s.reputation, "sat": s.satisfaction, "otp": otp(), "fleet": s.fleet.size(), "routes": s.routes.size()}]
	for a in s.ai:
		list.append({"me": false, "name": a.name, "color": a.color, "rep": a.rep, "sat": a.sat, "otp": a.otp, "fleet": a.fleet, "routes": s.aiRoutes.filter(func(r): return r.ai == a.id).size()})
	list.sort_custom(func(a, b): return a.rep > b.rep)
	return list

# ---------------------------------------------------------------- nagrody roczne
func year_end(yr: int) -> void:
	var s := Game.s
	var list := ranking()
	var cats := [
		{"name": "🏆 Linia Roku", "key": "rep", "prize": 5e6},
		{"name": "😊 Najlepsza obsługa", "key": "sat", "prize": 2e6},
		{"name": "⏱️ Najpunktualniejsza linia", "key": "otp", "prize": 2e6},
	]
	var res: Array = []
	for c in cats:
		var w: Dictionary = list[0]
		for x in list:
			if x[c.key] > w[c.key]: w = x
		res.append({"cat": c.name, "winner": w.name, "me": w.me})
		if w.me:
			Game.book("nagrody", c.prize)
			s.reputation = minf(100, s.reputation + 4)
			s.awards.append({"year": yr, "cat": c.name})
	s.awardLog.append({"year": yr, "res": res})
	var won := res.filter(func(r): return r.me).size()
	if won: Game.news("🏆 Gala lotnictwa %d: zdobywasz %d nagrod%s!" % [yr, won, "ę" if won == 1 else "y"], "good")
	else: Game.news("🏆 Gala lotnictwa %d: tym razem bez nagród. Linią Roku została %s." % [yr, res[0].winner])
	Game.awards.emit(yr, res)
	if won: Sfx.play("levelup")

# ---------------------------------------------------------------- osiągnięcia
const ACH := [
	{"id": "first", "name": "Pierwszy lot", "desc": "Wykonaj pierwszy lot", "prize": 2e5},
	{"id": "f100", "name": "Rozkład w ruchu", "desc": "100 lotów", "prize": 1e6},
	{"id": "f1000", "name": "Tysiąc startów", "desc": "1000 lotów", "prize": 5e6},
	{"id": "pax10k", "name": "Popularna linia", "desc": "10 000 pasażerów / 1 000 t", "prize": 1e6},
	{"id": "pax1m", "name": "Milion na pokładzie", "desc": "1 mln pasażerów / 100 000 t", "prize": 2e7},
	{"id": "fleet5", "name": "Mała flota", "desc": "5 samolotów", "prize": 2e6},
	{"id": "fleet20", "name": "Poważny przewoźnik", "desc": "20 samolotów", "prize": 1e7},
	{"id": "wide", "name": "Szeroki kadłub", "desc": "Kup samolot szerokokadłubowy", "prize": 5e6},
	{"id": "queen", "name": "Królowa przestworzy", "desc": "Miej A380 albo 747-8F", "prize": 1e7},
	{"id": "dream", "name": "Marzyciel", "desc": "Miej wszystkie trzy Dreamlinery", "prize": 1.5e7},
	{"id": "hubs3", "name": "Sieć hubów", "desc": "3 bazy", "prize": 3e6},
	{"id": "routes10", "name": "Siatka połączeń", "desc": "10 tras", "prize": 3e6},
	{"id": "cont4", "name": "Globalny gracz", "desc": "Lataj na 4 kontynenty", "prize": 8e6},
	{"id": "sat85", "name": "Zachwyceni klienci", "desc": "Zadowolenie 85%+", "prize": 3e6},
	{"id": "otp90", "name": "Jak w zegarku", "desc": "Punktualność 90%+ (min. 200 lotów)", "prize": 3e6},
	{"id": "rep80", "name": "Marka premium", "desc": "Reputacja 80+", "prize": 5e6},
	{"id": "top1", "name": "Numer jeden", "desc": "Pierwsze miejsce w rankingu", "prize": 1e7},
	{"id": "cash100m", "name": "Gruby portfel", "desc": "100 mln $ gotówki", "prize": 0},
	{"id": "cash1b", "name": "Miliarder", "desc": "1 mld $ gotówki", "prize": 0},
	{"id": "ace", "name": "As przestworzy", "desc": "Pilot z umiejętnością na poziomie 5", "prize": 1e6},
	{"id": "award", "name": "Zwycięzca gali", "desc": "Zdobądź nagrodę roczną", "prize": 0},
]

func _has_model(ids: Array) -> bool:
	return Game.s.fleet.any(func(a): return a.model in ids)

func ach_ok(id: String) -> bool:
	var s := Game.s
	var st: Dictionary = s.stats
	match id:
		"first": return st.flights >= 1
		"f100": return st.flights >= 100
		"f1000": return st.flights >= 1000
		"pax10k": return st.pax >= 1e4 or st.cargo >= 1e3
		"pax1m": return st.pax >= 1e6 or st.cargo >= 1e5
		"fleet5": return s.fleet.size() >= 5
		"fleet20": return s.fleet.size() >= 20
		"wide": return s.fleet.any(func(a): return Game.model(a).is_wide())
		"queen": return _has_model(["a388", "b748f"])
		"dream": return ["b788", "b789", "b78x"].all(func(id_): return _has_model([id_]))
		"hubs3": return s.hubs.size() >= 3
		"routes10": return s.routes.size() >= 10
		"cont4":
			var regs := {}
			for r in s.routes:
				regs[Data.region(Data.AP[r.from].cc)] = true
				regs[Data.region(Data.AP[r.to].cc)] = true
			return regs.size() >= 4
		"sat85": return s.satisfaction >= 85
		"otp90": return st.timed >= 200 and st.onTime / st.timed >= 0.9
		"rep80": return s.reputation >= 80
		"top1": return ranking()[0].me
		"cash100m": return s.cash >= 1e8
		"cash1b": return s.cash >= 1e9
		"ace": return s.pilots.any(func(p): return p.skills.values().any(func(v): return v >= 5))
		"award": return s.awards.size() > 0
	return false

func check_achievements() -> void:
	var s := Game.s
	for a in ACH:
		if s.achievements.has(a.id): continue
		if not ach_ok(a.id): continue
		s.achievements[a.id] = World.day()
		if a.prize: Game.book("nagrody", a.prize)
		Game.news("🏅 Osiągnięcie: %s!%s" % [a.name, (" Nagroda " + U.money(a.prize)) if a.prize else ""], "good")
		Game.say("🏅 " + a.name, "good")
		Sfx.play("levelup", 0.6)
