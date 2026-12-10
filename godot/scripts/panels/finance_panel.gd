extends GamePanel
## Finanse: gotówka, kredyt, wynik dzisiejszy i historia dni (wykres).

func refresh() -> void:
	var L := list()
	Ui.clear(L)
	var s := Game.s
	var v := Ui.vbox()
	v.add_child(Ui.label("Gotówka: %s · wartość floty: %s · wartość firmy: %s" % [U.money(s.cash), U.money(Game.fleet_value()), U.money(Game.net_worth())], "", true))
	v.add_child(Ui.label("Kredyt: %s (limit %s, odsetki %.1f%%/dzień)" % [U.money(s.loan), U.money(Game.max_loan()), Data.bal.loan_rate_daily * 100], "Muted", true))
	v.add_child(Ui.hbox([
		Ui.button("Weź 5 mln", func(): Game.take_loan(5e6)),
		Ui.button("Weź 20 mln", func(): Game.take_loan(20e6)),
		Ui.button("Spłać 5 mln", func(): Game.repay_loan(5e6), "", s.loan <= 0),
		Ui.button("Spłać całość", func(): Game.repay_loan(s.loan), "", s.loan <= 0),
	]))
	L.add_child(Ui.card(v))
	# dzisiaj
	var t := Ui.vbox([Ui.label("📒 Dzisiaj", "Big")])
	var keys: Array = s.ledger.keys()
	keys.sort_custom(func(a, b): return s.ledger[a] > s.ledger[b])
	var sum := 0.0
	for k in keys:
		var val: float = s.ledger[k]
		sum += val
		t.add_child(Ui.hbox([Ui.label(k), Ui.spacer(), Ui.label(U.money(val), "Good" if val >= 0 else "Bad")]))
	t.add_child(HSeparator.new())
	t.add_child(Ui.hbox([Ui.label("Razem"), Ui.spacer(), Ui.label(U.money(sum), "Good" if sum >= 0 else "Bad")]))
	L.add_child(Ui.card(t))
	# historia
	if s.history.size() > 0:
		var chart := ProfitChart.new()
		chart.data = s.history.slice(-30)
		chart.custom_minimum_size = Vector2(0, 160)
		var last: Dictionary = s.history[-1]
		L.add_child(Ui.card(Ui.vbox([Ui.label("📈 Wynik operacyjny – ostatnie dni", "Big"), chart,
			Ui.label("Wczoraj: przychody %s, koszty %s, wynik operacyjny %s · najlepszy dzień %s" % [U.money(last.income), U.money(last.expense), U.money(last.op), U.money(s.stats.bestDay)], "Muted", true)])))
