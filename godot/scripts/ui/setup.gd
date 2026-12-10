extends Control
## Zakładanie nowej linii: nazwa, kraj, baza, logo, kolor, rodzaj przewozów, pierwszy samolot.

@onready var name_edit: LineEdit = %AirlineName
@onready var code_edit: LineEdit = %AirlineCode
@onready var mode_opt: OptionButton = %Mode
@onready var country_opt: OptionButton = %Country
@onready var home_opt: OptionButton = %Home
@onready var logos_box: HFlowContainer = %Logos
@onready var colors_box: HFlowContainer = %Colors
@onready var planes_box: VBoxContainer = %Planes
@onready var lease_check: CheckBox = %Lease
@onready var crew_check: CheckBox = %HireCrew
@onready var summary: Label = %Summary

var cfg := {"mode": "pax", "country": "PL", "home": "WAW", "logo": {"type": "preset", "id": "logo1"}, "primary": "#1565c0", "plane": "atr72",
	"livery": {"pattern": "classic", "colors": ["#1565c0", "#90caf9", "#ffffff"]}}
@onready var preview: PlaneSide = %Preview

func _ready() -> void:
	mode_opt.add_item("🧳 Pasażerskie", 0)
	mode_opt.add_item("📦 Cargo", 1)
	var ccs: Array = []
	for a in Data.AP_LIST:
		if not a.cc in ccs: ccs.append(a.cc)
	ccs.sort_custom(func(x, y): return Data.country_name(x) < Data.country_name(y))
	for cc in ccs:
		country_opt.add_item("%s %s" % [U.flag(cc), Data.country_name(cc)])
		country_opt.set_item_metadata(country_opt.item_count - 1, cc)
		if cc == cfg.country: country_opt.select(country_opt.item_count - 1)
	_fill_homes()
	_fill_logos()
	_fill_colors()
	_fill_planes()
	name_edit.text_changed.connect(func(t):
		if code_edit.text == "" or code_edit.get_meta("auto", true):
			code_edit.text = _auto_code(t)
			code_edit.set_meta("auto", true)
		_update_summary())
	code_edit.text_changed.connect(func(_t): code_edit.set_meta("auto", false))
	lease_check.toggled.connect(func(_b): _update_summary())
	crew_check.toggled.connect(func(_b): _update_summary())
	cfg.livery.colors = LiveryColors.sets(cfg.primary)[0]
	_update_preview()
	_update_summary()

func _update_preview() -> void:
	preview.set_livery(cfg.livery)
	preview.logo = Data.logo_texture(cfg.logo.id)
	preview.set_model(Data.AC[cfg.plane])

func _on_livery_pressed() -> void:
	GameDialogs.livery_editor(cfg.livery, func(liv: Dictionary) -> bool:
		cfg.livery = liv
		_update_preview()
		return true, {"mode": cfg.mode, "primary": cfg.primary, "model": cfg.plane, "logo": Data.logo_texture(cfg.logo.id)})

func _auto_code(t: String) -> String:
	var words := t.strip_edges().to_upper().split(" ", false)
	var c := ""
	for w in words: c += w[0]
	if c.length() < 2 and words.size() > 0: c = words[0].substr(0, 2)
	return c.substr(0, 3)

func _fill_homes() -> void:
	home_opt.clear()
	var list := Data.AP_LIST.filter(func(a): return a.cc == cfg.country)
	list.sort_custom(func(x, y): return x.size > y.size)
	for a in list:
		home_opt.add_item("%s – %s (%s)%s" % [a.iata, a.city, a.name, "  ★ premium" if a.premium else ""])
		home_opt.set_item_metadata(home_opt.item_count - 1, a.iata)
	home_opt.select(0)
	cfg.home = home_opt.get_item_metadata(0)

func _fill_logos() -> void:
	Ui.clear(logos_box)
	for id in Data.LOGOS:
		var b := Button.new()
		b.icon = Data.logo_texture(id)
		b.expand_icon = true
		b.custom_minimum_size = Vector2(64, 64)
		b.toggle_mode = true
		b.button_pressed = cfg.logo.id == id
		b.pressed.connect(func():
			cfg.logo = {"type": "preset", "id": id}
			_fill_logos()
			_update_preview())
		logos_box.add_child(b)

func _fill_colors() -> void:
	Ui.clear(colors_box)
	for h in Data.HUES:
		var b := Button.new()
		b.custom_minimum_size = Vector2(40, 40)
		var st := StyleBoxFlat.new()
		st.bg_color = Color(h)
		st.set_corner_radius_all(20)
		if h == cfg.primary:
			st.border_color = Color.WHITE
			st.set_border_width_all(3)
		for k in ["normal", "hover", "pressed"]: b.add_theme_stylebox_override(k, st)
		b.pressed.connect(func():
			cfg.primary = h
			cfg.livery = {"pattern": cfg.livery.pattern, "colors": LiveryColors.sets(h)[0]}
			_fill_colors()
			_update_preview())
		colors_box.add_child(b)

func _fill_planes() -> void:
	Ui.clear(planes_box)
	var list: Array = Data.AC_LIST.filter(func(m): return m.starter and m.type == cfg.mode)
	if not list.any(func(m): return m.id == cfg.plane): cfg.plane = list[0].id
	for m: AircraftType in list:
		var b := Button.new()
		b.toggle_mode = true
		b.button_pressed = m.id == cfg.plane
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.text = "%s   ·   %s %s · %s km · %s" % [m.name, U.num(m.cap), "miejsc" if m.type == "pax" else "t", U.num(m.range_km), U.money(m.price)]
		b.pressed.connect(func():
			cfg.plane = m.id
			_fill_planes()
			_update_preview()
			_update_summary())
		planes_box.add_child(b)

func _update_summary() -> void:
	var m: AircraftType = Data.AC[cfg.plane]
	var bal := Data.bal
	var cost := m.price * bal.lease_deposit if lease_check.button_pressed else m.price
	if crew_check.button_pressed:
		cost += m.crew * bal.pilot_hire + bal.mech_hire
		if m.type == "pax": cost += ceili(m.cap / 50.0) * bal.cabin_hire
	var left := bal.start_cash - cost
	summary.text = "Na start: %s. Po zakupach zostanie Ci: %s%s" % [U.money(bal.start_cash), U.money(left),
		("  (leasing: %s / dzień)" % U.money(m.price * bal.lease_daily)) if lease_check.button_pressed else ""]
	summary.theme_type_variation = "Good" if left >= 0 else "Bad"

func _on_mode_selected(i: int) -> void:
	cfg.mode = "cargo" if i == 1 else "pax"
	_fill_planes()
	_update_preview()
	_update_summary()

func _on_country_selected(i: int) -> void:
	cfg.country = country_opt.get_item_metadata(i)
	_fill_homes()

func _on_home_selected(i: int) -> void:
	cfg.home = home_opt.get_item_metadata(i)

func _on_back_pressed() -> void:
	get_tree().current_scene.show_menu()

func _on_start_pressed() -> void:
	var nm := name_edit.text.strip_edges()
	var code := code_edit.text.strip_edges().to_upper()
	if nm.length() < 2 or code.length() < 2:
		Game.say("Podaj nazwę linii (min. 2 znaki) i kod (2–3 znaki).", "bad")
		Sfx.play("error")
		return
	Game.new_game({"name": nm.substr(0, 28), "code": code.substr(0, 3), "country": cfg.country, "home": cfg.home, "logo": cfg.logo,
		"primary": cfg.primary, "livery": cfg.livery.duplicate(true), "mode": cfg.mode})
	var ac := Game.buy_aircraft(cfg.plane, lease_check.button_pressed)
	if crew_check.button_pressed and not ac.is_empty():
		for i in Data.AC[cfg.plane].crew:
			var p := Game.hire_pilot()
			if not p.is_empty(): Game.assign_pilot(p, ac)
		Game.hire_staff("cabin", Game.cabin_need(ac))
		Game.hire_staff("mech", 1)
	Game.s.news = Game.s.news.slice(-1)
	Save.autosave()
	get_tree().current_scene.start_game()
	get_tree().current_scene.current.ask_tutorial()
