extends Node
## Autoload "Sfx": dźwięki gry. Pliki w assets/sounds/<nazwa>.wav

var enabled := true
var volume := 0.8
var _last := {}
var _cache := {}
var _players: Array[AudioStreamPlayer] = []

func _ready() -> void:
	for i in 8:
		var p := AudioStreamPlayer.new()
		add_child(p)
		_players.append(p)

## vol 0..1; throttle_ms – nie częściej niż co tyle ms
func play(sound: String, vol := 1.0, throttle_ms := 0) -> void:
	if not enabled or DisplayServer.get_name() == "headless": return
	var now := Time.get_ticks_msec()
	if throttle_ms > 0 and now - int(_last.get(sound, -999999)) < throttle_ms: return
	_last[sound] = now
	if not _cache.has(sound):
		var path := "res://assets/sounds/%s.wav" % sound
		_cache[sound] = load(path) if ResourceLoader.exists(path) else null
	if _cache[sound] == null: return
	for p in _players:
		if not p.playing:
			p.stream = _cache[sound]
			p.volume_db = linear_to_db(maxf(0.001, vol * volume))
			p.play()
			return
