extends Node
## Autoload "Settings": ustawienia gracza (user://settings.cfg).

const PATH := "user://settings.cfg"
var cfg := ConfigFile.new()

func _ready() -> void:
	cfg.load(PATH)
	Sfx.enabled = get_value("sound", true)
	Sfx.volume = get_value("volume", 0.8)

func get_value(key: String, def: Variant) -> Variant:
	return cfg.get_value("game", key, def)

func set_value(key: String, v: Variant) -> void:
	cfg.set_value("game", key, v)
	cfg.save(PATH)
