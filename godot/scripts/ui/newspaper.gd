extends Control
## Gazeta „Kurier Lotniczy” – spada na ekran przy ważnych wydarzeniach. Czas gry stoi, dopóki czytasz.
## Wygląd (kolory papieru, czcionki) zmienisz w scenes/ui/newspaper.tscn.

signal finished

var pauses_game := true
var queue: Array = []

@onready var paper: PanelContainer = %Paper

func _ready() -> void:
	visible = false

func show_paper(p: Dictionary) -> void:
	queue.append(p)
	if not visible: _next()
	else: %Next.text = "Następna gazeta (%d) ▶" % queue.size()

func _next() -> void:
	if queue.is_empty():
		visible = false
		finished.emit()
		return
	var p: Dictionary = queue.pop_front()
	visible = true
	var s := Game.s
	var d := U.game_date(s.t)
	%Meta.text = "%s · Dzień %d, godz. %s:%s · Nr %d" % [World.date_label(), d.day, d.hh, d.mm, 1000 + d.day]
	%Headline.text = p.headline
	%Sub.text = p.sub
	%Icon.text = p.icon
	var a: Dictionary = p.get("a", {})
	%Caption.text = ("Fot. %s (%s) – archiwum redakcji" % [a.city, a.iata]) if not a.is_empty() else "Fot. archiwum redakcji"
	%Body.text = p.body
	%Effect.text = p.effect
	%ImpactBox.add_theme_stylebox_override("panel", _impact_box(p.get("bad", false)))
	var others: Array = s.news.filter(func(n): return not n.msg.begins_with(p.icon)).slice(0, 3)
	%Others.visible = others.size() > 0
	%Others.text = "W skrócie: " + "  •  ".join(others.map(func(n): return n.msg.substr(0, 90)))
	%Next.text = ("Następna gazeta (%d) ▶" % queue.size()) if queue.size() > 0 else "Wracam do gry ▶"
	var phone := get_viewport_rect().size.x < 700
	%Photo.visible = not phone
	# animacja: gazeta spada i obraca się
	paper.pivot_offset = paper.size / 2
	paper.rotation = deg_to_rad(-14)
	paper.scale = Vector2(0.4, 0.4)
	paper.modulate.a = 0
	var tw := create_tween().set_parallel().set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	tw.tween_property(paper, "rotation", deg_to_rad(-1.5), 0.5)
	tw.tween_property(paper, "scale", Vector2.ONE, 0.5)
	tw.tween_property(paper, "modulate:a", 1.0, 0.25)
	get_tree().create_timer(0.35).timeout.connect(func(): Sfx.play("paper", 0.9))

func _impact_box(bad: bool) -> StyleBoxFlat:
	var st := StyleBoxFlat.new()
	st.bg_color = Color("#f3d9d2") if bad else Color("#dfe9d6")
	st.border_color = Color("#8b2b1f") if bad else Color("#3d6b2f")
	st.border_width_left = 4
	st.set_content_margin_all(8)
	return st

func _on_next_pressed() -> void:
	Sfx.play("click", 0.4)
	_next()
