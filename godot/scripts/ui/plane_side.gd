@tool
class_name PlaneSide
extends Control
## Samolot z boku w barwach linii (rysowany z kodu). Działa też w edytorze – zmieniaj pola w Inspectorze.

const PATTERNS := [
	{"id": "classic", "name": "Klasyczny pas"}, {"id": "tail", "name": "Biały + ogon"}, {"id": "belly", "name": "Kolorowy brzuch"},
	{"id": "full", "name": "Pełny kolor"}, {"id": "swoosh", "name": "Fala"}, {"id": "stripes", "name": "Trzy pasy"},
	{"id": "nose", "name": "Nos i ogon"}, {"id": "retro", "name": "Retro"},
]

@export_enum("single", "twinprop", "turboprop", "rj", "narrow", "wide", "jumbo") var shape := "narrow":
	set(v): shape = v; queue_redraw()
@export_enum("classic", "tail", "belly", "full", "swoosh", "stripes", "nose", "retro") var pattern := "classic":
	set(v): pattern = v; queue_redraw()
@export var color1 := Color("#1565c0"):
	set(v): color1 = v; queue_redraw()
@export var color2 := Color("#90caf9"):
	set(v): color2 = v; queue_redraw()
@export var color3 := Color("#ffffff"):
	set(v): color3 = v; queue_redraw()
@export var logo: Texture2D:
	set(v): logo = v; queue_redraw()
@export var cargo := false:
	set(v): cargo = v; queue_redraw()

func set_livery(liv: Dictionary) -> void:
	pattern = liv.get("pattern", "classic")
	var c: Array = liv.get("colors", ["#1565c0", "#90caf9", "#ffffff"])
	color1 = Color(c[0]); color2 = Color(c[1]); color3 = Color(c[2])

func set_model(m: AircraftType) -> void:
	shape = m.shape
	cargo = m.type == "cargo"

## Ustaw barwy i logo linii gracza
func use_airline(airline: Dictionary) -> void:
	set_livery(airline.livery)
	var lg: Dictionary = airline.get("logo", {})
	if lg.get("type") == "preset": logo = Data.logo_texture(lg.id)

func _get_minimum_size() -> Vector2:
	return Vector2(120, 50)

func _params() -> Dictionary:
	match shape:
		"single": return {"ratio": 7.6, "nose": 0.9, "eng": "single", "wing": "high", "tail": 0.25, "fin": 1.5}
		"twinprop": return {"ratio": 9.5, "nose": 1.1, "eng": "prop", "wing": "high", "tail": 0.22, "fin": 1.6}
		"turboprop": return {"ratio": 10.4, "nose": 1.1, "eng": "prop", "wing": "high", "tail": 0.2, "fin": 1.8, "ttail": true}
		"rj": return {"ratio": 11.0, "nose": 1.5, "eng": "rear", "wing": "low", "tail": 0.2, "fin": 1.9, "ttail": true}
		"wide": return {"ratio": 9.6, "nose": 1.7, "eng": "fan", "wing": "low", "tail": 0.2, "fin": 1.55, "engs": 1.5}
		"jumbo": return {"ratio": 9.0, "nose": 1.6, "eng": "fan", "wing": "low", "tail": 0.18, "fin": 1.5, "engs": 1.4, "hump": true}
	return {"ratio": 10.5, "nose": 1.6, "eng": "fan", "wing": "low", "tail": 0.2, "fin": 1.65}

func _draw() -> void:
	var k := _params()
	var sc := minf(size.x / 240.0, size.y / 100.0)
	var off := (size - Vector2(240, 100) * sc) / 2
	draw_set_transform(off, 0, Vector2(sc, sc))
	var L := 196.0
	var D: float = L / k.ratio
	var x0 := 20.0
	var x1 := x0 + L
	var ground := 92.0
	var cy := ground - D / 2 - D * (0.55 if k.wing == "high" else 0.8)
	var T := cy - D / 2
	var B := cy + D / 2
	var n: float = D * k.nose
	var tl: float = L * k.tail
	# cień
	draw_set_transform(off + Vector2((x0 + x1) / 2, ground + 2) * sc, 0, Vector2(L / 2.1, 3) * sc)
	draw_circle(Vector2.ZERO, 1.0, Color(0, 0, 0, 0.2))
	draw_set_transform(off, 0, Vector2(sc, sc))
	# kadłub
	var fuse := PackedVector2Array()
	for i in 9:
		var t := float(i) / 8
		fuse.append(Vector2(x0 + n * (1 - cos(t * PI / 2)), cy - D / 2 * sin(t * PI / 2)))
	if k.get("hump", false):
		fuse.append(Vector2(x0 + n * 1.2, T - D * 0.32))
		fuse.append(Vector2(x0 + L * 0.38, T - D * 0.32))
		fuse.append(Vector2(x0 + L * 0.44, T))
	fuse.append(Vector2(x1 - tl, T))
	fuse.append(Vector2(x1, T + D * 0.18))
	fuse.append(Vector2(x1 + 2, T + D * 0.3))
	fuse.append(Vector2(x1, cy + D * 0.05))
	fuse.append(Vector2(x1 - tl * 0.8, B))
	for i in 9:
		var t := 1.0 - float(i) / 8
		fuse.append(Vector2(x0 + n * 0.85 * (1 - cos(t * PI / 2)) + (n * 0.15 if t > 0 else 0.0) * t, cy + D / 2 * sin(t * PI / 2)))
	# usterzenie pionowe
	var fh: float = D * k.fin
	var fb0 := x1 - tl * 1.05
	var fb1 := x1 - tl * 0.1
	var fin := PackedVector2Array([Vector2(fb0, T + 1), Vector2(fb0 + tl * 0.62, T - fh), Vector2(x1 + tl * 0.02, T - fh), Vector2(fb1, T + D * 0.25)])
	var base := Color("#f4f6f8")
	var fin_col := color2 if pattern == "full" else color1
	if pattern == "tail" or pattern == "nose": fin_col = color1
	draw_colored_polygon(fin, fin_col)
	_clip_fill(fin, _band_poly(fb0, T - fh * 0.75, x1 + 6, T - fh * 0.6, fb0, T), color2 if pattern in ["tail", "swoosh", "nose"] else Color(0, 0, 0, 0))
	if pattern == "stripes":
		_clip_fill(fin, PackedVector2Array([Vector2(fb0, T - fh * 0.3), Vector2(x1 + 6, T - fh * 0.3), Vector2(x1 + 6, T - fh * 0.22), Vector2(fb0, T - fh * 0.22)]), color2)
		_clip_fill(fin, PackedVector2Array([Vector2(fb0, T - fh * 0.18), Vector2(x1 + 6, T - fh * 0.18), Vector2(x1 + 6, T - fh * 0.1), Vector2(fb0, T - fh * 0.1)]), color3)
	if logo:
		var ls := fh * 0.55
		draw_texture_rect(logo, Rect2(Vector2(fb0 + tl * 0.52 - ls / 2, T - fh * 0.78), Vector2(ls, ls)), false)
	# usterzenie poziome (T albo zwykłe)
	var hy := T - fh * 0.95 if k.get("ttail", false) else cy - D * 0.05
	draw_colored_polygon(PackedVector2Array([Vector2(x1 - tl * 0.45, hy), Vector2(x1 + 4, hy - 1.5), Vector2(x1 + 5, hy + 1.5), Vector2(x1 - tl * 0.4, hy + 2.5)]), fin_col.darkened(0.15))
	# kadłub + wzory
	draw_colored_polygon(fuse, base)
	match pattern:
		"classic":
			_clip_fill(fuse, _rect(x0 - 5, cy - D * 0.05, L + 10, D * 0.16), color1)
			_clip_fill(fuse, _rect(x0 - 5, cy + D * 0.13, L + 10, D * 0.06), color2)
		"belly": _clip_fill(fuse, _rect(x0 - 5, cy + D * 0.08, L + 10, D), color1)
		"full":
			_clip_fill(fuse, _rect(x0 - 5, T - D, L + 10, D * 3), color1)
			_clip_fill(fuse, _rect(x0 - 5, cy + D * 0.28, L + 10, D), color3)
		"swoosh":
			var sw := PackedVector2Array()
			for i in 21:
				var t := float(i) / 20
				sw.append(Vector2(x0 + L * 0.25 + t * L * 0.8, B - t * t * D * 1.1))
			for i in 21:
				var t := 1.0 - float(i) / 20
				sw.append(Vector2(x0 + L * 0.25 + t * L * 0.8, B + D - t * t * D * 0.7))
			_clip_fill(fuse, sw, color1)
			_clip_fill(fuse, _rect(x0 - 5, cy + D * 0.3, L * 0.35, D), color2)
		"stripes":
			_clip_fill(fuse, _rect(x0 - 5, cy - D * 0.02, L + 10, D * 0.07), color1)
			_clip_fill(fuse, _rect(x0 - 5, cy + D * 0.08, L + 10, D * 0.07), color2)
			_clip_fill(fuse, _rect(x0 - 5, cy + D * 0.18, L + 10, D * 0.07), color3 if color3.get_luminance() < 0.9 else color1.darkened(0.3))
		"nose":
			_clip_fill(fuse, _rect(x0 - 5, T - D, n * 1.4, D * 3), color1)
			_clip_fill(fuse, _rect(x1 - tl * 1.1, T - D, tl * 1.4, D * 3), color1)
		"retro":
			_clip_fill(fuse, _rect(x0 - 5, cy - D * 0.12, L + 10, D * 0.22), color1)
			_clip_fill(fuse, _rect(x0 - 5, T - D, L + 10, D * 0.75), color2.lerp(Color.WHITE, 0.6))
		"tail":
			pass
	# okna
	if not cargo:
		var wy := cy - D * 0.12
		var step := maxf(3.0, D * 0.32)
		var x := x0 + n * 1.25
		while x < x1 - tl * 1.15:
			draw_circle(Vector2(x, wy), maxf(0.7, D * 0.07), Color("#2b3a4a"))
			x += step
	# kokpit
	draw_colored_polygon(PackedVector2Array([Vector2(x0 + n * 0.35, cy - D * 0.2), Vector2(x0 + n * 0.75, cy - D * 0.32), Vector2(x0 + n * 0.8, cy - D * 0.15), Vector2(x0 + n * 0.4, cy - D * 0.08)]), Color("#1e2a36"))
	draw_polyline(fuse + PackedVector2Array([fuse[0]]), Color(0, 0, 0, 0.35), 0.6, true)
	# skrzydło i silniki
	var wx := x0 + L * (0.38 if k.wing == "high" else 0.42)
	var wyy := T + D * 0.05 if k.wing == "high" else cy + D * 0.25
	draw_colored_polygon(PackedVector2Array([Vector2(wx, wyy), Vector2(wx + L * 0.2, wyy - 1), Vector2(wx + L * 0.24, wyy + 1.6), Vector2(wx + 2, wyy + 2.4)]), Color("#9aa7b2"))
	var eng_col := Color("#cfd6dc")
	match k.eng:
		"fan":
			var es: float = D * 0.42 * k.get("engs", 1.0)
			var ec := Vector2(wx + L * 0.03, wyy + es * 0.9)
			draw_colored_polygon(_ellipse(ec, Vector2(es * 1.5, es * 0.7)), eng_col)
			draw_colored_polygon(_ellipse(ec - Vector2(es * 1.2, 0), Vector2(es * 0.25, es * 0.62)), Color("#56606a"))
			if shape == "jumbo":
				draw_colored_polygon(_ellipse(ec + Vector2(L * 0.1, -es * 0.2), Vector2(es * 1.3, es * 0.6)), eng_col.darkened(0.1))
		"rear":
			var ec := Vector2(x1 - tl * 1.25, T + D * 0.1)
			draw_colored_polygon(_ellipse(ec, Vector2(D * 0.6, D * 0.28)), eng_col)
		"prop":
			var ec := Vector2(wx + 3, wyy + D * 0.18)
			draw_colored_polygon(_ellipse(ec + Vector2(4, 0), Vector2(D * 0.6, D * 0.22)), eng_col)
			draw_line(ec + Vector2(-D * 0.1, -D * 0.55), ec + Vector2(-D * 0.1, D * 0.55), Color(0.2, 0.2, 0.2, 0.55), 0.8)
		"single":
			draw_line(Vector2(x0 - 1, cy - D * 0.6), Vector2(x0 - 1, cy + D * 0.6), Color(0.2, 0.2, 0.2, 0.55), 0.8)
	# podwozie
	var gc := Color("#3c4650")
	for gx in [x0 + n * 0.8, wx + L * 0.12]:
		var top := B - 1
		draw_line(Vector2(gx, top), Vector2(gx, ground - 2), gc, 1.0)
		draw_circle(Vector2(gx, ground - 1.6), 1.8, Color("#222"))
	draw_set_transform(Vector2.ZERO)

func _rect(x: float, y: float, w: float, h: float) -> PackedVector2Array:
	return PackedVector2Array([Vector2(x, y), Vector2(x + w, y), Vector2(x + w, y + h), Vector2(x, y + h)])

func _band_poly(ax: float, ay: float, bx: float, by: float, cx: float, cy: float) -> PackedVector2Array:
	return PackedVector2Array([Vector2(ax, ay), Vector2(bx, by - (by - ay) * 0.2), Vector2(bx, by), Vector2(cx, cy)])

func _ellipse(c: Vector2, r: Vector2) -> PackedVector2Array:
	var p := PackedVector2Array()
	for i in 20: p.append(c + Vector2(cos(i * TAU / 20) * r.x, sin(i * TAU / 20) * r.y))
	return p

## Wypełnia część wielokąta `shape_poly` wyciętą przez `band`
func _clip_fill(shape_poly: PackedVector2Array, band: PackedVector2Array, col: Color) -> void:
	if col.a <= 0: return
	for poly in Geometry2D.intersect_polygons(shape_poly, band):
		if poly.size() >= 3: draw_colored_polygon(poly, col)
