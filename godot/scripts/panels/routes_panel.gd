extends GamePanel
## Trasy: otwieranie nowych tras, ceny biletów, wyniki i konkurencja.

var _from := ""
var _to := ""
var _filter := ""
var _model := ""
var _sorted_key := ""
var _sorted: Array = []

## Lotniska posortowane wg odległości od bazy (liczone raz na bazę, nie przy każdym odświeżeniu).
func _sorted_from(from: String) -> Array:
	if _sorted_key != from:
		_sorted = []
		for a in Data.AP_LIST:
			if a.iata != from: _sorted.append([Game.dist(from, a.iata), a])
		_sorted.sort_custom(func(x, y): return x[0] < y[0])
		_sorted_key = from
	return _sorted

func refresh() -> void:
	var L := list()
	Ui.clear(L)
	var s := Game.s
	if _from == "" or not _from in s.hubs: _from = s.hubs[0]
	# ---- nowa trasa
	var nb := Ui.vbox()
	nb.add_child(Ui.label("➕ Nowa trasa", "Big"))
	var hubs := []
	for h in s.hubs: hubs.append([Ui.airport_name(h), h])
	nb.add_child(Ui.hbox([Ui.label("Z bazy:"), Ui.option(hubs, s.hubs.find(_from), func(v):
		_from = v
		refresh())]))
	var search := LineEdit.new()
	search.placeholder_text = "Szukaj lotniska: miasto, kod IATA/ICAO, kraj…"
	search.text = _filter
	search.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	nb.add_child(search)
	var opts := OptionButton.new()
	opts.fit_to_longest_item = false
	opts.clip_text = true
	opts.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var fill := func(f: String):
		opts.clear()
		var fl := f.to_lower()
		var n := 0
		for e in _sorted_from(_from):
			var a: Dictionary = e[1]
			if fl != "" and not (fl in a.city.to_lower() or fl in a.iata.to_lower() or fl in str(a.icao).to_lower() or fl in Data.country_name(a.cc).to_lower()): continue
			opts.add_item("%s %s (%s) · %s km" % [U.flag(a.cc), a.city, a.iata, U.num(e[0])])
			opts.set_item_metadata(opts.item_count - 1, a.iata)
			n += 1
			if n >= 120: break
		if opts.item_count > 0:
			var idx := 0
			for i in opts.item_count:
				if opts.get_item_metadata(i) == _to: idx = i
			opts.select(idx)
			_to = opts.get_item_metadata(idx)
	fill.call(_filter)
	search.text_changed.connect(func(t):
		_filter = t
		fill.call(t))
	nb.add_child(opts)
	var est := Ui.label("", "Muted", true)
	var models := []
	for ac in s.fleet:
		var md := Game.model(ac)
		if not models.any(func(x): return x[1] == md.id): models.append([md.name, md.id])
	if models.is_empty():
		for md in Data.AC_LIST:
			if md.starter and md.type == Game.mode: models.append([md.name, md.id])
	if _model == "" or not models.any(func(x): return x[1] == _model): _model = models[0][1]
	var upd := func():
		if _to == "": return
		var e := Game.estimate_leg(_model, _from, _to)
		var dem := Game.daily_demand(_from, _to)
		est.text = "%s km · lot %s · popyt ~%s %s/dzień · szac. obłożenie %d%% · zysk z lotu %s%s" % [U.num(e.d), U.duration(e.hours * 60), U.num(dem.total), Game.unit(), roundi(e.lf * 100), U.money(e.profit), "" if e.inRange else " · ⚠ poza zasięgiem!"]
		est.theme_type_variation = "Muted" if e.inRange else "Bad"
	opts.item_selected.connect(func(i):
		_to = opts.get_item_metadata(i)
		upd.call())
	nb.add_child(Ui.hbox([Ui.label("Szacuj dla:"), Ui.option(models, models.map(func(x): return x[1]).find(_model), func(v):
		_model = v
		upd.call())]))
	nb.add_child(est)
	upd.call()
	nb.add_child(Ui.button("🛫 Otwórz trasę", func():
		if _to == "": return
		Game.create_route(_from, _to)
		refresh(), "Primary"))
	L.add_child(Ui.card(nb))
	# ---- lista tras
	if s.routes.is_empty():
		L.add_child(Ui.label("Nie masz jeszcze tras. Otwórz pierwszą powyżej albo kliknij lotnisko na mapie.", "Muted", true))
		return
	for r in s.routes: L.add_child(_route_card(r))

func _route_card(r: Dictionary) -> Control:
	var v := Ui.vbox()
	var planes: Array = Game.s.fleet.filter(func(a): return a.routeId == r.id)
	v.add_child(Ui.hbox([Ui.label("%s ⇄ %s" % [Ui.airport_name(r.from), Ui.airport_name(r.to)], "Big", true), Ui.button("Na mapie", func():
		screen.map.highlight_route = r.id
		screen.map.focus_on(r.to)
		screen.open_tab("map"))]))
	var st: Dictionary = r.stats
	var lf: float = st.load / maxf(1, st.legs)
	v.add_child(Ui.label("%s km · samoloty: %d · loty: %d · śr. ładunek %d %s · zysk %s" % [U.num(r.dist), planes.size(), st.legs, roundi(lf), Game.unit(), U.money(st.profit)], "Muted", true))
	var comp := Rivals.competitors(r.from, r.to)
	if comp.size() > 0:
		var names := comp.map(func(c): return "%s (cena x%.2f)" % [Rivals.ai(c.ai).get("name", "?"), c.price])
		v.add_child(Ui.label("⚔️ Konkurencja: %s · Twój udział %d%%" % [", ".join(names), roundi(Rivals.share(r) * 100)], "Bad", true))
	v.add_child(Ui.hbox([Ui.label("Zadowolenie na trasie: %d%%" % roundi(r.sat)), Ui.bar(r.sat, 100, Ui.cond_color(r.sat))]))
	var price_lbl := Ui.label("Cena biletu: x%.2f" % r.price)
	var slider := HSlider.new()
	slider.min_value = 0.6
	slider.max_value = 1.6
	slider.step = 0.05
	slider.value = r.price
	slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	slider.value_changed.connect(func(val):
		r.price = val
		price_lbl.text = "Cena biletu: x%.2f" % val)
	v.add_child(Ui.hbox([price_lbl, slider]))
	v.add_child(Ui.hbox([Ui.label("Wyższa cena = więcej $ z lotu, ale mniej chętnych i niższe zadowolenie.", "Muted", true), Ui.button("Zamknij trasę", func():
		main().confirm("Zamknąć trasę %s–%s? Samoloty zostaną bez trasy." % [r.from, r.to], func(): Game.delete_route(r)), "Danger")]))
	return Ui.card(v)
