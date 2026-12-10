@tool
class_name Balance
extends Resource
## Wszystkie liczby balansu gry w jednym miejscu.
## Otwórz data/balance.tres i zmieniaj wartości w Inspectorze (bez pisania kodu).

@export_group("Start")
@export var start_cash: float = 40e6
@export var start_satisfaction: float = 60
@export var start_reputation: float = 40

@export_group("Czas")
## Mnożnik ekonomii lotów (przychody i koszty zmienne lotu)
@export var econ: float = 12
## Minut gry na sekundę przy prędkości x1
@export var game_min_per_sec: float = 10
## Dostępne prędkości (0 = pauza)
@export var speeds: PackedInt32Array = [0, 1, 2]
@export var turnaround_min: float = 40
@export var taxi_min: float = 20
## Długości miesięcy w dniach gry (prawdziwy kalendarz; rok = suma, czyli 365 dni).
## Możesz skrócić wszystkie, np. do 5, jeśli wolisz szybsze pory roku.
@export var month_days: PackedInt32Array = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

@export_group("Paliwo i bilety")
@export var fuel_base: float = 0.85
@export var fare_base: float = 40
@export var fare_per_km: float = 0.12
@export var premium_fare_mult: float = 2.5
@export var cargo_base: float = 300
@export var cargo_per_km: float = 0.6
@export var express_mult: float = 2.2
@export var demand_k: float = 18
@export var demand_exp: float = 1.25
@export var cargo_demand_factor: float = 0.2
## Mnożnik ceny biletu biznes / first
@export var j_fare: float = 2.6
@export var f_fare: float = 4.5
## Ile miejsc ekonomicznych zajmuje fotel biznes / first
@export var space_j: float = 2
@export var space_f: float = 3

@export_group("Piloci")
@export var pilot_hire: float = 50000
@export var pilot_salary: float = 2500
@export var train_base: float = 60000
@export var train_exp: float = 1.6
@export var train_hours_per_lvl: float = 12
@export var skill_max: int = 5
@export var skill_earn: float = 0.04
@export var skill_speed: float = 0.03
@export var skill_service: float = 3

@export_group("Załoga kabinowa i mechanicy")
@export var cabin_hire: float = 15000
@export var cabin_salary: float = 900
@export var cabin_train: float = 6000
@export var cabin_skill_sat: float = 2.5
@export var cabin_sales: float = 0.015
@export var mech_hire: float = 30000
@export var mech_salary: float = 1500
@export var mech_train: float = 12000

@export_group("Bazy, trasy, flota")
@export var hub_cost_per_size: float = 1.5e6
@export var route_open_per_size: float = 100000
@export var lease_deposit: float = 0.05
@export var lease_daily: float = 1.0 / 500.0
@export var sell_ratio: float = 0.7
@export var loan_rate_daily: float = 0.001
@export var maint_cost: float = 0.00015
@export var breakdown_below: float = 30
## Serwis poza hubem droższy
@export var away_service_mult: float = 1.8
## Szkolenie poza hubem droższe
@export var away_train_mult: float = 1.5
## Auto-serwis poza hubem tylko gdy stan krytyczny
@export var auto_maint_away_below: float = 25
## Dzienny koszt utrzymania każdego poziomu rozbudowy hubu
@export var hub_upkeep: float = 25000

@export_group("Kabina")
@export var cabin_seat_cost: float = 8000
@export var cabin_refit_hours: float = 8
@export var wifi_install_base: float = 150000
@export var wifi_install_seat: float = 1000
@export var wifi_cost_hour: float = 40
## $ na pasażera: brak / standard / premium (przed mnożnikiem econ)
@export var catering_cost: PackedFloat32Array = [0, 3, 9]
@export var comp_delay_min: float = 180
@export var comp_ratio: float = 0.6

@export_group("Świat i konkurencja")
@export var wx_chance_per_hour: float = 0.035
## Szansa na losowe wydarzenie każdego dnia
@export var event_chance: float = 0.32
@export var ai_grace_days: float = 12
@export var ai_attack: float = 0.02

@export_group("Wygląd linii")
@export var repaint_cost: float = 180000
@export var palette_unlock: float = 6000000
@export var rebrand_cost: float = 2500000
@export var mode_switch_cost: float = 15000000

## Stopnie pilotów: godziny nalotu -> nazwa, premia do zarobków, mnożnik pensji
@export var ranks: Array[Dictionary] = [
	{"h": 0, "name": "Młodszy oficer", "bonus": 0.0, "sal": 1.0},
	{"h": 150, "name": "Pierwszy oficer", "bonus": 0.01, "sal": 1.15},
	{"h": 600, "name": "Kapitan", "bonus": 0.025, "sal": 1.35},
	{"h": 2000, "name": "Starszy kapitan", "bonus": 0.04, "sal": 1.6},
]
