extends Node
## Autoload "Events": losowe wydarzenia świata.
## TODO (następna aktualizacja): pełna lista 24 wydarzeń z gazetą "Kurier Lotniczy" z wersji web.

func daily() -> void:
	if randf() > 0.18: return
	var s := Game.s
	var mine := World.my_airports()
	var aps: Array = mine if mine.size() > 0 else s.hubs
	var ap: Dictionary = Data.AP[U.pick(aps)]
	var ev: String = U.pick(["boom", "strike", "fuel", "festival", "fuelDrop", "award"])
	fire(ev, ap)

func fire(ev: String, ap: Dictionary) -> bool:
	var s := Game.s
	var country := Data.country_name(ap.cc)
	match ev:
		"boom":
			s.effects.append({"kind": "demand", "cc": ap.cc, "mult": 1.35, "until": s.t + 3 * 1440})
			Game.news("📈 Boom turystyczny: %s – popyt +35%% przez 3 dni!" % country, "good")
		"strike":
			s.effects.append({"kind": "strike", "cc": ap.cc, "until": s.t + 1440})
			Game.news("✊ Strajk kontrolerów lotów: %s – brak odlotów przez 1 dzień." % country, "bad")
		"fuel":
			s.fuelPrice = minf(1.6, s.fuelPrice * 1.25)
			Game.news("⛽ Ceny paliwa skoczyły o 25%!", "bad")
		"fuelDrop":
			s.fuelPrice = maxf(0.5, s.fuelPrice * 0.82)
			Game.news("⛽ Ceny paliwa spadły o 18%.", "good")
		"festival":
			s.effects.append({"kind": "demand", "iata": ap.iata, "mult": 1.6, "until": s.t + 2 * 1440})
			Game.news("🎉 Wielkie wydarzenie w %s! Popyt na loty do/z %s +60%% przez 2 dni." % [ap.city, ap.iata], "good")
		"award":
			if s.satisfaction <= 70: return false
			s.satisfaction = minf(100, s.satisfaction + 3)
			s.reputation = minf(100, s.reputation + 2)
			Game.news("🏆 %s nagrodzona za jakość obsługi! Zadowolenie +3." % s.airline.name, "good")
		_:
			return false
	Sfx.play("notify", 0.4)
	return true

const IDS := ["boom", "strike", "fuel", "fuelDrop", "festival", "award"]
