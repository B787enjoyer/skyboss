extends Node
## Test symulacji bez UI: uruchom  godot --headless --path . res://tests/sim_test.tscn

func _ready() -> void:
	var fails := 0
	seed(42)
	Game.new_game({"name": "Test Air", "code": "TA", "country": "PL", "home": "WAW", "logo": {"type": "preset", "id": "logo1"}, "primary": "#1565c0", "mode": "pax"})
	print("AI airlines: ", Game.s.ai.size(), " ai routes: ", Game.s.aiRoutes.size())
	var ac := Game.buy_aircraft("atr72")
	for i in 2: Game.assign_pilot(Game.hire_pilot(), ac)
	Game.hire_staff("cabin", Game.cabin_need(ac))
	Game.hire_staff("mech", 1)
	var r := Game.create_route("WAW", "GDN")
	Game.assign_route(ac, r)
	var r2 := Game.create_route("WAW", "BER")
	var ac2 := Game.buy_aircraft("q400", true)
	Game.auto_assign()
	for i in 2: Game.assign_pilot(Game.hire_pilot(), ac2)
	Game.hire_staff("cabin", 2)
	Game.assign_route(ac2, r2)
	print("est WAW-GDN atr72: ", Game.estimate_leg("atr72", "WAW", "GDN"))
	var cash0: float = Game.s.cash
	Game.advance(1440 * 20)
	print("day ", World.day(), " cash ", U.money(Game.s.cash), " (start ", U.money(cash0), ") flights ", Game.s.stats.flights, " pax ", Game.s.stats.pax)
	print("sat ", Game.s.satisfaction, " rep ", Game.s.reputation, " history ", Game.s.history.size())
	print("ac1 ", ac.status, " cond ", ac.condition, " legs ", ac.stats.legs, " why '", Game.why_grounded(ac), "'")
	if Game.s.stats.flights < 20: fails += 1; print("FAIL: too few flights")
	# zapis -> kod -> odczyt
	var code := Save.encode()
	var back := Save.decode(code)
	if back.is_empty() or back.airline.name != "Test Air": fails += 1; print("FAIL: save code roundtrip")
	print("code len ", code.length())
	# kod z wersji web (deflate-raw z przeglądarki/node)
	if FileAccess.file_exists("res://tests/web_code.txt"):
		var web := Save.decode(FileAccess.get_file_as_string("res://tests/web_code.txt"))
		if web.is_empty(): fails += 1; print("FAIL: web code decode")
		else:
			Game.load_state(web)
			Game.advance(1440 * 3)
			print("web save OK: ", Game.s.airline.name, " day ", World.day(), " fleet ", Game.s.fleet.size())
	# huby, cargo
	Game.s.cash += 1e9
	Hubs.start_build("WAW", "terminal")
	Game.advance(1440 * 8)
	print("WAW terminal lvl ", Hubs.lvl("WAW", "terminal"))
	Game.new_game({"name": "Cargo Co", "code": "CC", "country": "DE", "home": "FRA", "logo": {"type": "preset", "id": "logo2"}, "primary": "#c62828", "mode": "cargo"})
	var c1 := Game.buy_aircraft("b738f")
	Game.auto_assign()
	for i in 2: Game.assign_pilot(Game.hire_pilot(), c1)
	Game.hire_staff("mech", 1)
	Game.assign_route(c1, Game.create_route("FRA", "MAD"))
	Game.advance(1440 * 70)
	print("cargo day ", World.day(), " cash ", U.money(Game.s.cash), " flights ", Game.s.stats.flights, " t ", Game.s.stats.cargo, " awards ", Game.s.awardLog.size())
	if Game.s.stats.flights < 50: fails += 1; print("FAIL: cargo flights")
	_events_check()
	for d in 400: Game.advance(1440)
	print("after 400 days events ok, news ", Game.s.news.size(), " effects ", Game.s.effects.size())
	print("RESULT: ", "OK" if fails == 0 else "FAILED %d" % fails)
	get_tree().quit(fails)

func _events_check() -> int:
	var bad := 0
	for e in Events.LIST:
		for i in 5:
			var r := Events.make(e.id)
			if not r.is_empty(): Events.fire(e, r, true)
	return bad
