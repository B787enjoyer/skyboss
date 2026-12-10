extends GamePanel
## Ranking linii, nagrody roczne i osiągnięcia.

func refresh() -> void:
	var L := list()
	Ui.clear(L)
	var s := Game.s
	L.add_child(Ui.label("Ranking wg reputacji · punktualność %d%%" % roundi(Rivals.otp()), "Muted"))
	var grid := GridContainer.new()
	grid.columns = 6
	grid.add_theme_constant_override("h_separation", 14)
	for h in ["#", "Linia", "Reputacja", "Zadowol.", "Flota", "Trasy"]: grid.add_child(Ui.label(h, "Muted"))
	var i := 1
	for r in Rivals.ranking():
		var var_ := "Gold" if r.me else ""
		grid.add_child(Ui.label(str(i), var_))
		var nm := Ui.label(("⭐ " if r.me else "") + r.name, var_)
		nm.add_theme_color_override("font_color", Color("#ffd54f") if r.me else Color(r.color).lightened(0.3))
		grid.add_child(nm)
		grid.add_child(Ui.label("%d" % roundi(r.rep), var_))
		grid.add_child(Ui.label("%d%%" % roundi(r.sat), var_))
		grid.add_child(Ui.label(str(r.fleet), var_))
		grid.add_child(Ui.label(str(r.routes), var_))
		i += 1
	L.add_child(Ui.card(grid))
	if s.awardLog.size() > 0:
		var aw := Ui.vbox([Ui.label("🏆 Gale lotnictwa", "Big")])
		for e in s.awardLog.slice(-5):
			for r in e.res: aw.add_child(Ui.label("Rok %d · %s: %s" % [e.year, r.cat, r.winner], "Gold" if r.me else "Muted"))
		L.add_child(Ui.card(aw))
	var ach := Ui.vbox([Ui.label("🏅 Osiągnięcia %d/%d" % [s.achievements.size(), Rivals.ACH.size()], "Big")])
	for a in Rivals.ACH:
		var got: bool = s.achievements.has(a.id)
		ach.add_child(Ui.label("%s %s – %s%s" % ["✅" if got else "⬜", a.name, a.desc, (" · nagroda " + U.money(a.prize)) if a.prize else ""], "Good" if got else "Muted", true))
	L.add_child(Ui.card(ach))
