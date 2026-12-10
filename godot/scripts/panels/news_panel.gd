extends GamePanel
## Wiadomości: ostatnie wydarzenia w Twojej linii i na świecie.

func refresh() -> void:
	var L := list()
	Ui.clear(L)
	for n in Game.s.news:
		var d := U.game_date(n.t)
		var row := Ui.hbox([Ui.label("D%d %s:%s" % [d.day, d.hh, d.mm], "Muted"), Ui.label(n.msg, {"good": "Good", "bad": "Bad"}.get(n.kind, ""), true)])
		L.add_child(row)
