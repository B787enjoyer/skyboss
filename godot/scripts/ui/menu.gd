extends Control
## Menu główne: kontynuacja, nowa gra, zapisy, kod zapisu, konto w chmurze.

@onready var continue_btn: Button = %Continue
@onready var slots: VBoxContainer = %Slots
@onready var account_box: VBoxContainer = %AccountBox
@onready var version_label: Label = %Version

func _ready() -> void:
	version_label.text = "Wersja Godot %s" % ProjectSettings.get_setting("application/config/version", "?")
	Cloud.user_changed.connect(_refresh)
	Cloud.remote_loaded.connect(_refresh)
	_refresh()
	if Cloud.logged_in():
		await Cloud.fetch_remote()
		if is_inside_tree(): _refresh()

func _main() -> Node:
	return get_tree().current_scene

func _refresh() -> void:
	var auto := Save.meta("auto")
	continue_btn.visible = not auto.is_empty()
	if not auto.is_empty():
		continue_btn.text = "▶  Kontynuuj: %s (dzień %d)" % [auto.name, auto.day]
	Ui.clear(slots)
	for i in range(1, Save.SLOTS + 1):
		var m := Save.meta(i)
		var row := Ui.hbox()
		var lbl := Ui.label(("Slot %d: %s · dzień %d · %s" % [i, m.name, m.day, U.money(m.cash)]) if not m.is_empty() else "Slot %d: pusty" % i, "" if not m.is_empty() else "Muted")
		lbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(lbl)
		if not m.is_empty():
			row.add_child(Ui.button("Wczytaj", func(): _load(Save.read(i))))
		slots.add_child(row)
	_refresh_account()

func _refresh_account() -> void:
	Ui.clear(account_box)
	if Cloud.logged_in():
		account_box.add_child(Ui.label("☁️ Zalogowano jako %s" % Cloud.user.name, "Good"))
		if not Cloud.remote.is_empty() and not Cloud.remote.meta.is_empty():
			var m: Dictionary = Cloud.remote.meta
			var row := Ui.hbox([Ui.label("W chmurze: %s · dzień %d · %s" % [m.name, m.day, U.money(m.cash)], "Muted", true)])
			row.add_child(Ui.button("⬇ Wczytaj", func(): _load(Cloud.remote_state())))
			account_box.add_child(row)
		account_box.add_child(Ui.button("Wyloguj", func(): Cloud.logout()))
	else:
		account_box.add_child(Ui.label("Zaloguj się, żeby grać tym samym zapisem na telefonie, komputerze i w przeglądarce.", "Muted", true))
		account_box.add_child(Ui.button("👤 Zaloguj / załóż konto", _login_dialog))

func _load(state: Dictionary) -> void:
	if state.is_empty():
		Game.say("Nie udało się wczytać zapisu.", "bad")
		return
	Game.load_state(state)
	_main().start_game()

func _on_continue_pressed() -> void:
	if Cloud.remote_newer():
		var box := Ui.vbox([Ui.label("W chmurze jest nowszy zapis niż na tym urządzeniu. Który wczytać?", "", true)])
		var m: Node
		box.add_child(Ui.hbox([
			Ui.button("To urządzenie", func(): m.close(); _load(Save.read("auto"))),
			Ui.spacer(),
			Ui.button("⬇ Z chmury", func(): m.close(); _load(Cloud.remote_state()), "Primary"),
		]))
		m = _main().show_modal("☁️ Zapis w chmurze", box)
		return
	_load(Save.read("auto"))

func _on_new_game_pressed() -> void:
	if not Save.meta("auto").is_empty():
		_main().confirm("Nowa gra zastąpi autozapis obecnej gry (sloty 1–3 zostaną). Kontynuować?", func(): _main().show_setup())
	else:
		_main().show_setup()

func _on_code_pressed() -> void:
	var te := TextEdit.new()
	te.custom_minimum_size = Vector2(0, 140)
	te.placeholder_text = "Wklej tutaj kod zapisu (SKYBOSS2|...|END) – działa też kod z wersji w przeglądarce."
	te.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	var box := Ui.vbox([te])
	var m: Node
	box.add_child(Ui.hbox([Ui.button("📋 Wklej ze schowka", func(): te.text = DisplayServer.clipboard_get()), Ui.spacer(),
		Ui.button("Wczytaj", func():
			var st := Save.decode(te.text)
			if st.is_empty():
				Game.say("To nie jest poprawny kod zapisu SkyBoss.", "bad")
				return
			m.close()
			_load(st), "Primary")]))
	m = _main().show_modal("📥 Wczytaj z kodu", box)

func _login_dialog() -> void:
	var name_e := LineEdit.new()
	name_e.placeholder_text = "Nazwa użytkownika"
	var pass_e := LineEdit.new()
	pass_e.placeholder_text = "Hasło (min. 6 znaków)"
	pass_e.secret = true
	var err := Ui.label("", "Bad", true)
	var box := Ui.vbox([Ui.label("To samo konto działa w wersji web i w aplikacji.", "Muted", true), name_e, pass_e, err])
	var m: Node
	var go := func(reg: bool):
		err.text = "Łączenie…"
		var e: String
		if reg: e = await Cloud.register(name_e.text, pass_e.text)
		else: e = await Cloud.login(name_e.text, pass_e.text)
		if e != "":
			err.text = e
			return
		m.close()
		Game.say("☁️ Zalogowano jako %s" % Cloud.user.name, "good")
	box.add_child(Ui.hbox([Ui.button("Załóż konto", func(): go.call(true)), Ui.spacer(), Ui.button("Zaloguj", func(): go.call(false), "Primary")]))
	m = _main().show_modal("👤 Konto SkyBoss", box, false, 420)

func _on_quit_pressed() -> void:
	get_tree().quit()
