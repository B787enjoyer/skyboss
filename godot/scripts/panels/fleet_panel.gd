extends GamePanel
## Flota: lista samolotów ze stanem, trasą i przyciskiem szczegółów.

const ROW := preload("res://scenes/rows/aircraft_row.tscn")

func refresh() -> void:
	var L := list()
	var s := Game.s
	if L.get_child_count() == s.fleet.size() and s.fleet.size() > 0:
		# tylko aktualizacja istniejących wierszy (bez przebudowy – płynniej)
		for i in s.fleet.size(): L.get_child(i).show_aircraft(s.fleet[i])
		return
	Ui.clear(L)
	if s.fleet.is_empty():
		L.add_child(Ui.label("Nie masz jeszcze samolotów. Kup pierwszy w zakładce Rynek.", "Muted", true))
		return
	for ac in s.fleet:
		var row := ROW.instantiate()
		L.add_child(row)
		row.show_aircraft(ac)
		row.details_requested.connect(func(a): screen.show_aircraft(a))

func _on_buybtn_pressed() -> void:
	screen.open_tab("market")

func _on_autobtn_pressed() -> void:
	Game.auto_assign()

func _on_hangarbtn_pressed() -> void:
	GameDialogs.hangar()
