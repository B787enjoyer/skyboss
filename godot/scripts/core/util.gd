class_name U
extends RefCounted
## Narzędzia ogólne (formatowanie pieniędzy, odległości, losowanie).

static func money(v: float, short := true) -> String:
	var neg := v < 0
	v = absf(v)
	var s: String
	if short and v >= 1e9: s = "%.2f mld" % (v / 1e9)
	elif short and v >= 1e6: s = "%.2f mln" % (v / 1e6)
	elif short and v >= 1e4: s = "%.1f tys." % (v / 1e3)
	else: s = group(roundi(v))
	return ("-" if neg else "") + "$" + s

## 1234567 -> "1 234 567"
static func group(n: int) -> String:
	var neg := n < 0
	var t := str(absi(n))
	var out := ""
	while t.length() > 3:
		out = " " + t.substr(t.length() - 3) + out
		t = t.substr(0, t.length() - 3)
	return ("-" if neg else "") + t + out

static func num(v: float, d := 0) -> String:
	if d == 0: return group(roundi(v))
	var whole := group(int(v))
	var frac := ("%." + str(d) + "f") % absf(v - int(v))
	return whole + "," + frac.substr(2)

static func pct(v: float, d := 0) -> String:
	return ("%." + str(d) + "f%%") % (v * 100.0)

static func rand(a := 0.0, b := 1.0) -> float:
	return a + randf() * (b - a)

static func rand_int(a: int, b: int) -> int:
	return randi_range(a, b)

static func pick(arr: Array) -> Variant:
	return arr[randi() % arr.size()] if arr.size() > 0 else null

static func uid(prefix := "id") -> String:
	const CH := "abcdefghijklmnopqrstuvwxyz0123456789"
	var s := prefix + "_"
	for i in 7: s += CH[randi() % CH.length()]
	return s + str(Time.get_ticks_usec() % 46656)

## Odległość po wielkim kole (km)
static func dist(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
	var r := 6371.0
	var dlat := deg_to_rad(lat2 - lat1)
	var dlon := deg_to_rad(lon2 - lon1)
	var a := pow(sin(dlat / 2), 2) + cos(deg_to_rad(lat1)) * cos(deg_to_rad(lat2)) * pow(sin(dlon / 2), 2)
	return 2 * r * asin(sqrt(a))

## Punkt pośredni na wielkim kole, f = 0..1 -> Vector2(lat, lon)
static func gc_point(lat1: float, lon1: float, lat2: float, lon2: float, f: float) -> Vector2:
	var p1 := deg_to_rad(lat1); var l1 := deg_to_rad(lon1)
	var p2 := deg_to_rad(lat2); var l2 := deg_to_rad(lon2)
	var d := 2 * asin(sqrt(pow(sin((p2 - p1) / 2), 2) + cos(p1) * cos(p2) * pow(sin((l2 - l1) / 2), 2)))
	if d < 1e-9: return Vector2(lat1, lon1)
	var A := sin((1 - f) * d) / sin(d)
	var B := sin(f * d) / sin(d)
	var x := A * cos(p1) * cos(l1) + B * cos(p2) * cos(l2)
	var y := A * cos(p1) * sin(l1) + B * cos(p2) * sin(l2)
	var z := A * sin(p1) + B * sin(p2)
	return Vector2(rad_to_deg(atan2(z, sqrt(x * x + y * y))), rad_to_deg(atan2(y, x)))

## Czas gry (minuty) -> {day, hh, mm}
static func game_date(t: float) -> Dictionary:
	var day := int(floor(t / 1440.0)) + 1
	var m := int(fposmod(floor(t), 1440.0))
	return {"day": day, "hh": "%02d" % (m / 60), "mm": "%02d" % (m % 60)}

static func duration(minutes: float) -> String:
	var h := int(minutes / 60.0)
	var m := roundi(fmod(minutes, 60.0))
	return ("%d h %d min" % [h, m]) if h > 0 else ("%d min" % m)

static func stars(n: int, mx := 5) -> String:
	return "★".repeat(n) + "☆".repeat(maxi(0, mx - n))

## Emoji flagi z kodu ISO kraju
static func flag(cc: String) -> String:
	if cc.length() != 2: return "🏳"
	cc = cc.to_upper()
	return String.chr(0x1F1E6 + cc.unicode_at(0) - 65) + String.chr(0x1F1E6 + cc.unicode_at(1) - 65)

## Kopia głęboka (słowniki/tablice)
static func copy(v: Variant) -> Variant:
	if v is Dictionary or v is Array: return v.duplicate(true)
	return v

static func now_ms() -> float:
	return Time.get_unix_time_from_system() * 1000.0
