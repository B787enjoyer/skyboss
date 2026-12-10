extends Node
## Autoload "Data": dane gry wczytywane przy starcie (lotniska, kraje, samoloty, balans).

const AIRCRAFT_DIR := "res://data/aircraft/"

var bal: Balance
var AP: Dictionary = {}          # IATA -> słownik lotniska
var AP_LIST: Array = []
var COUNTRIES: Dictionary = {}   # ISO -> {name, region}
var AC: Dictionary = {}          # id -> AircraftType
var AC_LIST: Array[AircraftType] = []
var _world_map: Array = []

const CLASS_NAMES := {"y": "Ekonomiczna", "j": "Biznes", "f": "First"}
const CATERING := ["Brak", "Standard", "Premium"]
const SKILL_NAMES := {"earn": "Zarobki", "speed": "Szybkość", "service": "Obsługa pasażera"}
const CAPITAL_CATS := ["zakupy", "sprzedaż", "kredyt", "admin"]
const MONTHS := ["styczeń", "luty", "marzec", "kwiecień", "maj", "czerwiec", "lipiec", "sierpień", "wrzesień", "październik", "listopad", "grudzień"]
## Dopełniacz i skróty do dat ("15 marca", "15 mar")
const MONTHS_GEN := ["stycznia", "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia", "września", "października", "listopada", "grudnia"]
const MONTHS_SHORT := ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"]
const MONTH_ICON := ["❄️", "❄️", "🌱", "🌷", "🌸", "☀️", "🏖️", "🏖️", "🍂", "🍁", "🌧️", "🎄"]
const FIRST := ["Jan", "Anna", "Piotr", "Katarzyna", "Michał", "Magdalena", "Tomasz", "Agnieszka", "Paweł", "Joanna", "Krzysztof", "Ewa", "Marek", "Zofia", "Kacper", "Julia", "Jakub", "Natalia", "Adam", "Oliwia", "James", "Emma", "Lucas", "Sofia", "Hans", "Lena", "Marco", "Giulia", "Kenji", "Yuki", "Omar", "Layla", "Carlos", "Elena"]
const LAST := ["Nowak", "Kowalski", "Wiśniewski", "Wójcik", "Kamiński", "Lewandowski", "Zieliński", "Szymański", "Woźniak", "Dąbrowski", "Mazur", "Krawczyk", "Smith", "Müller", "Rossi", "García", "Dubois", "Tanaka", "Novák", "Johansson", "Silva", "O'Brien", "Kim", "Haddad"]
const REG_PREFIX := {"PL": "SP-", "DE": "D-", "GB": "G-", "FR": "F-", "ES": "EC-", "IT": "I-", "NL": "PH-", "BE": "OO-", "CH": "HB-", "AT": "OE-", "CZ": "OK-", "SK": "OM-", "HU": "HA-", "RO": "YR-", "BG": "LZ-", "GR": "SX-", "PT": "CS-", "IE": "EI-", "DK": "OY-", "SE": "SE-", "NO": "LN-", "FI": "OH-", "IS": "TF-", "LT": "LY-", "LV": "YL-", "EE": "ES-", "UA": "UR-", "HR": "9A-", "RS": "YU-", "TR": "TC-", "US": "N", "CA": "C-", "MX": "XA-", "BR": "PR-", "AR": "LV-", "CL": "CC-", "AE": "A6-", "QA": "A7-", "SA": "HZ-", "IL": "4X-", "EG": "SU-", "ZA": "ZS-", "CN": "B-", "JP": "JA", "KR": "HL", "IN": "VT-", "TH": "HS-", "SG": "9V-", "MY": "9M-", "ID": "PK-", "AU": "VH-", "NZ": "ZK-", "HK": "B-H", "TW": "B-", "LU": "LX-", "MT": "9H-", "CY": "5B-"}
const LOGOS := ["logo1", "logo2", "logo3", "logo4", "logo5", "logo6", "logo7", "logo8"]
## Kolory przewodnie do wyboru przy zakładaniu linii
const HUES := ["#1565c0", "#c62828", "#2e7d32", "#6a1b9a", "#ef6c00", "#00838f", "#37474f", "#ad1457", "#f9a825", "#4e342e"]

func _ready() -> void:
	bal = load("res://data/balance.tres")
	_load_airports()
	_load_countries()
	_load_aircraft()

func _read_json(path: String) -> Variant:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_error("Brak pliku " + path)
		return null
	return JSON.parse_string(f.get_as_text())

func _load_airports() -> void:
	for a: Dictionary in _read_json("res://data/airports.json"):
		var size: int = int(a.size)
		a.size = size
		var prem: bool = a.premium
		a.feeMult = (0.6 + 0.15 * size) * (1.9 if prem else 1.0)
		a.premShare = (0.12 + size * 0.02) if prem else 0.0
		a.jShare = (0.10 + size * 0.012) if prem else (0.06 if size >= 4 else 0.035)
		a.fShare = (0.03 + size * 0.006) if prem else 0.0
		AP[a.iata] = a
		AP_LIST.append(a)

func _load_countries() -> void:
	COUNTRIES = _read_json("res://data/countries.json")

func _load_aircraft() -> void:
	var files: PackedStringArray = ResourceLoader.list_directory(AIRCRAFT_DIR)
	for f in files:
		if not (f.ends_with(".tres") or f.ends_with(".res")): continue
		var m := load(AIRCRAFT_DIR + f) as AircraftType
		if m == null or m.id == "": continue
		AC[m.id] = m
		AC_LIST.append(m)
	# kolejność: najpierw pasażerskie, potem cargo; wg ceny
	AC_LIST.sort_custom(func(a: AircraftType, b: AircraftType) -> bool:
		if a.type != b.type: return a.type == "pax"
		return a.price < b.price)

func world_map() -> Array:
	if _world_map.is_empty():
		_world_map = _read_json("res://data/worldmap.json")
	return _world_map

func country_name(cc: String) -> String:
	return COUNTRIES[cc].name if COUNTRIES.has(cc) else cc

func region(cc: String) -> String:
	return COUNTRIES[cc].region if COUNTRIES.has(cc) else "?"

func logo_texture(id: String) -> Texture2D:
	var p := "res://assets/logos/%s.svg" % id
	return load(p) if ResourceLoader.exists(p) else null

var _runways: Dictionary = {}
## Prawdziwe pasy startowe lotniska (OurAirports): [{x1, y1, x2, y2, w, name}] w metrach od punktu odniesienia (x = wschód, y = północ)
func runways(iata: String) -> Array:
	if _runways.is_empty(): _runways = _read_json("res://data/runways.json")
	var out: Array = []
	for r in _runways.get(iata, []):
		out.append({"x1": float(r[0]), "y1": float(r[1]), "x2": float(r[2]), "y2": float(r[3]), "w": maxf(30.0, float(r[4])), "name": str(r[5])})
	if out.is_empty(): out.append({"x1": -1500.0, "y1": 0.0, "x2": 1500.0, "y2": 0.0, "w": 45.0, "name": "09/27"})
	return out

var _custom_logo_key := ""
var _custom_logo: Texture2D
## Logo linii: gotowe (preset) albo własny obrazek z wersji web (data:image/png;base64,...)
func airline_logo(logo: Variant) -> Texture2D:
	if not logo is Dictionary: return null
	if logo.get("type") == "custom":
		var data: String = str(logo.get("data", ""))
		if data == _custom_logo_key: return _custom_logo
		_custom_logo_key = data
		_custom_logo = null
		var comma := data.find(",")
		if comma < 0: return null
		var bytes := Marshalls.base64_to_raw(data.substr(comma + 1))
		var img := Image.new()
		var err := img.load_png_from_buffer(bytes) if data.begins_with("data:image/png") else img.load_jpg_from_buffer(bytes)
		if err != OK: return null
		img.generate_mipmaps()
		_custom_logo = ImageTexture.create_from_image(img)
		return _custom_logo
	return logo_texture(str(logo.get("id", "logo1")))
