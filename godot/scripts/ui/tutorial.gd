extends Control
## Samouczek krok po kroku: dymek z poleceniem i ramka wokół wskazanego elementu ekranu.

@onready var box: PanelContainer = %Box
@onready var text: RichTextLabel = %Text
@onready var step_label: Label = %StepLabel
@onready var next_btn: Button = %NextBtn
@onready var hint: Label = %Hint
@onready var frame: Panel = %Frame

var screen: Node   # GameScreen
var _t := 0.0

func _ready() -> void:
	visible = false
	mouse_filter = Control.MOUSE_FILTER_IGNORE

func _s() -> Dictionary:
	return Game.s

func steps() -> Array:
	var s := _s()
	var cargo := Game.mode == "cargo"
	var rec := recommend()
	var u := "ładunku" if cargo else "pasażerów"
	return [
		{"text": "👋 Witaj w [b]%s[/b]! Jestem Twoim doradcą. Pokażę Ci krok po kroku, jak uruchomić pierwszy lot i zarabiać." % s.airline.name},
		{"target": "topbar", "text": "To górny pasek: [b]gotówka[/b], [b]zadowolenie klientów[/b] (wpływa na sprzedaż biletów), [b]reputacja[/b], [b]data[/b] (miesiące zmieniają sezon) i [b]cena paliwa[/b]."},
		{"text": "To mapa świata. Twoja baza jest [color=#ffd54f]żółta[/color]. Lotniska ze [color=#ffd54f]złotą obwódką[/color] to [b]premium[/b] – bogatsi klienci, ale wyższe opłaty. Przeciągaj mapę, kółkiem albo dwoma palcami przybliżasz."},
		{"target": "tab:routes", "text": "Zacznijmy od trasy. Kliknij zakładkę [b]Trasy[/b].", "check": func(): return screen.tab == "routes"},
		{"target": "panel", "text": "Wybierz lotnisko docelowe z listy (albo kliknij je na mapie).%s Zobacz szacowany [b]zysk na lot[/b] i kliknij [b]Otwórz trasę[/b]." % ((" Polecam [b]%s (%s)[/b] – jest w zasięgu i ma dobry popyt." % [rec.city, rec.iata]) if not rec.is_empty() else ""), "check": func(): return s.routes.size() > 0},
		{"target": "tab:fleet", "text": "Trasa otwarta! Teraz przejdź do zakładki [b]Flota[/b].", "check": func(): return screen.tab == "fleet"},
		{"target": "panel", "text": "Kliknij [b]Szczegóły[/b] przy samolocie i wybierz mu trasę z listy. Od tej chwili będzie latał w tę i z powrotem sam.", "check": func(): return s.fleet.any(func(a): return a.routeId)},
		{"target": "tab:crew", "text": "Samolot potrzebuje załogi! Otwórz [b]Załoga[/b], zatrudnij brakujących pilotów (i kliknij [b]Auto-przydział[/b])%s." % ("" if cargo else " oraz [b]załogę kabinową[/b] (1 osoba na 50 miejsc)"), "skip": crew_ok, "check": crew_ok},
		{"target": "tab:map", "text": "Wróć na [b]Mapę[/b] i patrz, jak Twój samolot startuje ✈", "check": func(): return screen.tab == "map" and s.fleet.any(func(a): return a.status == "flying")},
		{"target": "speeds", "text": "Tu zmieniasz [b]prędkość czasu[/b] (Spacja = pauza)."},
		{"target": "tab:crew", "text": "W zakładce [b]Załoga[/b] wyślesz pilotów na [b]szkolenia[/b]: więcej zarobku, szybsze loty i lepsza obsługa %s. W hubie szkolenie jest tańsze." % u},
		{"target": "tab:fleet", "text": "We [b]Flocie[/b] zlecisz [b]serwis[/b] (w hubie taniej), [b]uziemisz[/b] samolot%s." % ("" if cargo else ", ustawisz [b]klasy w kabinie[/b], catering i Wi‑Fi")},
		{"target": "tab:ranking", "text": "Nie jesteś sam: na rynku działają [b]linie AI[/b], które mogą wejść na Twoje trasy i walczyć cenami. W [b]Rankingu[/b] sprawdzisz pozycję, osiągnięcia i [b]gale nagród[/b]."},
		{"target": "tab:market", "text": "Gdy uzbierasz gotówkę, kupuj kolejne samoloty na [b]Rynku[/b]. Możesz też wziąć [b]leasing[/b] albo [b]kredyt[/b] w Finansach."},
		{"target": "brand", "text": "Kliknij [b]nazwę linii[/b] albo ☰, żeby otworzyć [b]zapis gry[/b], [b]ustawienia[/b] i [b]konto[/b]."},
		{"text": "🎉 To wszystko! Rozwijaj siatkę połączeń, otwieraj nowe bazy i dbaj o zadowolenie klientów. Samouczek powtórzysz w menu ☰. Powodzenia, kapitanie!"},
	]

func crew_ok() -> bool:
	var s := _s()
	return s.fleet.all(func(a): return a.pilots.size() >= Game.model(a).crew) and s.staff.cabin.n >= Game.cabin_required()

func recommend() -> Dictionary:
	var s := _s()
	if s.fleet.is_empty(): return {}
	var ac: Dictionary = s.fleet[0]
	var hub: String = s.hubs[0]
	var best := {}
	var best_score := -INF
	for a in Data.AP_LIST:
		if a.iata == hub: continue
		if Game.dist(hub, a.iata) > Game.model(ac).range_km: continue
		var e := Game.estimate_leg(ac.model, hub, a.iata)
		if e.d < 120: continue
		var score: float = e.profit / (e.hours + Data.bal.turnaround_min / 60.0)
		if score > best_score:
			best_score = score
			best = a
	return best

func start() -> void:
	_s().tutorial = {"step": 0, "done": false}
	screen.open_tab("map")
	_render()

func stop() -> void:
	if Game.has_game(): _s().tutorial = {"done": true}
	visible = false

func resume() -> void:
	var tu: Dictionary = _s().get("tutorial", {})
	if tu.get("done", true): return
	_render()

func _cur() -> Dictionary:
	var st := steps()
	var i := int(_s().tutorial.get("step", 0))
	return st[i] if i < st.size() else {}

func _next() -> void:
	var st := steps()
	var i := int(_s().tutorial.step) + 1
	while i < st.size() and st[i].has("skip") and st[i].skip.call(): i += 1
	if i >= st.size():
		stop()
		Sfx.play("levelup", 0.6)
		return
	_s().tutorial.step = i
	Sfx.play("notify", 0.35)
	_render()

func _render() -> void:
	var st := steps()
	var i := int(_s().tutorial.step)
	var c: Dictionary = st[i]
	visible = true
	step_label.text = "Samouczek · krok %d/%d" % [i + 1, st.size()]
	text.text = c.text
	var has_check := c.has("check")
	hint.visible = has_check
	next_btn.visible = not has_check
	next_btn.text = "Zakończ" if i == st.size() - 1 else "Dalej →"
	_place.call_deferred()

func _target_control(c: Dictionary) -> Control:
	var t: String = c.get("target", "")
	if t == "": return null
	if t.begins_with("tab:"):
		for b in screen.nav.get_children():
			if b.get_meta("tab") == t.substr(4): return b if b.visible else screen.more_btn
	match t:
		"topbar": return screen.get_node("%HBox")
		"speeds": return screen.speeds
		"brand": return screen.get_node("%Brand")
		"panel": return screen.side if screen.side.visible else null
	return null

func _process(delta: float) -> void:
	if not visible: return
	if not Game.has_game() or _s().get("tutorial", {}).get("done", true):
		visible = false
		return
	_t += delta
	if _t < 0.25: return
	_t = 0
	var c := _cur()
	if c.is_empty():
		stop()
		return
	if c.has("check") and c.check.call():
		_next()
		return
	_place()

func _place() -> void:
	var c := _cur()
	var tc := _target_control(c)
	var vs := get_viewport_rect().size
	box.reset_size()
	var bs := box.size
	if tc == null or not tc.is_visible_in_tree():
		frame.visible = false
		box.position = (vs - bs) / 2
		return
	var r := tc.get_global_rect()
	frame.visible = true
	frame.position = r.position - Vector2(4, 4)
	frame.size = r.size + Vector2(8, 8)
	var p: Vector2
	if r.end.x + bs.x + 20 < vs.x: p = Vector2(r.end.x + 16, r.get_center().y - bs.y / 2)
	elif r.end.y + bs.y + 20 < vs.y: p = Vector2(r.get_center().x - bs.x / 2, r.end.y + 14)
	else: p = Vector2(r.get_center().x - bs.x / 2, r.position.y - bs.y - 14)
	box.position = Vector2(clampf(p.x, 8, vs.x - bs.x - 8), clampf(p.y, 64, vs.y - bs.y - 8))

func _on_next_pressed() -> void:
	_next()

func _on_skip_pressed() -> void:
	stop()
