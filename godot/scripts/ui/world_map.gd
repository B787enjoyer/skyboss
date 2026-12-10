class_name WorldMap
extends Control
## Mapa świata (rzut równoodległościowy): kraje, lotniska, trasy i samoloty.
## Kolory i rozmiary możesz zmieniać w Inspectorze (zaznacz węzeł mapy w scenie).

signal airport_clicked(iata: String)
signal aircraft_clicked(id: String)

@export_group("Kolory")
@export var sea_color := Color("#0b2340")
@export var land_color := Color("#1d3b5c")
@export var border_color := Color("#2f5a85")
@export var grid_color := Color(1, 1, 1, 0.04)
@export var airport_color := Color("#9ec5ea")
@export var hub_color := Color("#ffd54f")
@export var route_color := Color("#4fc3f7")
@export var ai_route_color := Color(1, 1, 1, 0.10)
@export_group("Rozmiary")
@export var plane_size := 9.0
@export var min_zoom := 2.0
@export var max_zoom := 60.0
@export_group("Warstwy")
@export var show_ai_planes := true
@export var show_ai_routes := false
@export var show_weather := true

var center := Vector2(15, -50)     # (lon, -lat) środka widoku
var zoom := 5.0                    # pikseli na stopień
var selected_airport := ""
var highlight_route := ""

var _land_mesh: ArrayMesh
var _borders: Array[PackedVector2Array] = []
var _dragging := false
var _drag_moved := 0.0
var _touches := {}
var _pinch_dist := 0.0
var _font: Font

func _ready() -> void:
	clip_contents = true
	mouse_filter = Control.MOUSE_FILTER_STOP
	_font = get_theme_default_font()
	_build_geometry()

func focus_on(iata: String, z := -1.0) -> void:
	var a: Dictionary = Data.AP.get(iata, {})
	if a.is_empty(): return
	center = Vector2(a.lon, -a.lat)
	if z > 0: zoom = z
	queue_redraw()

func _process(_d: float) -> void:
	if is_visible_in_tree(): queue_redraw()

# ---------------------------------------------------------------- geometria
func _build_geometry() -> void:
	var verts := PackedVector2Array()
	for c in Data.world_map():
		for ring in c.r:
			var pts := PackedVector2Array()
			for i in range(0, ring.size() - 1, 2):
				pts.append(Vector2(ring[i], -ring[i + 1]))
			if pts.size() < 3: continue
			_borders.append(pts + PackedVector2Array([pts[0]]))
			var idx := Geometry2D.triangulate_polygon(pts)
			for k in idx: verts.append(pts[k])
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = verts
	_land_mesh = ArrayMesh.new()
	if verts.size() > 0:
		_land_mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)

func to_screen(lon: float, lat: float) -> Vector2:
	var x := lon
	# wybierz kopię świata najbliżej środka widoku (mapa zawija się w poziomie)
	while x - center.x > 180: x -= 360
	while x - center.x < -180: x += 360
	return (Vector2(x, -lat) - center) * zoom + size / 2

func to_world(p: Vector2) -> Vector2:
	return (p - size / 2) / zoom + center

# ---------------------------------------------------------------- rysowanie
func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), sea_color)
	center.y = clampf(center.y, -85, 85)
	center.x = fposmod(center.x + 180, 360) - 180
	for k in [-1, 0, 1]:
		var off := (Vector2(k * 360, 0) - center) * zoom + size / 2
		if off.x + 180 * zoom < 0 or off.x - 180 * zoom > size.x: continue
		draw_set_transform(off, 0, Vector2(zoom, zoom))
		draw_mesh(_land_mesh, null, Transform2D(), land_color)
		for b in _borders: draw_polyline(b, border_color, -1)
	draw_set_transform(Vector2.ZERO)
	if not Game.has_game(): return
	var s := Game.s
	if show_ai_routes:
		for r in s.aiRoutes: _draw_gc(r.a, r.b, ai_route_color, 1.0)
	for r in s.routes:
		var hl: bool = r.id == highlight_route
		_draw_gc(r.from, r.to, Color(s.airline.color).lightened(0.35) if not hl else Color.WHITE, 3.0 if hl else 2.0)
	_draw_airports()
	if show_ai_planes:
		for f in Rivals.flights():
			_draw_plane(to_screen(f.lon, f.lat), f.rot, Color(f.ai.color), plane_size * 0.75, false)
	for ac in s.fleet:
		if ac.status != "flying": continue
		var p := Game.position(ac)
		_draw_plane(to_screen(p.lon, p.lat), p.rot, Color(s.airline.color).lightened(0.15), plane_size, true)

func _draw_gc(a: String, b: String, col: Color, w: float) -> void:
	var A: Dictionary = Data.AP[a]
	var B: Dictionary = Data.AP[b]
	var n := 24
	var prev := to_screen(A.lon, A.lat)
	for i in range(1, n + 1):
		var g := U.gc_point(A.lat, A.lon, B.lat, B.lon, float(i) / n)
		var p := to_screen(g.y, g.x)
		if absf(p.x - prev.x) < size.x * 0.5 or zoom * 180 > size.x:
			if absf(p.x - prev.x) < 180 * zoom: draw_line(prev, p, col, w, true)
		prev = p

func _draw_airports() -> void:
	var s := Game.s
	var mine := {}
	for r in s.routes:
		mine[r.from] = true
		mine[r.to] = true
	var rect := Rect2(Vector2(-20, -20), size + Vector2(40, 40))
	for a in Data.AP_LIST:
		var p := to_screen(a.lon, a.lat)
		if not rect.has_point(p): continue
		var is_hub: bool = a.iata in s.hubs
		var in_net: bool = mine.has(a.iata)
		if not is_hub and not in_net and a.size < 3 and zoom < 6: continue
		var r: float = 1.5 + a.size * 0.7 + (2.0 if is_hub else 0.0)
		var col: Color = hub_color if is_hub else (Color.WHITE if in_net else airport_color)
		if show_weather:
			var w := World.weather_at(a.iata)
			if not w.is_empty():
				var wc := Color(1, 0.3, 0.2, 0.55) if w.sev == 3 else (Color(1, 0.7, 0.2, 0.45) if w.sev == 2 else Color(0.7, 0.8, 1, 0.3))
				draw_circle(p, r + 6, wc)
		if a.premium: draw_arc(p, r + 2.5, 0, TAU, 16, Color(1, 0.85, 0.4, 0.8), 1.2, true)
		draw_circle(p, r, col)
		if a.iata == selected_airport: draw_arc(p, r + 5, 0, TAU, 24, Color.WHITE, 2, true)
		if is_hub or in_net or zoom >= 9 or (a.size >= 5 and zoom >= 4):
			draw_string(_font, p + Vector2(r + 3, 4), a.iata, HORIZONTAL_ALIGNMENT_LEFT, -1, 11, col.lerp(Color.WHITE, 0.3))

func _draw_plane(p: Vector2, rot: float, col: Color, sz: float, outline: bool) -> void:
	if not Rect2(Vector2(-20, -20), size + Vector2(40, 40)).has_point(p): return
	var t := Transform2D(rot, p)
	var body := PackedVector2Array([Vector2(1.0, 0), Vector2(-0.2, 0.22), Vector2(-0.35, 0.9), Vector2(-0.55, 0.9), Vector2(-0.5, 0.15),
		Vector2(-0.85, 0.12), Vector2(-1.0, 0.45), Vector2(-1.1, 0.45), Vector2(-1.0, 0), Vector2(-1.1, -0.45), Vector2(-1.0, -0.45),
		Vector2(-0.85, -0.12), Vector2(-0.5, -0.15), Vector2(-0.55, -0.9), Vector2(-0.35, -0.9), Vector2(-0.2, -0.22)])
	var pts := PackedVector2Array()
	for v in body: pts.append(t * (v * sz))
	draw_colored_polygon(pts, col)
	if outline: draw_polyline(pts + PackedVector2Array([pts[0]]), Color(0, 0, 0, 0.6), 1.0, true)

# ---------------------------------------------------------------- sterowanie
func _zoom_at(screen_p: Vector2, factor: float) -> void:
	var before := to_world(screen_p)
	zoom = clampf(zoom * factor, min_zoom, max_zoom)
	var after := to_world(screen_p)
	center += before - after
	queue_redraw()

func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton:
		if e.button_index == MOUSE_BUTTON_WHEEL_UP and e.pressed: _zoom_at(e.position, 1.15)
		elif e.button_index == MOUSE_BUTTON_WHEEL_DOWN and e.pressed: _zoom_at(e.position, 1 / 1.15)
		elif e.button_index == MOUSE_BUTTON_LEFT:
			if e.pressed:
				_dragging = true
				_drag_moved = 0
			else:
				_dragging = false
				if _drag_moved < 6: _click(e.position)
		accept_event()
	elif e is InputEventMouseMotion and _dragging and _touches.size() < 2:
		center -= e.relative / zoom
		_drag_moved += e.relative.length()
		accept_event()
	elif e is InputEventMagnifyGesture:
		_zoom_at(e.position, e.factor)
	elif e is InputEventPanGesture:
		center += e.delta * 4 / zoom
	elif e is InputEventScreenTouch:
		if e.pressed: _touches[e.index] = e.position
		else: _touches.erase(e.index)
		_pinch_dist = 0
	elif e is InputEventScreenDrag:
		_touches[e.index] = e.position
		if _touches.size() == 2:
			var ps: Array = _touches.values()
			var d: float = ps[0].distance_to(ps[1])
			if _pinch_dist > 0: _zoom_at((ps[0] + ps[1]) / 2, d / _pinch_dist)
			_pinch_dist = d
			_drag_moved = 100

func _click(p: Vector2) -> void:
	if not Game.has_game(): return
	# najpierw samoloty gracza
	for ac in Game.s.fleet:
		if ac.status != "flying": continue
		var pos := Game.position(ac)
		if to_screen(pos.lon, pos.lat).distance_to(p) < 14:
			aircraft_clicked.emit(ac.id)
			return
	var best := ""
	var bd := 16.0
	for a in Data.AP_LIST:
		var d := to_screen(a.lon, a.lat).distance_to(p)
		if d < bd:
			bd = d
			best = a.iata
	if best != "":
		selected_airport = best
		airport_clicked.emit(best)
	else:
		selected_airport = ""
