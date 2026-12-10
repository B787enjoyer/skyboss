class_name GameDialogs
extends RefCounted
## Okienka gry: menu linii (zapis/konto/ustawienia), lotnisko, samolot.

static func _main() -> Node:
	return Engine.get_main_loop().current_scene

# ---------------------------------------------------------------- menu linii
static func airline_menu(screen: Node) -> void:
	var main := _main()
	var s := Game.s
	var box := Ui.vbox()
	var m: Node
	box.add_child(Ui.label("%s (%s) · baza %s" % [s.airline.name, s.airline.code, Ui.airport_name(s.hubs[0])], "Big", true))
	box.add_child(Ui.label("Wartość firmy: %s · flota %d · trasy %d" % [U.money(Game.net_worth()), s.fleet.size(), s.routes.size()], "Muted", true))
	box.add_child(HSeparator.new())
	box.add_child(Ui.label("💾 Zapis", "Big"))
	for i in range(1, Save.SLOTS + 1):
		var meta := Save.meta(i)
		var row := Ui.hbox([Ui.label(("Slot %d: %s · dzień %d" % [i, meta.name, meta.day]) if not meta.is_empty() else "Slot %d: pusty" % i, "Muted", true)])
		row.add_child(Ui.button("Zapisz tutaj", func():
			if Save.write(i): Game.say("Zapisano w slocie %d." % i, "good")
			m.close()
			airline_menu(screen)))
		box.add_child(row)
	box.add_child(Ui.hbox([
		Ui.button("📋 Kopiuj kod zapisu", func():
			DisplayServer.clipboard_set(Save.encode())
			Game.say("Kod zapisu skopiowany – wklej go w innej wersji gry (też w przeglądarce).", "good")),
		Ui.button("💾 Zapisz do pliku", func(): _export_file()),
	]))
	box.add_child(HSeparator.new())
	box.add_child(Ui.label("☁️ Konto", "Big"))
	if Cloud.logged_in():
		box.add_child(Ui.label("Zalogowano jako %s. %s" % [Cloud.user.name, Cloud.status_text()], "Muted", true))
		box.add_child(Ui.hbox([Ui.button("⬆ Wyślij teraz", func(): Cloud.queue(true)), Ui.button("Wyloguj", func():
			Cloud.logout()
			m.close())]))
	else:
		box.add_child(Ui.label("Zaloguj się w menu głównym, aby zapisywać grę w chmurze.", "Muted", true))
	box.add_child(HSeparator.new())
	box.add_child(Ui.label("⚙️ Ustawienia", "Big"))
	var snd := CheckBox.new()
	snd.text = "Dźwięki"
	snd.button_pressed = Sfx.enabled
	snd.toggled.connect(func(b):
		Sfx.enabled = b
		Settings.set_value("sound", b))
	box.add_child(snd)
	var vol := HSlider.new()
	vol.min_value = 0
	vol.max_value = 1
	vol.step = 0.05
	vol.value = Sfx.volume
	vol.value_changed.connect(func(v):
		Sfx.volume = v
		Settings.set_value("volume", v))
	box.add_child(Ui.hbox([Ui.label("Głośność", "Muted"), vol]))
	vol.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var pap := CheckBox.new()
	pap.text = "Gazeta „Kurier Lotniczy” przy ważnych wydarzeniach"
	pap.button_pressed = Events.papers_on
	pap.toggled.connect(func(b): Events.set_papers(b))
	box.add_child(pap)
	var ai_chk := CheckBox.new()
	ai_chk.text = "Pokazuj samoloty konkurencji na mapie"
	ai_chk.button_pressed = screen.map.show_ai_planes
	ai_chk.toggled.connect(func(b): screen.map.show_ai_planes = b)
	box.add_child(ai_chk)
	var air_chk := CheckBox.new()
	air_chk.text = "Pokazuj trasy konkurencji"
	air_chk.button_pressed = screen.map.show_ai_routes
	air_chk.toggled.connect(func(b): screen.map.show_ai_routes = b)
	box.add_child(air_chk)
	box.add_child(HSeparator.new())
	box.add_child(Ui.label("✈️ Moja linia", "Big"))
	var ps := PlaneSide.new()
	ps.custom_minimum_size = Vector2(0, 120)
	ps.use_airline(s.airline)
	if s.fleet.size() > 0: ps.set_model(Game.model(s.fleet[0]))
	box.add_child(ps)
	box.add_child(Ui.button("🎨 Zmień malowanie floty", func():
		m.close()
		repaint(screen)))
	var name_e := LineEdit.new()
	name_e.text = s.airline.name
	name_e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var code_e := LineEdit.new()
	code_e.text = s.airline.code
	code_e.max_length = 3
	code_e.custom_minimum_size.x = 70
	box.add_child(Ui.hbox([name_e, code_e, Ui.button("Zmień (%s)" % U.money(Data.bal.rebrand_cost), func():
		if Game.rename(name_e.text, code_e.text): m.close())]))
	box.add_child(HSeparator.new())
	box.add_child(Ui.hbox([Ui.button("🎓 Samouczek", func():
		m.close()
		screen.tutorial.start()), Ui.button("🖥 Konsola", func():
		m.close()
		main.toggle_console()), Ui.spacer(), Ui.button("🚪 Menu główne", func():
		main.confirm("Wyjść do menu głównego? Gra zostanie zapisana.", func(): main.exit_to_menu()), "Danger")]))
	m = main.show_modal("☰ " + s.airline.name, box, true, 560)

static func _export_file() -> void:
	var code := Save.encode()
	if OS.has_feature("web") or OS.has_feature("android"):
		DisplayServer.clipboard_set(code)
		Game.say("Kod zapisu skopiowany do schowka.", "good")
		return
	var dlg := FileDialog.new()
	dlg.file_mode = FileDialog.FILE_MODE_SAVE_FILE
	dlg.access = FileDialog.ACCESS_FILESYSTEM
	dlg.current_file = Save.export_name()
	dlg.filters = PackedStringArray(["*.txt ; Kod zapisu SkyBoss"])
	dlg.file_selected.connect(func(path):
		var f := FileAccess.open(path, FileAccess.WRITE)
		if f:
			f.store_string(code)
			Game.say("Zapisano plik: " + path.get_file(), "good")
		dlg.queue_free())
	dlg.canceled.connect(dlg.queue_free)
	_main().add_child(dlg)
	dlg.popup_centered_ratio(0.7)

# ---------------------------------------------------------------- lotnisko
## Hangar 3D z flotą (na wybranym samolocie albo na ostatnio oglądanym)
static func hangar(ac_id := "") -> void:
	var main := _main()
	if Game.s.fleet.is_empty():
		main.show_toast("Nie masz jeszcze samolotów – kup pierwszy na Rynku.", "bad")
		return
	for c in main.modal_layer.get_children():
		if c.has_method("open_at"): c.queue_free()
	var v: Control = load("res://scenes/3d/hangar_view.tscn").instantiate()
	if ac_id != "": v.open_at(ac_id)
	main.modal_layer.add_child(v)

## Hub 3D: lotnisko z prawdziwymi pasami i rozbudową bazy
static func hub3d(iata: String) -> void:
	var main := _main()
	if not iata in Game.s.hubs: return
	for c in main.modal_layer.get_children():
		if c.has_method("open_at") or c.has_method("render_panel"): c.queue_free()
	var v: Control = load("res://scenes/3d/hub_view.tscn").instantiate()
	main.modal_layer.add_child(v)
	v.open(iata)

static func airport(screen: Node, iata: String) -> void:
	var main := _main()
	var a: Dictionary = Data.AP[iata]
	var s := Game.s
	var box := Ui.vbox()
	var m: Node
	box.add_child(Ui.label("%s · %s · %s" % [a.name, Data.country_name(a.cc), ("ICAO " + a.icao) if a.icao else ""], "Muted", true))
	var info := "Wielkość: %s   %s" % [U.stars(a.size), "★ Premium (bogatsi pasażerowie, wyższe opłaty)" if a.premium else ""]
	box.add_child(Ui.label(info, "Gold" if a.premium else "", true))
	box.add_child(Ui.label("Typ: " + World.AP_TYPE_NAME[World.ap_type(iata)] + " · sezon: x%.2f" % World.season_mult(iata), "Muted", true))
	var w := World.weather_at(iata)
	if not w.is_empty():
		box.add_child(Ui.label("%s %s%s" % [World.WX[w.type].icon, World.WX[w.type].name, " – lotnisko zamknięte" if w.sev == 3 else ""], "Bad" if w.sev >= 2 else "Muted"))
	if iata in s.hubs:
		box.add_child(Ui.hbox([Ui.label("🏢 Twoja baza", "Good"), Ui.spacer(), Ui.button("🏗️ Rozbuduj hub (3D)", func():
			m.close()
			hub3d(iata), "Primary")]))
	box.add_child(HSeparator.new())
	# trasy z hubów
	for h in s.hubs:
		if h == iata: continue
		var d := Game.dist(h, iata)
		var ex := Game.find_route(h, iata)
		var dem := Game.daily_demand(h, iata)
		var comp := Rivals.competitors(h, iata)
		var txt := "%s → %s: %s km · popyt ~%s %s/dzień%s" % [h, iata, U.num(d), U.num(dem.total), Game.unit(), (" · konkurenci: %d" % comp.size()) if comp.size() else ""]
		var row := Ui.hbox([Ui.label(txt, "", true)])
		if ex.is_empty():
			row.add_child(Ui.button("🛫 Otwórz trasę (%s)" % U.money(Game.route_cost(iata)), func():
				var r := Game.create_route(h, iata)
				if not r.is_empty():
					m.close()
					screen.open_tab("routes"), "Primary"))
		else:
			row.add_child(Ui.label("✔ trasa istnieje", "Good"))
		box.add_child(row)
	if not iata in s.hubs:
		box.add_child(Ui.button("🏢 Otwórz tu bazę (%s)" % U.money(Game.hub_cost(iata)), func():
			Game.open_hub(iata)
			m.close()))
	# moje samoloty tutaj
	var here: Array = s.fleet.filter(func(ac): return ac.status != "flying" and ac.at == iata)
	if here.size() > 0:
		box.add_child(Ui.label("Na ziemi: " + ", ".join(here.map(func(ac): return ac.reg)), "Muted", true))
	m = main.show_modal("%s %s (%s)" % [U.flag(a.cc), a.city, iata], box, false, 600)
	screen.map.selected_airport = iata

# ---------------------------------------------------------------- samolot
static func status_text(ac: Dictionary) -> String:
	match ac.status:
		"flying":
			var left: float = ac.arrT - Game.s.t
			return "✈ W locie %s → %s (zostało %s)" % [ac.from, ac.to, U.duration(left)]
		"maint": return "🔧 W serwisie w %s (gotowy za %s)" % [ac.at, U.duration(ac.readyT - Game.s.t)]
		"broken": return "💥 Awaria w %s (naprawa %s)" % [ac.at, U.duration(ac.readyT - Game.s.t)]
	var why := Game.why_grounded(ac)
	if why != "": return "⛔ %s · na ziemi w %s" % [why, ac.at]
	return "🅿 Na ziemi w %s (obsługa, odlot za %s)" % [ac.at, U.duration(maxf(0, ac.readyT - Game.s.t))]

static func aircraft(screen: Node, ac: Dictionary) -> void:
	var main := _main()
	var s := Game.s
	var md := Game.model(ac)
	var box := Ui.vbox()
	var m: Node
	var reopen := func():
		m.close()
		aircraft(screen, ac)
	var pic := PlaneSide.new()
	pic.custom_minimum_size = Vector2(0, 110)
	pic.use_airline(s.airline)
	pic.set_model(md)
	box.add_child(pic)
	box.add_child(Ui.hbox([Ui.label("%s · %s%s" % [md.name, md.maker, " · leasing" if ac.leased else ""], "Muted"), Ui.spacer(),
		Ui.button("✈ Zobacz w 3D", func():
			m.close()
			hangar(ac.id))]))
	box.add_child(Ui.label(status_text(ac), "", true))
	box.add_child(Ui.hbox([Ui.label("Stan techniczny: %d%%" % roundi(ac.condition)), Ui.bar(ac.condition, 100, Ui.cond_color(ac.condition))]))
	var st: Dictionary = ac.stats
	box.add_child(Ui.label("Loty: %d · nalot %d h · zysk łącznie %s" % [st.legs, roundi(ac.hours), U.money(st.profit)], "Muted", true))
	if ac.get("lastLeg"):
		var L: Dictionary = ac.lastLeg
		box.add_child(Ui.label("Ostatni lot %s→%s: %d/%d %s · zysk %s" % [L.from, L.to, roundi(L.load), roundi(L.cap), Game.unit(), U.money(L.profit)], "Muted", true))
	box.add_child(HSeparator.new())
	# trasa
	var items := [["— brak trasy —", ""]]
	var sel := 0
	for r in s.routes:
		var ok: bool = r.dist <= md.range_km
		items.append(["%s ⇄ %s (%s km)%s" % [r.from, r.to, U.num(r.dist), "" if ok else " – za daleko"], r.id])
		if r.id == ac.routeId: sel = items.size() - 1
	box.add_child(Ui.hbox([Ui.label("Trasa:"), Ui.option(items, sel, func(id):
		Game.assign_route(ac, {} if id == "" else Game.route(id))
		reopen.call())]))
	# piloci
	var pil := Ui.vbox()
	pil.add_child(Ui.label("Piloci (%d/%d, +1 rezerwowy):" % [ac.pilots.size(), md.crew], "Muted"))
	for id in ac.pilots:
		var p := Game.pilot(id)
		if p.is_empty(): continue
		pil.add_child(Ui.hbox([Ui.label("👨‍✈️ %s · %s%s" % [p.name, Game.rank(p).name, " · na szkoleniu" if p.training else ""], "", true), Ui.button("Odepnij", func():
			Game.unassign_pilot(p)
			reopen.call())]))
	var free: Array = s.pilots.filter(func(p): return not p.aircraftId)
	if ac.pilots.size() < md.crew + 1:
		if free.size() > 0:
			var fitems := [["+ przydziel pilota…", ""]]
			for p in free: fitems.append([p.name + " (" + Game.rank(p).name + ")", p.id])
			pil.add_child(Ui.option(fitems, 0, func(id):
				if id != "":
					Game.assign_pilot(Game.pilot(id), ac)
					reopen.call()))
		else:
			pil.add_child(Ui.button("Zatrudnij pilota (%s) i przydziel" % U.money(Data.bal.pilot_hire), func():
				var p := Game.hire_pilot()
				if not p.is_empty(): Game.assign_pilot(p, ac)
				reopen.call()))
	box.add_child(pil)
	box.add_child(HSeparator.new())
	# serwis
	var at_hub := Game.is_hub(Game.next_port(ac))
	box.add_child(Ui.hbox([
		Ui.button("🔧 Serwis teraz (%s)" % U.money(Game.service_cost(ac, Game.is_hub(ac.at))), func():
			Game.order(ac, {"kind": "maint", "where": "next"})
			reopen.call(), "", ac.condition >= 99.5),
		Ui.button("🔧 Serwis w hubie", func():
			Game.order(ac, {"kind": "maint", "where": "hub"})
			reopen.call(), "", ac.condition >= 99.5),
	]))
	var auto := CheckBox.new()
	auto.text = "Automatyczny serwis poniżej %d%%" % int(ac.maintAt)
	auto.button_pressed = ac.autoMaint
	auto.toggled.connect(func(b): ac.autoMaint = b)
	box.add_child(auto)
	if ac.hold:
		box.add_child(Ui.button("▶ Przywróć do lotów", func():
			ac.hold = false
			Game.emit_change()
			reopen.call(), "Primary"))
	else:
		box.add_child(Ui.button("⛔ Uziem po najbliższym lądowaniu", func():
			Game.order(ac, {"kind": "hold", "where": "next"})
			reopen.call()))
	if ac.pending.size() > 0:
		var names := {"maint": "serwis", "hold": "uziemienie", "train": "szkolenie pilota", "cabin": "przebudowa kabiny"}
		for it in ac.pending:
			box.add_child(Ui.hbox([Ui.label("🗓 Zaplanowano: %s (%s)" % [names.get(it.kind, it.kind), "w hubie" if it.get("where") == "hub" else "po lądowaniu"], "Muted", true), Ui.button("Anuluj", func():
				Game.cancel_order(ac, it)
				reopen.call())]))
	# kabina (pasażerskie)
	if md.type == "pax":
		box.add_child(HSeparator.new())
		var cs := Game.cabin_seats(ac)
		box.add_child(Ui.label("💺 Kabina: %s%d biznes / %d ekonomiczna%s · catering: %s" % [("%d first / " % cs.f) if cs.f else "", cs.j, cs.y, " · Wi‑Fi" if ac.wifi else "", Data.CATERING[int(ac.catering)]], "", true))
		var cat_items := []
		for i in 3: cat_items.append(["Catering: " + Data.CATERING[i], i])
		var j_spin := SpinBox.new()
		j_spin.max_value = Game.max_j(md, int(ac.cabin.f))
		j_spin.value = ac.cabin.j
		var wifi := CheckBox.new()
		wifi.text = "Wi‑Fi"
		wifi.button_pressed = ac.wifi
		box.add_child(Ui.hbox([Ui.option(cat_items, int(ac.catering), func(v):
			ac.catering = v
			Game.emit_change()), Ui.label("Biznes:"), j_spin, wifi, Ui.button("Przebuduj", func():
			Game.order(ac, {"kind": "cabin", "where": "next", "cabin": {"j": int(j_spin.value), "f": int(ac.cabin.f)}, "wifi": wifi.button_pressed})
			reopen.call())]))
	box.add_child(HSeparator.new())
	var sell_txt := ("↩️ Zwróć z leasingu") if ac.leased else ("💵 Sprzedaj (%s)" % U.money(Game.sell_value(ac)))
	box.add_child(Ui.hbox([Ui.spacer(), Ui.button(sell_txt, func():
		main.confirm("Na pewno %s %s?" % ["zwrócić" if ac.leased else "sprzedać", ac.reg], func():
			Game.sell_aircraft(ac)
			m.close()), "Danger", ac.status == "flying")]))
	m = main.show_modal("✈️ %s – %s" % [ac.reg, md.name], box, false, 600)

# ---------------------------------------------------------------- edytor malowania
## livery = {pattern, colors[3]}; on_save(nowe_malowanie) – wołane po kliknięciu „Zapisz”
static func livery_editor(livery: Dictionary, on_save: Callable, opts: Dictionary = {}) -> void:
	var main := _main()
	var L := {"pattern": livery.get("pattern", "classic"), "colors": livery.colors.duplicate()}
	var primary: String = opts.get("primary", L.colors[0])
	var unlocked: Callable = opts.get("unlocked", func(): return false)
	var mode: String = opts.get("mode", "pax")
	var models: Array = Data.AC_LIST.filter(func(m): return m.type == mode)
	var model_id: String = opts.get("model", "")
	if model_id == "": model_id = "a20n" if mode == "pax" else "b738f"
	var slot := [0]
	var box := Ui.vbox()
	var m: Node
	var preview := PlaneSide.new()
	preview.custom_minimum_size = Vector2(0, 170)
	if opts.has("logo"): preview.logo = opts.logo
	box.add_child(preview)
	var body := Ui.vbox()
	box.add_child(body)
	var draw := func(self_ref: Callable) -> void:
		preview.set_livery(L)
		if Data.AC.has(model_id): preview.set_model(Data.AC[model_id])
		Ui.clear(body)
		var mitems := []
		for x in models: mitems.append([x.name, x.id])
		body.add_child(Ui.hbox([Ui.label("Podgląd na:", "Muted"), Ui.option(mitems, mitems.map(func(i): return i[1]).find(model_id), func(v):
			model_id = v
			self_ref.call(self_ref))]))
		body.add_child(Ui.label("Wzór", "Muted"))
		var pf := HFlowContainer.new()
		for p in PlaneSide.PATTERNS:
			var pb := Button.new()
			pb.text = p.name
			pb.toggle_mode = true
			pb.button_pressed = L.pattern == p.id
			pb.pressed.connect(func():
				L.pattern = p.id
				self_ref.call(self_ref))
			pf.add_child(pb)
		body.add_child(pf)
		body.add_child(Ui.label("Kolory – wybierz pole, potem kolor", "Muted"))
		var slots := Ui.hbox()
		for i in 3:
			var sb := LiveryColors.swatch(L.colors[i], 40, slot[0] == i)
			sb.tooltip_text = ["Kolor główny", "Kolor dodatkowy", "Akcent"][i]
			sb.pressed.connect(func():
				slot[0] = i
				self_ref.call(self_ref))
			slots.add_child(sb)
		slots.add_child(Ui.spacer())
		slots.add_child(Ui.button("🎲 Losuj", func():
			var pal: Array = _palette(primary, unlocked.call())
			for i in 3: L.colors[i] = U.pick(pal)
			L.pattern = U.pick(PlaneSide.PATTERNS).id
			self_ref.call(self_ref)))
		body.add_child(slots)
		var pal_box := HFlowContainer.new()
		for c in _palette(primary, unlocked.call()):
			var cb := LiveryColors.swatch(c, 28, L.colors[slot[0]].to_lower() == c.to_lower())
			cb.pressed.connect(func():
				L.colors[slot[0]] = c
				self_ref.call(self_ref))
			pal_box.add_child(cb)
		body.add_child(pal_box)
		var sets_box := HFlowContainer.new()
		var sets: Array = LiveryColors.sets(primary)
		if unlocked.call(): sets = LiveryColors.SETS + sets.slice(0, 3)
		for st in sets:
			var row := Ui.hbox([], 0)
			for c in st: row.add_child(LiveryColors.swatch(c, 18))
			var holder := Button.new()
			holder.custom_minimum_size = Vector2(70, 30)
			holder.add_child(row)
			row.position = Vector2(8, 6)
			row.mouse_filter = Control.MOUSE_FILTER_IGNORE
			for c in row.get_children(): c.mouse_filter = Control.MOUSE_FILTER_IGNORE
			holder.pressed.connect(func():
				L.colors = st.duplicate()
				self_ref.call(self_ref))
			sets_box.add_child(holder)
		body.add_child(Ui.label("Gotowe zestawy", "Muted"))
		body.add_child(sets_box)
		if not unlocked.call() and opts.has("on_unlock"):
			body.add_child(Ui.button("🔓 Odblokuj pełną paletę (%s)" % U.money(Data.bal.palette_unlock), func():
				if opts.on_unlock.call(): self_ref.call(self_ref)))
		var cost: float = opts.get("cost", 0.0)
		body.add_child(Ui.hbox([Ui.label(("Przemalowanie floty: %s" % U.money(cost)) if cost > 0 else "", "Muted"), Ui.spacer(), Ui.button("Zapisz malowanie", func():
			if on_save.call(L): m.close(), "Primary")]))
	draw.call(draw)
	m = main.show_modal("🎨 Malowanie samolotów", box, true, 640)

static func _palette(primary: String, unlocked: bool) -> Array:
	if not unlocked: return LiveryColors.shades(primary)
	var out: Array = LiveryColors.shades(primary, 7)
	for c in LiveryColors.PALETTE:
		if not c in out: out.append(c)
	return out

## Przemalowanie floty z gry (płatne)
static func repaint(screen: Node) -> void:
	var s := Game.s
	var cost: float = s.fleet.size() * Data.bal.repaint_cost
	var lg: Dictionary = s.airline.logo
	livery_editor(s.airline.livery, func(liv: Dictionary) -> bool:
		if cost > 0 and not Game.spend("zakupy", cost, "Przemalowanie floty"): return false
		s.airline.livery = liv
		s.airline.accent = liv.colors[1]
		Game.news("🎨 Nowe malowanie floty%s!" % ((" (%s)" % U.money(cost)) if cost > 0 else ""), "good")
		Sfx.play("purchase", 0.6)
		Game.emit_change()
		return true, {"mode": Game.mode, "primary": s.airline.color, "cost": cost, "logo": Data.logo_texture(lg.id) if lg.get("type") == "preset" else null,
		"model": s.fleet[0].model if s.fleet.size() > 0 else "",
		"unlocked": func(): return s.unlocks.get("palette", false),
		"on_unlock": func() -> bool: return Game.unlock_palette()})
