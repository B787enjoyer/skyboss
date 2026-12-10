extends PanelContainer
## Konsola (klawisz ~ albo F2). Komenda /admin123 odblokowuje panel admina.

@onready var log_label: RichTextLabel = %Log
@onready var input: LineEdit = %Input

func _ready() -> void:
	input.text_submitted.connect(_run)
	log_line("SkyBoss – konsola. Wpisz /help", "muted")

func focus_input() -> void:
	input.grab_focus.call_deferred()

func log_line(text: String, kind := "") -> void:
	var col: String = {"ok": "#66bb6a", "err": "#ef5350", "muted": "#8aa4c2"}.get(kind, "#e6eef8")
	log_label.append_text("[color=%s]%s[/color]\n" % [col, text.replace("[", "[lb]")])

func _main() -> Node:
	return get_tree().current_scene

func _need_game() -> bool:
	if not Game.has_game():
		log_line("Najpierw rozpocznij grę.", "err")
		return false
	return true

func _need_admin() -> bool:
	if not _need_game(): return false
	if not Game.s.get("adminUnlocked", false):
		log_line("Nieznana komenda. Wpisz /help", "err")
		return false
	return true

func _run(text: String) -> void:
	input.clear()
	text = text.strip_edges()
	if text == "": return
	log_line("> " + text, "muted")
	var parts := text.split(" ", false)
	var cmd := parts[0].to_lower()
	var args := parts.slice(1)
	match cmd:
		"/help":
			log_line("/help – pomoc, /clear – wyczyść, /save – zapisz grę")
			if Game.has_game() and Game.s.get("adminUnlocked", false):
				log_line("Admin: /admin, /money <kwota>, /sat <0-100>, /skip <dni>, /fuel <cena>, /event <id>")
		"/clear": log_label.clear()
		"/save":
			if _need_game():
				Save.autosave()
				log_line("Zapisano.", "ok")
		"/admin123":
			if _need_game():
				Game.s.adminUnlocked = true
				log_line("🔓 Panel admina odblokowany. /help pokaże komendy.", "ok")
				_admin_panel()
		"/admin":
			if _need_admin(): _admin_panel()
		"/money":
			if _need_admin():
				if args.is_empty() or not args[0].is_valid_float():
					log_line("Użycie: /money 1000000", "err")
					return
				Game.book("admin", float(args[0]))
				log_line("Dodano " + U.money(float(args[0])), "ok")
				Game.emit_change()
		"/sat":
			if _need_admin():
				Game.s.satisfaction = clampf(float(args[0]) if args.size() else 0.0, 0, 100)
				log_line("Zadowolenie = %d" % Game.s.satisfaction, "ok")
				Game.emit_change()
		"/skip":
			if _need_admin():
				var d := clampi(int(args[0]) if args.size() else 1, 1, 30)
				Game.advance(d * 1440)
				log_line("Przewinięto %d dni." % d, "ok")
				Game.emit_change()
		"/fuel":
			if _need_admin():
				Game.s.fuelPrice = clampf(float(args[0]) if args.size() else Data.bal.fuel_base, 0.1, 5)
				log_line("Paliwo = $%.2f" % Game.s.fuelPrice, "ok")
		"/event":
			if _need_admin():
				if args.is_empty():
					log_line("Wydarzenia: " + ", ".join(Events.IDS))
					return
				var mine := World.my_airports()
				var ok := Events.fire(args[0], Data.AP[U.pick(mine)])
				log_line("✔ Wydarzenie uruchomione." if ok else "Nie da się uruchomić tego wydarzenia.", "ok" if ok else "err")
		_:
			log_line("Nieznana komenda. Wpisz /help", "err")

func _admin_panel() -> void:
	var main := _main()
	var box := Ui.vbox([Ui.label("Szybkie akcje admina:", "Muted")])
	var amounts := [1e6, 10e6, 100e6, 1e9]
	var row := Ui.hbox()
	for a in amounts:
		row.add_child(Ui.button("+" + U.money(a), func():
			Game.book("admin", a)
			Game.emit_change()
			Game.say("Dodano " + U.money(a), "good")))
	box.add_child(row)
	box.add_child(Ui.hbox([
		Ui.button("Zadowolenie 100%", func(): Game.s.satisfaction = 100; Game.emit_change()),
		Ui.button("Reputacja 100", func(): Game.s.reputation = 100; Game.emit_change()),
	]))
	box.add_child(Ui.hbox([
		Ui.button("+1 dzień", func(): Game.advance(1440); Game.emit_change()),
		Ui.button("+5 dni", func(): Game.advance(1440 * 5); Game.emit_change()),
		Ui.button("Napraw całą flotę", func():
			for ac in Game.s.fleet: ac.condition = 100
			Game.emit_change()),
	]))
	box.add_child(Ui.hbox([
		Ui.button("Wypłać kredyt", func(): Game.s.loan = 0; Game.emit_change()),
		Ui.button("Paliwo tanie", func(): Game.s.fuelPrice = 0.5; Game.emit_change()),
	]))
	main.show_modal("🛠️ Panel admina", box)

func _on_close_pressed() -> void:
	visible = false
