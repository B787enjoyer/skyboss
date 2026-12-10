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
		var b := Button.new()
		b.text = "%s %s" % [t.icon, t.name]
		b.toggle_mode = true
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.clip_text = true
		b.focus_mode = Control.FOCUS_NONE  # na telefonie fokus zostawiał podświetlony przycisk po zmianie zakładki
		b.set_meta("tab", t.id)
		b.pressed.connect(func(): open_tab(t.id))
		nav.add_child(b)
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
	%DateLabel.text = ("Dzień %d" % d.day) if phone else "Dzień %d · %s" % [d.day, World.date_label()]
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
	for b in nav.get_children(): b.button_pressed = b.get_meta("tab") == id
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
	for b in nav.get_children():
		var t: String = b.get_meta("tab")
		for x in TABS:
			if x.id == t: b.text = x.icon if phone else "%s %s" % [x.icon, x.name]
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
