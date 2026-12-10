extends Control
## Główna scena: przełącza ekrany (menu, zakładanie linii, gra), liczy czas gry,
## autozapis, komunikaty (toasty), okienka i konsolę.

const MENU := preload("res://scenes/menu.tscn")
const SETUP := preload("res://scenes/setup.tscn")
const GAME_SCREEN := preload("res://scenes/game_screen.tscn")
const MODAL := preload("res://scenes/ui/modal.tscn")
const NEWSPAPER := preload("res://scenes/ui/newspaper.tscn")

## Co ile sekund realnego czasu zapisywać grę
@export var autosave_seconds := 30.0

@onready var screen_host: Control = %ScreenHost
@onready var toasts: VBoxContainer = %Toasts
@onready var console: Control = %Console
@onready var modal_layer: Control = %ModalLayer

var current: Node
var _autosave_t := 0.0
var newspaper: Control
var _speed_before_paper := 1

func _ready() -> void:
	Game.toast.connect(show_toast)
	Game.day_passed.connect(func(_d): Save.autosave())
	newspaper = NEWSPAPER.instantiate()
	add_child(newspaper)
	move_child(newspaper, modal_layer.get_index() + 1)
	newspaper.finished.connect(func(): if Game.has_game(): Game.s.speed = _speed_before_paper)
	Events.paper.connect(_on_paper)
	get_tree().set_auto_accept_quit(false)
	get_window().size_changed.connect(_fit_window)
	_fit_window()
	show_menu()

## Telefon w pionie: węższy obszar roboczy (480 px), żeby napisy były czytelne
func _fit_window() -> void:
	var w := get_window()
	var portrait := w.size.y > w.size.x
	var target := Vector2i(480, 800) if portrait else Vector2i(1280, 720)
	if w.content_scale_size != target: w.content_scale_size = target
	_apply_safe_area.call_deferred()

## Na telefonie gra rysuje się na całym ekranie (bez czarnych pasków). Odsuwamy interfejs
## od wycięcia na aparat i zaokrąglonych rogów, żeby nic nie było zasłonięte.
func _apply_safe_area() -> void:
	if not OS.has_feature("mobile"): return
	var win := Vector2(DisplayServer.window_get_size())
	if win.x <= 0 or win.y <= 0: return
	var safe := Rect2(DisplayServer.get_display_safe_area())
	var k := get_viewport_rect().size.y / win.y
	offset_left = safe.position.x * k
	offset_top = safe.position.y * k
	offset_right = -maxf(0.0, win.x - safe.end.x) * k
	offset_bottom = -maxf(0.0, win.y - safe.end.y) * k

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST:
		Save.autosave()
		get_tree().quit()
	elif what == NOTIFICATION_WM_GO_BACK_REQUEST:
		go_back()
	elif what == NOTIFICATION_APPLICATION_PAUSED or what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		Save.autosave()
		if Cloud.pending: Cloud.flush()

func _process(delta: float) -> void:
	if Game.has_game() and current and current.has_method("is_game_screen") and not paused_by_modal():
		var sp: float = Game.s.speed
		if sp > 0: Game.advance(minf(delta, 0.25) * Data.bal.game_min_per_sec * sp)
		_autosave_t += delta
		if _autosave_t >= autosave_seconds:
			_autosave_t = 0
			Save.autosave()

func _on_paper(p: Dictionary) -> void:
	if not newspaper.visible: _speed_before_paper = maxi(1, int(Game.s.speed))
	Game.s.speed = 0
	newspaper.show_paper(p)

## Przycisk „wstecz” na Androidzie: zamyka gazetę/okienko/konsolę, potem wraca do menu, a z menu wychodzi z gry
func go_back() -> void:
	if newspaper.visible:
		newspaper._on_next_pressed()
	elif console.visible:
		toggle_console()
	elif modal_layer.get_child_count() > 0:
		modal_layer.get_child(modal_layer.get_child_count() - 1).close()
	elif current and current.has_method("is_game_screen") and current.more_sheet.visible:
		current._close_more()
	elif current and current.has_method("is_game_screen") and current.tab != "map":
		current.open_tab("map")
	elif current and current.has_method("is_game_screen"):
		confirm("Wyjść do menu głównego? Gra zostanie zapisana.", exit_to_menu, "Wyjdź")
	elif current and current.scene_file_path == SETUP.resource_path:
		show_menu()
	else:
		Save.autosave()
		get_tree().quit()

func paused_by_modal() -> bool:
	if newspaper and newspaper.visible: return true
	for c in modal_layer.get_children():
		if c.get("pauses_game"): return true
	return false

func _set_screen(n: Node) -> void:
	if current: current.queue_free()
	current = n
	screen_host.add_child(n)

func show_menu() -> void:
	_set_screen(MENU.instantiate())

func show_setup() -> void:
	_set_screen(SETUP.instantiate())

func start_game() -> void:
	_set_screen(GAME_SCREEN.instantiate())
	Game.game_started.emit()
	Game.emit_change()

func exit_to_menu() -> void:
	Save.autosave()
	Cloud.flush()
	Game.close_game()
	close_all_modals()
	newspaper.queue.clear()
	newspaper.visible = false
	show_menu()

# ---------------------------------------------------------------- toasty
func show_toast(msg: String, kind := "info") -> void:
	var p := PanelContainer.new()
	p.theme_type_variation = "Card"
	var l := Label.new()
	l.text = msg
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size.x = 280
	if kind == "good": l.theme_type_variation = "Good"
	elif kind == "bad": l.theme_type_variation = "Bad"
	p.add_child(l)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	toasts.add_child(p)
	# najstarsze toasty usuwamy od razu (queue_free nie zmienia liczby dzieci w tej samej klatce)
	while toasts.get_child_count() > 4:
		var old := toasts.get_child(0)
		toasts.remove_child(old)
		old.queue_free()
	var tw := p.create_tween()
	tw.tween_interval(3.5)
	tw.tween_property(p, "modulate:a", 0.0, 0.6)
	tw.tween_callback(p.queue_free)

# ---------------------------------------------------------------- okienka
## Pokazuje okienko z tytułem i zawartością. Zwraca węzeł okienka (ma metodę close()).
func show_modal(title: String, content: Control, pauses := false, width := 520.0) -> Node:
	var m := MODAL.instantiate()
	modal_layer.add_child(m)
	m.setup(title, content, width)
	m.pauses_game = pauses
	return m

func close_all_modals() -> void:
	for c in modal_layer.get_children(): c.queue_free()

func confirm(text: String, on_yes: Callable, yes_text := "Tak") -> void:
	var box := Ui.vbox([Ui.label(text, "", true)])
	var m: Node
	var row := Ui.hbox([Ui.spacer(), Ui.button("Anuluj", func(): m.close()), Ui.button(yes_text, func():
		m.close()
		on_yes.call(), "Primary")])
	box.add_child(row)
	m = show_modal("Potwierdź", box, false, 420)

func toggle_console() -> void:
	console.visible = not console.visible
	if console.visible: console.focus_input()

func _unhandled_input(e: InputEvent) -> void:
	if e is InputEventKey and e.pressed and not e.echo:
		if e.keycode == KEY_QUOTELEFT or e.keycode == KEY_F2:
			toggle_console()
			get_viewport().set_input_as_handled()
		elif e.keycode == KEY_ESCAPE and modal_layer.get_child_count() > 0:
			modal_layer.get_child(modal_layer.get_child_count() - 1).close()
			get_viewport().set_input_as_handled()
		elif e.keycode == KEY_SPACE and Game.has_game() and current and current.has_method("is_game_screen"):
			current.toggle_pause()
			get_viewport().set_input_as_handled()
