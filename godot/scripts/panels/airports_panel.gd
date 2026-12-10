extends GamePanel
## Lotniska: Twoje bazy i ich rozbudowa (terminal, gate'y, salonik, MRO, cargo, paliwo).

func refresh() -> void:
	var L := list()
	Ui.clear(L)
	var s := Game.s
	for iata in s.hubs: L.add_child(_hub_card(iata))
	L.add_child(Ui.label("Nową bazę otworzysz, klikając lotnisko na mapie.", "Muted", true))

func _hub_card(iata: String) -> Control:
	var v := Ui.vbox()
	var h := Hubs.ensure(iata)
	v.add_child(Ui.hbox([Ui.label("🏢 " + Ui.airport_name(iata), "Big"), Ui.spacer(), Ui.button("🏗️ Rozbuduj (3D)", func(): GameDialogs.hub3d(iata), "Primary")]))
	var cong := Hubs.congestion(iata)
	v.add_child(Ui.label("Samoloty na trasach z hubu: %d · stanowiska: %d%s" % [Hubs.based(iata), Hubs.gates(iata), " · ⚠ korki!" if cong > 0 else ""], "Bad" if cong > 0 else "Muted", true))
	if h.build:
		v.add_child(Ui.hbox([Ui.label("🏗️ Budowa: %s poz. %d" % [Hubs.UPG[h.build.key].name, h.build.lvl], "Gold"), Ui.bar(Hubs.progress(iata) * 100, 100, Color("#ffd54f"))]))
	for k in Hubs.KEYS:
		var u: Dictionary = Hubs.UPG[k]
		var l: int = int(h[k])
		var row := Ui.vbox([], 2)
		row.add_child(Ui.hbox([Ui.label("%s %s – poziom %d/%d" % [u.icon, u.name, l, u.max]), Ui.spacer()]))
		row.add_child(Ui.label(Hubs.effect_text(k, maxi(l, 1)) if l > 0 else u.desc, "Muted", true))
		var why := Hubs.can_build(iata, k)
		if l < u.max:
			var c := Hubs.cost(iata, k, l + 1)
			row.get_child(0).add_child(Ui.button("Rozbuduj: %s, %d dni" % [U.money(c), u.days[l + 1]], func(): Hubs.start_build(iata, k), "", why != ""))
			if why != "" and why != "Maksymalny poziom": row.add_child(Ui.label(why, "Muted"))
		v.add_child(row)
	return Ui.card(v)
