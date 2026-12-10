extends Node
## Autoload "Save": zapisy gry w plikach (user://saves) i kody zapisu SKYBOSS2
## (te same co w wersji web – można przenosić grę między wersjami).

const DIR := "user://saves/"
const SLOTS := 3

func _ready() -> void:
	DirAccess.make_dir_recursive_absolute(DIR)

func _path(slot: Variant) -> String:
	return DIR + "slot_%s.json" % str(slot)

func _meta_path(slot: Variant) -> String:
	return DIR + "slot_%s.meta.json" % str(slot)

func write(slot: Variant) -> bool:
	if not Game.has_game(): return false
	var s := Game.s
	var meta := {"name": s.airline.name, "day": U.game_date(s.t).day, "cash": s.cash, "fleet": s.fleet.size(), "when": U.now_ms()}
	var f := FileAccess.open(_path(slot), FileAccess.WRITE)
	if f == null:
		Game.say("Nie udało się zapisać gry.", "bad")
		return false
	f.store_string(JSON.stringify(s))
	f.close()
	var m := FileAccess.open(_meta_path(slot), FileAccess.WRITE)
	m.store_string(JSON.stringify(meta))
	return true

func read(slot: Variant) -> Dictionary:
	if not FileAccess.file_exists(_path(slot)): return {}
	var v: Variant = JSON.parse_string(FileAccess.get_file_as_string(_path(slot)))
	return v if v is Dictionary else {}

func meta(slot: Variant) -> Dictionary:
	if not FileAccess.file_exists(_meta_path(slot)): return {}
	var v: Variant = JSON.parse_string(FileAccess.get_file_as_string(_meta_path(slot)))
	return v if v is Dictionary else {}

func remove(slot: Variant) -> void:
	DirAccess.remove_absolute(_path(slot))
	DirAccess.remove_absolute(_meta_path(slot))

func autosave() -> void:
	if Game.has_game() and write("auto"):
		Cloud.queue()

## Kod zapisu: SKYBOSS2|base64(deflate-raw(JSON))|END
func encode(state: Dictionary = {}) -> String:
	if state.is_empty(): state = Game.s
	var bytes := JSON.stringify(state).to_utf8_buffer()
	var z := bytes.compress(FileAccess.COMPRESSION_DEFLATE)   # zlib: 2 B nagłówka + dane + 4 B sumy
	var raw := z.slice(2, z.size() - 4)
	return "SKYBOSS2|%s|END" % Marshalls.raw_to_base64(raw)

## Zwraca stan gry albo {} gdy kod jest niepoprawny
func decode(text: String) -> Dictionary:
	text = text.strip_edges()
	if text.begins_with("{"):
		var j: Variant = JSON.parse_string(text)
		return j if j is Dictionary and j.has("airline") else {}
	var rx := RegEx.create_from_string("\\s+")
	text = rx.sub(text, "", true)
	var m := RegEx.create_from_string("^(SKYBOSS[12])\\|([A-Za-z0-9+/=]+)\\|END$").search(text)
	if m == null: return {}
	var bytes := Marshalls.base64_to_raw(m.get_string(2))
	if m.get_string(1) == "SKYBOSS2": bytes = Inflate.inflate_raw(bytes)
	var v: Variant = JSON.parse_string(bytes.get_string_from_utf8())
	return v if v is Dictionary and v.has("airline") else {}

## Nazwa pliku do eksportu
func export_name() -> String:
	var rx := RegEx.create_from_string("[^\\w\\-]+")
	return "SkyBoss_%s_dzien%d.txt" % [rx.sub(Game.s.airline.name, "_", true), U.game_date(Game.s.t).day]
