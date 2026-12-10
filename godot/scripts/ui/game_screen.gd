extends Control
## Ekran gry: górny pasek, mapa, panel boczny z zakładkami, pasek wiadomości.

const TABS := [
	{"id": "map", "icon": "🗺️", "name": "Mapa"},
	{"id": "fleet", "icon": "✈️", "name": "Flota", "scene": "res://scenes/panels/fleet_panel.tscn"},
	{"id": "routes", "icon": "🛫", "name": "Trasy", "scene": "res://scenes/panels/routes_panel.tscn"},
	{"id": "crew", "icon": "👨‍✈️", "name": "Załoga", "scene": "res://scenes/panels/crew_panel.tscn"},
	{"id": "market", "icon": "🛒", "name": "Rynek", "scene": "res://scenes/panels/market_panel.tscn"},
	{"id": "airports", "icon": "🏢", "name": "Lotniska", "scene": "res://scenes/panels/airports_panel.tscn"},
	{"id": "ranking", "icon": "🏆", "name": "Ranking", "scene": "res://scenes/panels/ranking_panel.tscn"},
	{"id": "finance", "icon": "💰", "name": "Finanse", "scene": "res://scenes/panels/finance_panel.tscn"},
	{"id": "news", "icon": "📰", "name": "Wiadomości", "scene": "res://scenes/panels/news_panel.tscn"},
]
## Szerokość ekranu, poniżej której panel zasłania mapę (telefon)
@export var phone_width := 900.0

@onready var map: WorldMap = %Map
@onready var side: PanelContainer = %SidePanel
@onready var panel_title: Label = %PanelTitle
@onready var panel_host: Control = %PanelHost
@onready var nav: HBoxContainer = %Nav
@onready var ticker: Label = %Ticker
@onready var speeds: HBoxContainer = %Speeds

var tab := "map"
var phone := false
var panel: GamePanel
var tutorial: Control
var _refresh_t := 0.0
var _need_refresh := false
var _panels := {}   # utworzone panele zakładek (id -> GamePanel)

func is_game_screen() -> bool:
	return true

func _ready() -> void:
	for t in TABS:
		var b := NavButton.new(t.icon, t.name)
		b.set_meta("tab", t.id)
		b.pressed.connect(func(): open_tab(t.id))
		nav.add_child(b)
	more_btn = NavButton.new("☰", "Więcej")
	more_btn.set_meta("tab", "more")
	more_btn.pressed.connect(_toggle_more)
	nav.add_child(more_btn)
	_build_more_sheet()
	Game.news_added.connect(func(_m, _k):
		if tab != "news": _set_news_badge(true))
	for sp in Data.bal.speeds:
		var b := Button.new()
		b.text = "⏸" if sp == 0 else "▶" if sp == 1 else "▶▶" if sp == 2 else "x%d" % sp
		b.toggle_mode = true
		b.tooltip_text = "Pauza (spacja)" if sp == 0 else "Prędkość x%d" % sp
		b.focus_mode = Control.FOCUS_NONE
		b.set_meta("speed", sp)
		b.pressed.connect(func(): set_speed(sp))
		speeds.add_child(b)
	Game.changed.connect(func(): _need_refresh = true)
	Game.news_added.connect(_on_news)
	map.airport_clicked.connect(show_airport)
	map.aircraft_clicked.connect(func(id): show_aircraft(Game.aircraft(id)))
	map.focus_on(Game.s.hubs[0], 6.0)
	get_viewport().size_changed.connect(_apply_layout)
	open_tab("map")
	_update_top()
	if Game.s.news.size() > 0: ticker.text = Game.s.news[0].msg
	tutorial = load("res://scenes/ui/tutorial.tscn").instantiate()
	tutorial.screen = self
	add_child(tutorial)
	tutorial.resume.call_deferred()
	_prewarm()

## Po starcie po cichu przygotowujemy panele (po jednym na klatkę), żeby pierwsze otwarcie zakładki nie czekało.
func _prewarm() -> void:
	for t in TABS:
		await get_tree().create_timer(0.15).timeout
		if not is_inside_tree(): return
		if not t.has("scene") or _panels.has(t.id): continue
		var p: GamePanel = load(t.scene).instantiate()
		p.screen = self
		p.visible = false
		panel_host.add_child(p)
		_panels[t.id] = p
		p.refresh()

func ask_tutorial() -> void:
	var main := get_tree().current_scene
	var box := Ui.vbox([Ui.label("Chcesz, żebym przeprowadził Cię krok po kroku przez pierwsze minuty gry?", "", true)])
	var m: Node
	box.add_child(Ui.hbox([Ui.spacer(), Ui.button("Nie, dzięki", func():
		m.close()
		Game.s.tutorial = {"done": true}), Ui.button("Tak, pokaż!", func():
		m.close()
		tutorial.start(), "Primary")]))
	m = main.show_modal("🎓 Samouczek", box, true, 440)

func _process(delta: float) -> void:
	_refresh_t += delta
	_update_top()
	if panel == null or _interacting(): return
	# Gdy czas płynie, gra zmienia się co klatkę – przebudowa panelu co chwilę bardzo spowalniała telefon.
	# Dlatego: zaraz po kliknięciu (akcja gracza) albo na pauzie – szybko; w trakcie gry – co kilka sekund.
	var wait := 0.25 if (Game.s.speed == 0 or _clicked) else refresh_interval
	if _need_refresh and _refresh_t > wait or panel.live and _refresh_t > refresh_interval:
		_refresh_t = 0
		_need_refresh = false
		_clicked = false
		panel.refresh()

## Jak często (sekundy) odświeżać otwarty panel, gdy czas gry płynie
@export var refresh_interval := 3.0
var _clicked := false

func _input(e: InputEvent) -> void:
	if (e is InputEventMouseButton or e is InputEventScreenTouch) and not e.pressed:
		_clicked = true

## Nie przebudowujemy panelu, gdy gracz właśnie coś w nim robi (wpisuje, przesuwa suwak, ma otwartą listę)
func _interacting() -> bool:
	if Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT): return true
	var f := get_viewport().gui_get_focus_owner()
	if f and (f is LineEdit or f is Slider) and panel.is_ancestor_of(f): return true
	for c in panel.find_children("*", "OptionButton", true, false):
		if (c as OptionButton).get_popup().visible: return true
	return false

func _update_top() -> void:
	var s := Game.s
	%BrandName.text = s.airline.name
	%BrandMode.text = ("📦 Cargo" if Game.mode == "cargo" else "🧳 Pasażerskie") + " · " + s.airline.code
	var logo: Dictionary = s.airline.logo
	if %BrandLogo.texture == null: %BrandLogo.texture = Data.airline_logo(logo)
	%Cash.text = U.money(s.cash)
	%Cash.theme_type_variation = "Bad" if s.cash < 0 else "Big"
	%Sat.text = "%d%%" % roundi(s.satisfaction)
	%Sat.add_theme_color_override("font_color", Ui.cond_color(s.satisfaction))
	%Rep.text = "%d" % roundi(s.reputation)
	var d := U.game_date(s.t)
	%DateLabel.text = World.date_short() if phone else "Dzień %d · %s" % [d.day, World.date_label()]
	%Time.text = "%s:%s" % [d.hh, d.mm]
	%Fuel.text = "$%.2f/kg" % s.fuelPrice
	for b in speeds.get_children(): b.button_pressed = b.get_meta("speed") == int(s.speed)

func set_speed(sp: int) -> void:
	Game.s.speed = sp

func toggle_pause() -> void:
	set_speed(0 if Game.s.speed > 0 else 1)

func _on_news(msg: String, _kind: String) -> void:
	ticker.text = msg

func open_tab(id: String) -> void:
	tab = id
	_close_more()
	if id == "news": _set_news_badge(false)
	_update_nav()
	if panel:
		panel.visible = false
		panel = null
	var t: Dictionary = {}
	for x in TABS:
		if x.id == id: t = x
	if id == "map" or not t.has("scene"):
		side.visible = false
	else:
		# Panele tworzymy raz i potem tylko ukrywamy/pokazujemy – przełączanie zakładek jest natychmiastowe.
		if not _panels.has(id):
			var p: GamePanel = load(t.scene).instantiate()
			p.screen = self
			panel_host.add_child(p)
			_panels[id] = p
		panel = _panels[id]
		panel.visible = true
		panel_title.text = "%s %s" % [t.icon, t.name]
		side.visible = true
		panel.refresh()
		_need_refresh = false
		_refresh_t = 0
	_apply_layout()

func _apply_layout() -> void:
	var w := get_viewport_rect().size.x
	phone = w < phone_width
	%HBox.add_theme_constant_override("separation", 8 if phone else 18)
	map.visible = not (phone and side.visible)
	side.size_flags_horizontal = Control.SIZE_EXPAND_FILL if phone else Control.SIZE_FILL
	side.custom_minimum_size.x = 0.0 if phone else minf(520.0, w * 0.45)
	_update_nav()
	%Stats2.visible = not phone
	%BrandText.visible = not phone
	%Brand.custom_minimum_size.x = 48.0 if phone else 220.0

func _on_close_panel_pressed() -> void:
	open_tab("map")

func _on_menu_pressed() -> void:
	GameDialogs.airline_menu(self)

func _on_brand_pressed() -> void:
	GameDialogs.airline_menu(self)

# ---------------------------------------------------------------- okienka
func show_airport(iata: String) -> void:
	GameDialogs.airport(self, iata)

func show_aircraft(ac: Dictionary) -> void:
	if not ac.is_empty(): GameDialogs.aircraft(self, ac)

# ---------------------------------------------------------------- dolny pasek
## Zakładki widoczne na pasku telefonu; reszta jest pod "Więcej"
@export var phone_tabs: PackedStringArray = ["map", "fleet", "routes", "market"]
var more_btn: NavButton
var more_sheet: Control
var _news_unread := false

func _update_nav() -> void:
	var in_more := phone and not tab in phone_tabs
	for b in nav.get_children():
		var t: String = b.get_meta("tab")
		if b == more_btn:
			b.visible = phone
			b.button_pressed = in_more or (more_sheet != null and more_sheet.visible)
			b.set_badge(_news_unread and phone and not "news" in phone_tabs)
			# gdy otwarta jest zakładka spod "Więcej", przycisk pokazuje jej ikonę
			var ic := "☰"
			if in_more:
				for x in TABS:
					if x.id == tab: ic = x.icon
			b.set_icon_text(ic)
		else:
			b.visible = not phone or t in phone_tabs
			b.button_pressed = t == tab
			if t == "news": b.set_badge(_news_unread)
	if more_sheet:
		for b in more_sheet.find_children("*", "NavButton", true, false):
			b.button_pressed = b.get_meta("tab") == tab
			if b.get_meta("tab") == "news": b.set_badge(_news_unread)

func _set_news_badge(on: bool) -> void:
	_news_unread = on
	_update_nav()

func _build_more_sheet() -> void:
	more_sheet = Control.new()
	more_sheet.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	more_sheet.visible = false
	add_child(more_sheet)
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.45)
	dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	dim.gui_input.connect(func(e):
		if (e is InputEventMouseButton or e is InputEventScreenTouch) and e.pressed: _close_more())
	more_sheet.add_child(dim)
	var card := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color("#13233a")
	sb.border_color = Color("#24405f")
	sb.set_border_width_all(1)
	sb.corner_radius_top_left = 16
	sb.corner_radius_top_right = 16
	sb.content_margin_left = 12
	sb.content_margin_right = 12
	sb.content_margin_top = 12
	sb.content_margin_bottom = 12
	card.add_theme_stylebox_override("panel", sb)
	card.name = "Card"
	more_sheet.add_child(card)
	var v := VBoxContainer.new()
	card.add_child(v)
	v.add_child(Ui.label("Więcej", "Muted"))
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 6)
	grid.add_theme_constant_override("v_separation", 6)
	v.add_child(grid)
	for t in TABS:
		if t.id in phone_tabs: continue
		var b := NavButton.new(t.icon, t.name)
		b.custom_minimum_size = Vector2(0, 64)
		b.name_label.add_theme_font_size_override("font_size", 13)
		b.set_meta("tab", t.id)
		b.pressed.connect(func(): open_tab(t.id))
		grid.add_child(b)

func _toggle_more() -> void:
	if more_sheet.visible: _close_more()
	else:
		more_sheet.visible = true
		var card: Control = more_sheet.get_node("Card")
		var bar: Control = %NavBar
		card.reset_size()
		var w := size.x
		card.size.x = w
		card.position = Vector2(0, bar.global_position.y - global_position.y - card.get_combined_minimum_size().y)
		_update_nav()

func _close_more() -> void:
	if more_sheet and more_sheet.visible:
		more_sheet.visible = false
		_update_nav()
