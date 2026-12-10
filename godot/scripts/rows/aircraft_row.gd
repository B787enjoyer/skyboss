extends PanelContainer
## Wiersz samolotu na liście floty. Wygląd zmienisz w scenes/rows/aircraft_row.tscn.

signal details_requested(ac: Dictionary)

var ac: Dictionary

func show_aircraft(a: Dictionary) -> void:
	ac = a
	var md := Game.model(a)
	if %Pic.shape != md.shape or %Pic.color1 != Color(Game.s.airline.livery.colors[0]) or %Pic.pattern != Game.s.airline.livery.pattern:
		%Pic.use_airline(Game.s.airline)
		%Pic.set_model(md)
	%Reg.text = a.reg
	%Model.text = md.name + (" · leasing" if a.leased else "")
	var r := Game.route(a.routeId)
	%Route.text = ("Trasa: %s ⇄ %s" % [r.from, r.to]) if not r.is_empty() else "Brak trasy"
	%Status.text = GameDialogs.status_text(a)
	%Condition.value = a.condition
	var fill := StyleBoxFlat.new()
	fill.bg_color = Ui.cond_color(a.condition)
	fill.set_corner_radius_all(4)
	%Condition.add_theme_stylebox_override("fill", fill)
	%Profit.text = "Zysk: " + U.money(a.stats.profit)
	%Profit.theme_type_variation = "Good" if a.stats.profit >= 0 else "Bad"

func _on_details_pressed() -> void:
	Sfx.play("click", 0.4)
	details_requested.emit(ac)
