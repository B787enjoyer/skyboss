extends GamePanel
## Załoga: piloci (zatrudnianie, przydział, szkolenia), załoga kabinowa, mechanicy.

func refresh() -> void:
	var L := list()
	Ui.clear(L)
	var s := Game.s
	var bal := Data.bal
	# ---- zespoły
	for kind in ["cabin", "mech"]:
		var st: Dictionary = s.staff[kind]
		var need := Game.cabin_required() if kind == "cabin" else Game.mech_required()
		if kind == "cabin" and Game.mode == "cargo": continue
		var v := Ui.vbox()
		var nm := "🧑‍✈️ Załoga kabinowa" if kind == "cabin" else "🛠️ Mechanicy"
		v.add_child(Ui.label("%s: %d / potrzeba %d · poziom %d%s" % [nm, st.n, need, st.lvl, " · szkolenie trwa" if st.training else ""], "Big", true))
		if st.n < need: v.add_child(Ui.label("⚠ Za mało osób – " + ("część samolotów nie poleci" if kind == "cabin" else "samoloty szybciej się zużywają"), "Bad", true))
		var hire_cost := bal.cabin_hire if kind == "cabin" else bal.mech_hire
		var sal := bal.cabin_salary if kind == "cabin" else bal.mech_salary
		v.add_child(Ui.label("Zatrudnienie %s/os., pensja %s/dzień" % [U.money(hire_cost), U.money(sal)], "Muted"))
		v.add_child(Ui.hbox([
			Ui.button("+1", func(): Game.hire_staff(kind, 1)),
			Ui.button("+5", func(): Game.hire_staff(kind, 5)),
			Ui.button("Do potrzeb", func(): Game.hire_staff(kind, maxi(0, need - int(st.n))), "", st.n >= need),
			Ui.button("−1", func(): Game.fire_staff(kind, 1), "", st.n <= 0),
			Ui.spacer(),
			Ui.button("🎓 Szkolenie (%s)" % U.money(Game.staff_train_cost(kind)), func(): Game.train_staff(kind), "", st.training != null or st.lvl >= bal.skill_max or st.n == 0),
		]))
		L.add_child(Ui.card(v))
	# ---- piloci
	L.add_child(Ui.hbox([Ui.label("👨‍✈️ Piloci: %d" % s.pilots.size(), "Big"), Ui.spacer(),
		Ui.button("Zatrudnij pilota (%s)" % U.money(bal.pilot_hire), func(): Game.hire_pilot(), "Primary"),
		Ui.button("Auto-przydział", func(): Game.auto_assign())]))
	for p in s.pilots: L.add_child(_pilot_card(p))

func _pilot_card(p: Dictionary) -> Control:
	var s := Game.s
	var v := Ui.vbox()
	var rk := Game.rank(p)
	v.add_child(Ui.hbox([Ui.label(p.name, "Big"), Ui.label("%s · %d h nalotu · pensja %s/dzień" % [rk.name, roundi(p.hours), U.money(Game.pilot_salary(p))], "Muted", true)]))
	# przydział
	var items := [["— wolny (w bazie) —", ""]]
	var sel := 0
	for ac in s.fleet:
		items.append(["%s (%s) %d/%d" % [ac.reg, Game.model(ac).name, ac.pilots.size(), Game.model(ac).crew], ac.id])
		if ac.id == p.aircraftId: sel = items.size() - 1
	v.add_child(Ui.hbox([Ui.label("Samolot:"), Ui.option(items, sel, func(id):
		if id == "": Game.unassign_pilot(p)
		else: Game.assign_pilot(p, Game.aircraft(id)))]))
	# umiejętności
	if p.training:
		v.add_child(Ui.label("🎓 Szkolenie: %s – zostało %s" % [Data.SKILL_NAMES[p.training.skill], U.duration(p.training.until - s.t)], "Gold"))
	var row := Ui.hbox()
	for k in ["earn", "speed", "service"]:
		var lv: int = p.skills[k]
		var b := Ui.button("%s %s\n🎓 %s" % [Data.SKILL_NAMES[k], U.stars(lv), U.money(Game.train_cost(p, k))] if lv < Data.bal.skill_max else "%s %s\nMAX" % [Data.SKILL_NAMES[k], U.stars(lv)], func(): Game.train(p, k), "", p.training != null or lv >= Data.bal.skill_max)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(b)
	v.add_child(row)
	v.add_child(Ui.hbox([Ui.label("Szkolenie poza hubem jest droższe; samolot z pilotem szkoli się po lądowaniu.", "Muted", true), Ui.button("Zwolnij", func():
		main().confirm("Zwolnić pilota %s?" % p.name, func(): Game.fire_pilot(p)), "Danger")]))
	return Ui.card(v)
