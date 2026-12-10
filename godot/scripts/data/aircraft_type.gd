@tool
class_name AircraftType
extends Resource
## Jeden typ samolotu w katalogu gry.
## Żeby dodać nowy samolot: w FileSystem kliknij prawym na dowolny plik w data/aircraft/,
## wybierz "Duplicate...", zmień `id` (musi być unikalne) i resztę pól w Inspectorze.

@export var id: String = ""
@export var name: String = ""
@export var maker: String = ""
## "pax" = pasażerski, "cargo" = towarowy
@export_enum("pax", "cargo") var type: String = "pax"
## Miejsca (pasażerskie) albo tony (cargo)
@export var cap: float = 0.0
## Zasięg w km
@export var range_km: float = 0.0
## Prędkość przelotowa km/h
@export var speed: float = 0.0
## Spalanie: kg paliwa na km
@export var burn: float = 0.0
## Cena katalogowa w USD
@export var price: float = 0.0
## Wymagana liczba pilotów
@export_range(1, 4) var crew: int = 2
## Komfort 1-5
@export_range(1, 5) var comfort: int = 3
## Koszt serwisu: $ za godzinę lotu
@export var maint: float = 0.0
## Klasa sylwetki (wpływa m.in. na liczbę mechaników)
@export_enum("single", "twinprop", "turboprop", "rj", "narrow", "wide", "jumbo") var shape: String = "narrow"
## Czy można go wybrać jako pierwszy samolot
@export var starter: bool = false
@export_multiline var description: String = ""
@export var pros: PackedStringArray = []
@export_group("Wygląd")
## Opcjonalny model 3D (np. .glb z Blendera) – użyty w hangarze i podglądach
@export var model_3d: PackedScene
## Opcjonalny obrazek (widok z boku) do list w UI
@export var picture: Texture2D
## Prawdziwe wymiary w metrach (dla modelu 3D budowanego z kodu)
@export var length_m: float = 0.0
@export var span_m: float = 0.0
@export var diameter_m: float = 0.0
## Szczegóły kształtu modelu 3D z kodu (nos, skrzydło, silniki, statecznik...).
## Te same klucze co w wersji web (ratio, nose, wing, eng, engN, engSize, tail, winglet, gear, finH, tailLen...)
@export var look: Dictionary = {}

func is_wide() -> bool:
	return shape == "wide" or shape == "jumbo"
