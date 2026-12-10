extends GamePanel
## Rynek samolotów: katalog z danymi, opisami, zakupem i leasingiem.
## Samoloty to pliki w data/aircraft/ – możesz dodawać własne w edytorze.

var _show_all := false

func refresh() -> void:
	var L := list()
	Ui.clear(L)
	var mode := Game.mode
	var chk := CheckBox.new()
	chk.text = "Pokaż też samoloty " + ("pasażerskie" if mode == "cargo" else "cargo")
	chk.button_pressed = _show_all
	chk.toggled.connect(func(b):
		_show_all = b
		refresh())
	L.add_child(chk)
	for m: AircraftType in Data.AC_LIST:
		if m.type != mode and not _show_all: continue
		L.add_child(_card(m))

func _card(m: AircraftType) -> Control:
	var bal := Data.bal
	var v := Ui.vbox()
	var head := Ui.hbox()
	if m.picture:
		var tr := TextureRect.new()
		tr.texture = m.picture
		tr.custom_minimum_size = Vector2(120, 50)
		tr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		tr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		head.add_child(tr)
	else:
		var ps := PlaneSide.new()
		ps.custom_minimum_size = Vector2(140, 58)
		ps.use_airline(Game.s.airline)
		ps.set_model(m)
		head.add_child(ps)
	head.add_child(Ui.vbox([Ui.label(m.name, "Big"), Ui.label(m.maker + (" · pierwszy samolot" if m.starter else ""), "Muted")]))
	head.add_child(Ui.spacer())
	head.add_child(Ui.label(U.money(m.price), "Gold"))
	v.add_child(head)
	v.add_child(Ui.label("%s %s · zasięg %s km · %s km/h · piloci: %d · komfort %s" % [U.num(m.cap), "miejsc" if m.type == "pax" else "t ładunku", U.num(m.range_km), U.num(m.speed), m.crew, U.stars(m.comfort)], "", true))
	if m.description != "": v.add_child(Ui.label(m.description, "Muted", true))
	for p in m.pros: v.add_child(Ui.label("✔ " + p, "Good", true))
	var wrong := m.type != Game.mode
	v.add_child(Ui.hbox([
		Ui.label("Leasing: kaucja %s + %s/dzień" % [U.money(m.price * bal.lease_deposit), U.money(m.price * bal.lease_daily)], "Muted", true),
		Ui.button("Leasing", func(): _buy(m, true), "", wrong),
		Ui.button("Kup", func(): _buy(m, false), "Primary", wrong or Game.s.cash < m.price),
	]))
	return Ui.card(v)

func _buy(m: AircraftType, leased: bool) -> void:
	var ac := Game.buy_aircraft(m.id, leased)
	if ac.is_empty(): return
	Game.say("✈️ %s (%s) czeka w bazie. Przydziel pilotów i trasę." % [m.name, ac.reg], "good")
	screen.show_aircraft(ac)
