extends Control
## Hub 3D: lotnisko z prawdziwym układem pasów (data/runways.json) i rozbudowa terminalu, gate'ów i zaplecza.
## Pasy nie są zmieniane. Terminal i reszta zabudowy stawiane są automatycznie w wolnym miejscu obok pasów.
## Światło, niebo i kamera są w scenie scenes/3d/hub_view.tscn (możesz je zmieniać w edytorze).

var pauses_game := false
var iata := ""
var sel := "terminal"
var preview := ""
var site: Dictionary
var rws: Array = []          # [{r, len, node}]
var ft: Node3D               # układ terminala (u wzdłuż pasa, w w stronę pasa)
var groups := {}
var ghosts: Array[Node3D] = []
var cranes: Array[Node3D] = []
var preview_obj: Node3D
var apron: Node3D
var parked: Array[Node3D] = []
var mover := {}
var radar: Node3D
var apron_depth := 0.0
var taxi_off := 0.0
var _state := ""
var _ui_t := 0.0
var _mats := {}
var _progress: ProgressBar

@onready var cam: OrbitCamera = %Camera
@onready var world: Node3D = %World
@onready var side: PanelContainer = %Side
@onready var panel_box: VBoxContainer = %PanelBox

func _ready() -> void:
	%View.gui_input.connect(func(e: InputEvent): if cam.handle_input(e): accept_event())
	%Close.pressed.connect(close)
	%FocusTerminal.pressed.connect(func(): focus("terminal"))
	%WholeAirport.pressed.connect(func():
		cam.target = P(0, 0); cam.distance = 5200; cam.pitch = 1.0; cam.auto_rotate = 0.0)
	%TogglePanel.pressed.connect(func():
		%PanelScroll.visible = not %PanelScroll.visible
		%TogglePanel.text = "▾ Schowaj panel" if %PanelScroll.visible else "▴ Panel rozbudowy"
		_fit())
	get_viewport().size_changed.connect(_fit)
	_fit()

## Otwiera widok dla bazy (wywołaj przed dodaniem do drzewa albo zaraz po)
func open(hub: String) -> void:
	iata = hub
	Hubs.ensure(iata)
	if not is_node_ready(): await ready
	var a: Dictionary = Data.AP.get(iata, {})
	%Title.text = "Hub %s – %s" % [iata, a.get("city", "")]
	_build()
	Game.changed.connect(_on_changed)

func close() -> void:
	queue_free()

func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("ui_cancel"):
		close()
		get_viewport().set_input_as_handled()

## Telefon w pionie: panel rozbudowy na dole zamiast z prawej
func _fit() -> void:
	var vs := get_viewport_rect().size
	var open_p: bool = %PanelScroll.visible
	side.anchor_bottom = 1.0; side.offset_bottom = -6
	if vs.x < 700:
		side.anchor_left = 0.0; side.offset_left = 6
		side.anchor_top = 0.55 if open_p else 1.0
		side.offset_top = 0 if open_p else -52
	else:
		side.anchor_left = 1.0; side.offset_left = -350
		side.anchor_top = 0.0; side.offset_top = 52
		if not open_p:
			side.anchor_bottom = 0.0; side.offset_bottom = 100

# ---------------------------------------------------------------- geometria lotniska

static func seg_dist(px: float, py: float, r: Dictionary) -> float:
	var dx: float = r.x2 - r.x1; var dy: float = r.y2 - r.y1
	var l2 := dx * dx + dy * dy
	var t := clampf(((px - r.x1) * dx + (py - r.y1) * dy) / l2, 0, 1)
	return Vector2(px - (r.x1 + t * dx), py - (r.y1 + t * dy)).length()

## Miejsce na terminal: najbliżej punktu odniesienia, z dala od pasów, równolegle do najbliższego pasa
static func find_site(list: Array) -> Dictionary:
	var tries := [{"u": 950.0, "w0": -300.0, "w1": 480.0, "clear": 160.0}, {"u": 620.0, "w0": -240.0, "w1": 360.0, "clear": 130.0}, {"u": 420.0, "w0": -200.0, "w1": 280.0, "clear": 110.0}]
	for T: Dictionary in tries:
		var best := {}
		var gx := -4200.0
		while gx <= 4200:
			var gy := -4200.0
			while gy <= 4200:
				_try_site(list, T, gx, gy, best)
				gy += 120
			gx += 120
		if not best.is_empty(): return _orient(best)
	var r: Dictionary = list[0]
	var a := Vector2(r.x2 - r.x1, r.y2 - r.y1).normalized()
	return _orient({"x": (r.x1 + r.x2) / 2 - a.y * 900, "y": (r.y1 + r.y2) / 2 + a.x * 900, "ax": a.x, "ay": a.y, "nx": a.y, "ny": -a.x, "runway": r, "rdist": 900.0, "T": tries[2]})

static func _try_site(list: Array, T: Dictionary, gx: float, gy: float, best: Dictionary) -> void:
	var nr: Dictionary = {}
	var nd := 1e9
	for r: Dictionary in list:
		var d := seg_dist(gx, gy, r)
		if d < nd: nd = d; nr = r
	if nd < T.w1 + 150 or nd > 2600: return
	var a := Vector2(nr.x2 - nr.x1, nr.y2 - nr.y1).normalized()
	var n := Vector2(-a.y, a.x)
	if (nr.x1 - gx) * n.x + (nr.y1 - gy) * n.y < 0: n = -n
	for u: float in [-T.u, -T.u / 2, 0.0, T.u / 2, T.u]:
		for w: float in [T.w0, 0.0, T.w1 / 2, T.w1]:
			var px := gx + u * a.x + w * n.x; var py := gy + u * a.y + w * n.y
			for r: Dictionary in list:
				if seg_dist(px, py, r) < T.clear + r.w / 2: return
	var score := Vector2(gx, gy).length() + nd * 0.6
	if best.is_empty() or score < float(best.score):
		best.merge({"x": gx, "y": gy, "ax": a.x, "ay": a.y, "nx": n.x, "ny": n.y, "score": score, "runway": nr, "rdist": nd, "T": T}, true)

## Układ prawoskrętny: oś u odwracamy tak, by u × góra = w (wtedy grupa to czysty obrót, bez lustra)
static func _orient(S: Dictionary) -> Dictionary:
	if absf(S.nx - S.ay) > 1e-6 or absf(S.ny + S.ax) > 1e-6:
		S.ax = -S.ax; S.ay = -S.ay
	return S

## Lokalny układ terminala (u wzdłuż pasa, w w stronę pasa) -> świat (x = wschód, z = −północ)
func P(u: float, w: float, y := 0.0) -> Vector3:
	return Vector3(site.x + u * site.ax + w * site.nx, y, -(site.y + u * site.ay + w * site.ny))

# ---------------------------------------------------------------- materiały

func _noise(seed_v: int, freq: float, c0: String, c1: String) -> NoiseTexture2D:
	var n := FastNoiseLite.new()
	n.seed = seed_v; n.frequency = freq
	var t := NoiseTexture2D.new()
	t.width = 256; t.height = 256; t.seamless = true; t.noise = n
	var g := Gradient.new()
	g.set_color(0, Color(c0)); g.set_color(1, Color(c1))
	t.color_ramp = g
	return t

func M(c: String, rough := 0.7, metal := 0.0) -> StandardMaterial3D:
	var key := "%s|%s|%s" % [c, rough, metal]
	if _mats.has(key): return _mats[key]
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(c); m.roughness = rough; m.metallic = metal
	_mats[key] = m
	return m

## Szkło: gradient z ramami okien, nakładany trójwymiarowo (rozmiar nie rozciąga tekstury)
func glass() -> StandardMaterial3D:
	if _mats.has("glass"): return _mats.glass
	var img := Image.create(64, 64, false, Image.FORMAT_RGBA8)
	for y in 64:
		img.fill_rect(Rect2i(0, y, 64, 1), Color("#9fd3ff").lerp(Color("#2f6d9e"), y / 63.0))
	for x in range(0, 64, 16): img.fill_rect(Rect2i(x, 0, 2, 64), Color(1, 1, 1, 0.6).blend(Color("#7fb0d6")))
	img.fill_rect(Rect2i(0, 0, 64, 3), Color("#e0e8ee"))
	img.generate_mipmaps()
	var m := StandardMaterial3D.new()
	m.albedo_texture = ImageTexture.create_from_image(img)
	m.uv1_triplanar = true
	m.uv1_scale = Vector3(1.0 / 24, 1.0 / 12, 1.0 / 24)
	m.roughness = 0.15; m.metallic = 0.5
	m.emission_enabled = true; m.emission = Color("#0d2236"); m.emission_energy_multiplier = 0.4
	_mats.glass = m
	return m

func tex_mat(tex: Texture2D, tile: float, tint := "#ffffff", rough := 0.9) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = tex
	m.albedo_color = Color(tint)
	m.uv1_triplanar = true
	m.uv1_world_triplanar = true
	m.uv1_scale = Vector3.ONE / tile
	m.roughness = rough
	return m

func box(size: Vector3, mat: Material, pos: Vector3, parent: Node3D) -> MeshInstance3D:
	var b := BoxMesh.new()
	b.size = size
	var mi := PlaneBuilder.mi(b, mat, pos)
	parent.add_child(mi)
	return mi

func flat(size: Vector2, mat: Material, pos: Vector3, parent: Node3D) -> MeshInstance3D:
	var p := PlaneMesh.new()
	p.size = size
	var mi := PlaneBuilder.mi(p, mat, pos)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi

func cyl(rt: float, rb: float, h: float, mat: Material, pos: Vector3, parent: Node3D, seg := 16) -> MeshInstance3D:
	var c := CylinderMesh.new()
	c.top_radius = rt; c.bottom_radius = rb; c.height = h; c.radial_segments = seg
	var mi := PlaneBuilder.mi(c, mat, pos)
	parent.add_child(mi)
	return mi

## Napis (z tablicą w tle, jeśli podano kolor bg). Zwraca węzeł-uchwyt, który można obracać.
func label3d(text: String, size: float, col: Color, pos: Vector3, parent: Node3D, bg := Color(0, 0, 0, 0)) -> Node3D:
	var holder := Node3D.new()
	holder.position = pos
	parent.add_child(holder)
	var l := Label3D.new()
	l.text = text
	l.font_size = 64
	l.pixel_size = size / 64.0
	l.modulate = col
	l.outline_size = 0
	l.position = Vector3(0, 0, 0.05)
	l.double_sided = false
	if bg.a > 0:
		var b := box(Vector3(size * text.length() * 0.62 + size, size * 1.5, 0.3), M(bg.to_html(false), 0.6), Vector3(0, 0, -0.15), holder)
		b.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	holder.add_child(l)
	return holder

# ---------------------------------------------------------------- scena

func _build() -> void:
	var list := Data.runways(iata)
	site = find_site(list)
	var S := site
	var sun: DirectionalLight3D = %Sun
	sun.look_at_from_position(Vector3(S.x + 900, 1600, -S.y + 700), Vector3(S.x, 0, -S.y))
	# ziemia
	var grass := flat(Vector2(18000, 18000), tex_mat(_noise(5, 0.02, "#577540", "#6a8a4c"), 160.0, "#ffffff", 1.0), Vector3(S.x, 0, -S.y), world)
	grass.name = "Grass"
	# pasy startowe (prawdziwy układ!)
	var asph := _noise(9, 0.08, "#2e3338", "#41474d")
	for r: Dictionary in list:
		var dx: float = r.x2 - r.x1; var dz: float = -(r.y2 - r.y1)
		var length := Vector2(dx, dz).length()
		var grp := Node3D.new()
		grp.position = Vector3((r.x1 + r.x2) / 2, 0, -(r.y1 + r.y2) / 2)
		grp.rotation.y = atan2(dx, dz)
		world.add_child(grp)
		flat(Vector2(r.w * 3.2, length + 120), M("#6f8c53", 1.0), Vector3(0, 0.3, 0), grp)
		flat(Vector2(r.w * 1.6, length), tex_mat(asph, 40.0, "#9aa0a6", 0.85), Vector3(0, 0.7, 0), grp)
		_runway_marks(r, length, grp)
		rws.append({"r": r, "len": length, "node": grp})
	# droga kołowania równoległa do najbliższego pasa + łączniki
	var nr: Dictionary = S.runway
	var nd := Vector2(nr.x2 - nr.x1, nr.y2 - nr.y1)
	var nlen := nd.length()
	var side_s := signf((S.x - nr.x1) * (-nd.y) + (S.y - nr.y1) * nd.x)
	if side_s == 0: side_s = 1
	taxi_off = minf(220.0, S.rdist * 0.45)
	var tx: float = (nr.x1 + nr.x2) / 2 + (-nd.y / nlen) * taxi_off * side_s
	var ty: float = (nr.y1 + nr.y2) / 2 + (nd.x / nlen) * taxi_off * side_s
	var tg := Node3D.new()
	tg.position = Vector3(tx, 0, -ty)
	tg.rotation.y = atan2(nd.x, -nd.y)
	world.add_child(tg)
	var taxi := tex_mat(asph, 40.0, "#b8bec4")
	_mats.taxi = taxi
	flat(Vector2(23, nlen * 0.92), taxi, Vector3(0, 0.55, 0), tg)
	flat(Vector2(0.6, nlen * 0.92), M("#f2c200", 0.6), Vector3(0, 0.75, 0), tg)
	for f: float in [-0.45, 0.0, 0.45]:
		flat(Vector2(taxi_off + 10, 23), taxi, Vector3(-side_s * taxi_off / 2, 0.5, f * nlen), tg)
	# układ terminala
	ft = Node3D.new()
	ft.name = "Terminal"
	ft.position = Vector3(S.x, 0, -S.y)
	ft.basis = Basis(Vector3(S.ax, 0, -S.ay), Vector3.UP, Vector3(S.nx, 0, -S.ny))
	world.add_child(ft)
	apron_depth = S.T.w1 + 40
	# strona miejska: droga, parking, samochody
	flat(Vector2(1600, 26), tex_mat(asph, 40.0), Vector3(0, 0.4, -150), ft)
	flat(Vector2(260, 80), tex_mat(asph, 40.0, "#c4c8cc"), Vector3(-60, 0.42, -215), ft)
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	var car := BoxMesh.new(); car.size = Vector3(4.4, 1.5, 1.9)
	mm.mesh = car
	mm.instance_count = 96
	var car_cols := ["#e0e0e0", "#212121", "#9e9e9e", "#1565c0", "#c62828", "#ffffff", "#455a64"]
	for i in 96:
		mm.set_instance_transform(i, Transform3D(Basis(Vector3.UP, PI / 2), Vector3(-180 + (i % 24) * 10, 1.2, -245 + floori(i / 24.0) * 18)))
		mm.set_instance_color(i, Color(car_cols[i % car_cols.size()]))
	var cars := MultiMeshInstance3D.new()
	cars.multimesh = mm
	var cm := StandardMaterial3D.new(); cm.vertex_color_use_as_albedo = true; cm.roughness = 0.4; cm.metallic = 0.4
	cars.material_override = cm
	ft.add_child(cars)
	_tower()
	rebuild_all()
	_setup_mover()
	cam.target = P(0, 120)
	cam.distance = 700
	cam.pitch = 0.62
	cam.yaw = atan2(S.ax, -S.ay) + 0.6
	cam.min_distance = 60; cam.max_distance = 9000
	cam.bounds = 1e9
	cam.auto_rotate = 0.02
	var names: Array = list.map(func(r): return r.name)
	%Runways.text = "Pasy: %s (prawdziwy układ)" % ", ".join(names)
	_state = JSON.stringify(Hubs.get_hub(iata))
	render_panel()

func _runway_marks(r: Dictionary, length: float, grp: Node3D) -> void:
	var white := M("#f5f5f5", 0.8)
	var w: float = r.w
	flat(Vector2(0.9, length), white, Vector3(-w * 0.8 + 0.45, 0.8, 0), grp)
	flat(Vector2(0.9, length), white, Vector3(w * 0.8 - 0.45, 0.8, 0), grp)
	var y := -length / 2 + 400
	while y < length / 2 - 400:
		flat(Vector2(0.9, 30), white, Vector3(0, 0.8, y), grp)
		y += 50
	var n := 16 if w >= 45 else 12
	var sw := (w * 1.6 - 6) / (n * 2)
	for end: int in [-1, 1]:
		for i in n:
			flat(Vector2(sw, 30), white, Vector3(-w * 0.8 + 3 + i * sw * 2 + sw, 0.8, end * (length / 2 - 21)), grp)
		for x: float in [-6.0, 6.0]:
			flat(Vector2(6, 45), white, Vector3(x, 0.8, end * (length / 2 - 422)), grp)
	var parts: PackedStringArray = str(r.name).split("/")
	for k in parts.size():
		var end := 1 if k == 0 else -1
		var l := Label3D.new()
		l.text = parts[k]
		l.font_size = 64
		l.pixel_size = 18.0 / 64.0
		l.modulate = Color("#f5f5f5")
		l.outline_size = 0
		l.rotation = Vector3(-PI / 2, 0 if end > 0 else PI, 0)
		l.position = Vector3(0, 0.85, end * (length / 2 - 70))
		grp.add_child(l)
	# światła krawędziowe co 60 m
	var cnt := int(length / 60)
	var lm := MultiMesh.new()
	lm.transform_format = MultiMesh.TRANSFORM_3D
	var s := SphereMesh.new(); s.radius = 0.9; s.height = 1.8; s.radial_segments = 6; s.rings = 3
	lm.mesh = s
	lm.instance_count = (cnt + 1) * 2
	var k := 0
	for i in cnt + 1:
		for sx: int in [-1, 1]:
			lm.set_instance_transform(k, Transform3D(Basis(), Vector3(sx * w * 0.82, 0.8, -length / 2 + i * length / cnt)))
			k += 1
	var li := MultiMeshInstance3D.new()
	li.multimesh = lm
	li.material_override = PlaneBuilder.unshaded(Color("#fff7d0"))
	li.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	grp.add_child(li)

func _tower() -> void:
	var g := Node3D.new()
	g.position = Vector3(-260, 0, 330)
	ft.add_child(g)
	cyl(4, 5.5, 62, M("#f2f4f6"), Vector3(0, 31, 0), g)
	cyl(10, 8, 9, glass(), Vector3(0, 67, 0), g, 12)
	cyl(11, 11, 1.5, M("#e7ebee", 0.5, 0.3), Vector3(0, 72.5, 0), g, 12)
	cyl(0.3, 0.3, 12, M("#aeb8c1", 0.35, 0.6), Vector3(0, 79, 0), g, 6)
	radar = box(Vector3(10, 1.6, 1), M("#aeb8c1", 0.35, 0.6), Vector3(0, 85, 0), g)

# ---------------------------------------------------------------- obiekty wg poziomu

static func terminal_dims(L: int) -> Dictionary:
	return {"len": 120.0 + 100 * L, "dep": 55.0 + 10 * L, "h": 15.0 + 3 * L, "piers": maxi(0, L - 2), "pier_len": 150.0 + 45 * L}

static func pier_us(d: Dictionary) -> Array:
	match int(d.piers):
		1: return [0.0]
		2: return [-d.len * 0.28, d.len * 0.28]
		3: return [-d.len * 0.36, 0.0, d.len * 0.36]
	return []

static func stand_slots(T: int) -> Array:
	var d := terminal_dims(T)
	var slots: Array = []
	var pu := pier_us(d)
	var u: float = -d.len / 2 + 40
	while u <= d.len / 2 - 40:
		if pu.all(func(p): return absf(u - p) > 125): slots.append({"u": u, "w": 50.0, "rot": 0.0, "bridge": true})
		u += 72
	for p: float in pu:
		var w := 80.0
		while w <= d.pier_len - 10:
			for sg: int in [-1, 1]: slots.append({"u": p + sg * 70, "w": w, "rot": sg * PI / 2, "bridge": true})
			w += 70
	var far := maxf(d.pier_len + 110, 170)
	u = -420
	while u <= 420:
		slots.append({"u": u, "w": far, "rot": 0.0, "bridge": false})
		u += 70
	return slots

func build_terminal(L: int, ghost: bool) -> Node3D:
	var g := Node3D.new()
	var d := terminal_dims(L)
	var roof_m := M("#e7ebee", 0.5, 0.3)
	box(Vector3(d.len, d.h, d.dep), glass(), Vector3(0, d.h / 2, -d.dep / 2), g)
	box(Vector3(d.len + 10, 1.5, d.dep + 6), roof_m, Vector3(0, d.h + 0.5, -d.dep / 2), g)
	var arc := cyl(d.dep * 0.5, d.dep * 0.5, d.len + 10, roof_m, Vector3(0, d.h - 1, -d.dep / 2), g, 32)
	arc.basis = Basis(Vector3(0, 0.18, 0), Vector3(1, 0, 0), Vector3(0, 0, -1))  # oś wzdłuż terminalu, spłaszczony łuk
	# podjazd od strony miasta
	box(Vector3(d.len * 0.8, 1.2, 14), M("#f2f4f6"), Vector3(0, 7, -d.dep - 7), g)
	var u: float = -d.len * 0.38
	while u <= d.len * 0.38:
		box(Vector3(1.2, 7, 1.2), M("#aeb8c1", 0.35, 0.6), Vector3(u, 3.5, -d.dep - 12), g)
		u += 30
	for p: float in pier_us(d):
		box(Vector3(36, 12, d.pier_len), glass(), Vector3(p, 6, d.pier_len / 2), g)
		box(Vector3(40, 1.2, d.pier_len + 4), roof_m, Vector3(p, 12.6, d.pier_len / 2), g)
	if not ghost:
		var s := Game.s
		var c1 := Color(str(s.airline.livery.colors[0]))
		var txt := "%s · %s" % [str(s.airline.name).to_upper(), iata]
		var size := minf(d.len * 0.6, 160.0) / maxf(8.0, txt.length()) * 1.5
		var fg := Color.WHITE if PlaneBuilder.is_dark(c1) else Color("#111111")
		label3d(txt, size, fg, Vector3(0, d.h + 6, 0.6), g, c1)
		var back := label3d(txt, size, fg, Vector3(0, d.h + 6, -d.dep - 0.6), g, c1)
		back.rotation.y = PI
	return g

func build_gates(G: int, T: int, ghost_from := 0) -> Node3D:
	var g := Node3D.new()
	var count: int = Hubs.UPG.gates.count[G]
	var used := stand_slots(T).slice(0, count)
	var yellow := M("#f2c200", 0.6)
	for i in used.size():
		if i < ghost_from: continue
		var s: Dictionary = used[i]
		var sg := Node3D.new()
		sg.position = Vector3(s.u, 0, s.w)
		sg.rotation.y = s.rot
		g.add_child(sg)
		flat(Vector2(0.8, 60), yellow, Vector3(0, 0.9, 22), sg)
		flat(Vector2(10, 0.8), yellow, Vector3(0, 0.9, -6), sg)
		if s.bridge:
			var tube := box(Vector3(4.2, 4, 40), M("#d9dee3", 0.4, 0.4), Vector3(0, 5.5, -26), sg)
			tube.rotation.y = 0.08
			box(Vector3(1, 5, 1), M("#aeb8c1", 0.35, 0.6), Vector3(0.8, 2.5, -12), sg)
			cyl(3.5, 3.5, 5, M("#d9dee3", 0.4, 0.4), Vector3(-3, 5.5, -45), sg, 12)
		else:
			var bus := box(Vector3(12, 3.2, 2.6), M("#1e88e5"), Vector3(14, 1.7, -4), sg)
			bus.rotation.y = 0.3
	g.set_meta("slots", used)
	return g

func build_lounge(l: int) -> Node3D:
	var g := Node3D.new()
	var d := terminal_dims(Hubs.lvl(iata, "terminal"))
	var gold := M("#d4a72c", 0.3, 0.7)
	for i in l:
		var x: float = -d.len * 0.3 + i * 48
		box(Vector3(40, 6, 24), glass(), Vector3(x, d.h + 4, -d.dep * 0.5), g)
		box(Vector3(42, 0.8, 26), gold, Vector3(x, d.h + 7.4, -d.dep * 0.5), g)
		for k in 4:
			var s := SphereMesh.new(); s.radius = 2.2; s.height = 4.4
			g.add_child(PlaneBuilder.mi(s, M("#2e7d32"), Vector3(x - 14 + k * 9, d.h + 3, -d.dep * 0.5 + 15)))
	return g

func build_mro(l: int) -> Node3D:
	var g := Node3D.new()
	var d := terminal_dims(Hubs.lvl(iata, "terminal"))
	for i in l:
		var x: float = d.len / 2 + 170 + i * 115
		box(Vector3(95, 22, 80), M("#cfd8dc", 0.5, 0.4), Vector3(x, 11, 60), g)
		var roof := cyl(47.5, 47.5, 80, M("#90a4ae", 0.4, 0.5), Vector3(x, 22, 60), g, 24)
		roof.basis = Basis(Vector3(1, 0, 0), Vector3(0, 0, 1), Vector3(0, -0.25, 0))  # oś w głąb hangaru, spłaszczony łuk
		box(Vector3(80, 18, 0.6), M("#607d8b", 0.5, 0.6), Vector3(x, 9, 100.4), g)
		label3d("MRO %s %d" % [Game.s.airline.code, i + 1], 4.0, Color.WHITE, Vector3(x, 26, 101.2), g, Color("#263238"))
	return g

func build_cargo(l: int) -> Node3D:
	var g := Node3D.new()
	var d := terminal_dims(Hubs.lvl(iata, "terminal"))
	var cols := ["#c62828", "#1565c0", "#2e7d32", "#ef6c00", "#6a1b9a", "#455a64"]
	for i in l:
		var x: float = -d.len / 2 - 190 - i * 140
		box(Vector3(120, 16, 64), M("#eceff1"), Vector3(x, 8, 40), g)
		box(Vector3(122, 1, 66), M("#78909c"), Vector3(x, 16.5, 40), g)
		for k in 18:
			box(Vector3(6, 2.6, 2.6), M(cols[(k * 7 + i) % cols.size()], 0.6, 0.4), Vector3(x - 50 + (k % 9) * 12, 1.3 + floori(k / 9.0) * 2.7, 86), g)
	return g

func build_fuel(l: int) -> Node3D:
	var g := Node3D.new()
	var d := terminal_dims(Hubs.lvl(iata, "terminal"))
	for i in l * 3:
		var p := Vector3(d.len / 2 + 120 + (i % 3) * 30, 7, -230 - floori(i / 3.0) * 32)
		cyl(12, 12, 14, M("#eceff1", 0.4, 0.4), p, g, 24)
		cyl(12.2, 12.2, 0.6, M("#c62828"), Vector3(p.x, 14.2, p.z), g, 24)
	return g

func builder(key: String, lvl: int, ghost := false, ghost_from := 0) -> Node3D:
	var T := Hubs.lvl(iata, "terminal")
	match key:
		"terminal": return build_terminal(lvl, ghost)
		"gates": return build_gates(lvl, T, ghost_from)
		"lounge": return build_lounge(lvl)
		"mro": return build_mro(lvl)
		"cargo": return build_cargo(lvl)
		"fuel": return build_fuel(lvl)
	return Node3D.new()

## Półprzezroczysty „duch” budynku: pomarańczowy = w budowie, niebieski = podgląd rozbudowy
func ghostify(n: Node, col: Color) -> Node:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(col, 0.28)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.no_depth_test = false
	_ghost_walk(n, m)
	return n

func _ghost_walk(n: Node, m: Material) -> void:
	for c in n.get_children():
		if c is GeometryInstance3D:
			(c as GeometryInstance3D).material_override = m
			(c as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if c is Label3D: (c as Label3D).visible = false
		_ghost_walk(c, m)

func rebuild_all() -> void:
	var h := Hubs.get_hub(iata)
	for k in groups: groups[k].queue_free()
	for gh in ghosts: gh.queue_free()
	ghosts.clear(); cranes.clear(); groups.clear()
	for key: String in Hubs.KEYS:
		var g := builder(key, int(h[key]))
		g.name = key
		ft.add_child(g)
		groups[key] = g
	_build_apron()
	_park_planes()
	var b: Variant = h.get("build")
	if b is Dictionary:
		var gf := 0
		if b.key == "gates": gf = Hubs.UPG.gates.count[int(h.gates)]
		var gh := ghostify(builder(b.key, int(b.lvl), true, gf), Color("#ffa726")) as Node3D
		ft.add_child(gh)
		ghosts.append(gh)
		_add_cranes(b.key, int(b.lvl))
	if preview != "": show_preview(preview, true)

## Płyta postojowa rośnie razem z terminalem i liczbą stanowisk
func _build_apron() -> void:
	if apron: apron.queue_free()
	var h := Hubs.get_hub(iata)
	var b: Variant = h.get("build")
	var T := maxi(int(h.terminal), int(b.lvl) if b is Dictionary and b.key == "terminal" else 0)
	var G := maxi(int(h.gates), int(b.lvl) if b is Dictionary and b.key == "gates" else 0)
	var d := terminal_dims(T)
	var slots := stand_slots(T).slice(0, Hubs.UPG.gates.count[G])
	var u0: float = -d.len / 2 - 60; var u1: float = d.len / 2 + 60
	for sl: Dictionary in slots:
		u0 = minf(u0, sl.u - 60); u1 = maxf(u1, sl.u + 60)
	var length := u1 - u0 + 80
	apron = Node3D.new()
	ft.add_child(apron)
	flat(Vector2(length, apron_depth), tex_mat(_noise(13, 0.03, "#a9aeb3", "#c3c7cb"), 60.0), Vector3((u0 + u1) / 2, 0.4, apron_depth / 2), apron)
	var ll := maxf(10.0, site.rdist - apron_depth - taxi_off + 30)
	for u: float in [u0 + 40, u1 - 40]:
		flat(Vector2(26, ll), _mats.taxi, Vector3(u, 0.45, apron_depth + ll / 2 - 10), apron)

func _add_cranes(key: String, lvl: int) -> void:
	var d := terminal_dims(Hubs.lvl(iata, "terminal"))
	var at := {"terminal": [Vector2(-d.len * 0.3, -40), Vector2(d.len * 0.3, -60)], "gates": [Vector2(0, 160)], "lounge": [Vector2(-d.len * 0.3, -d.dep)],
		"mro": [Vector2(d.len / 2 + 170 + (lvl - 1) * 115, 0)], "cargo": [Vector2(-d.len / 2 - 190 - (lvl - 1) * 140, -10)], "fuel": [Vector2(d.len / 2 + 150, -190)]}
	var yellow := M("#f2c200", 0.6)
	var dark := M("#30363c")
	for p: Vector2 in at.get(key, [Vector2.ZERO]):
		var c := Node3D.new()
		c.position = Vector3(p.x, 0, p.y)
		box(Vector3(2.4, 70, 2.4), yellow, Vector3(0, 35, 0), c)
		var jib := Node3D.new()
		jib.name = "Jib"
		jib.position.y = 70
		c.add_child(jib)
		box(Vector3(60, 1.8, 1.8), yellow, Vector3(20, 0, 0), jib)
		box(Vector3(6, 3, 3), dark, Vector3(-12, 0, 0), jib)
		box(Vector3(3, 3, 3), M("#f2f4f6"), Vector3(2, -2, 0), jib)
		cyl(0.15, 0.15, 30, dark, Vector3(40, -15, 0), jib, 4)
		box(Vector3(8, 2, 2), M("#8d6e63"), Vector3(40, -31, 0), jib)
		c.set_meta("sp", randf_range(0.1, 0.22))
		ft.add_child(c)
		cranes.append(c); ghosts.append(c)

func show_preview(key: String, keep := false) -> void:
	var h := Hubs.get_hub(iata)
	if preview_obj:
		preview_obj.queue_free()
		preview_obj = null
	var b: Variant = h.get("build")
	if key == "" or int(h[key]) >= int(Hubs.UPG[key].max) or (b is Dictionary and b.key == key):
		if not keep: preview = ""
		return
	preview = key
	var nxt := int(h[key]) + 1
	var g: Node3D
	if key in ["lounge", "mro", "cargo", "fuel"]:
		# tylko nowe elementy (różnica między poziomami)
		g = builder(key, nxt)
		var old := builder(key, int(h[key]))
		var keep_n := old.get_child_count()
		old.free()
		for i in keep_n: g.get_child(0).free()
	else:
		g = builder(key, nxt, true, Hubs.UPG.gates.count[int(h.gates)] if key == "gates" else 0)
	preview_obj = ghostify(g, Color("#4fc3f7")) as Node3D
	ft.add_child(preview_obj)

## Samoloty na stanowiskach: Twoje maszyny stojące teraz w hubie + trochę ruchu innych linii
func _park_planes() -> void:
	var s := Game.s
	for p in parked: p.queue_free()
	parked.clear()
	var gates: Node3D = groups.get("gates")
	if gates == null: return
	var slots: Array = gates.get_meta("slots", [])
	var lg: Dictionary = s.airline.get("logo", {})
	var logo: Texture2D = Data.logo_texture(lg.id) if lg.get("type") == "preset" else null
	var list: Array = []
	for a: Dictionary in s.fleet:
		if a.status != "flying" and a.at == iata: list.append({"m": Game.model(a), "liv": s.airline.livery, "logo": logo, "name": s.airline.name})
	var ais: Array = s.ai.filter(func(a): return s.aiRoutes.any(func(r): return r.ai == a.id and (r.a == iata or r.b == iata)))
	var types := ["a20n", "b38m", "a21n", "e195e2", "b789"]
	var n_ai := mini(4, floori(slots.size() * 0.35))
	for i in n_ai:
		if ais.is_empty(): break
		var a: Dictionary = ais[i % ais.size()]
		list.append({"m": Data.AC[types[(i * 3 + 1) % types.size()]], "liv": {"pattern": "tail", "colors": [a.color, "#ffffff", a.color]}, "logo": null, "name": a.name})
	for i in mini(list.size(), mini(10, slots.size())):
		var sl: Dictionary = slots[i]
		var p: Dictionary = list[i]
		var pl := PlaneBuilder.build(p.m, p.liv, p.logo, p.name)
		var L: float = pl.get_meta("L")
		pl.rotation.y = sl.rot + PI / 2  # nos w stronę budynku
		pl.position = Vector3(sl.u, 0, sl.w + (0.0 if sl.rot != 0 else L * 0.15))
		if sl.rot != 0: pl.position.x = sl.u + signf(sl.rot) * L * 0.12
		ft.add_child(pl)
		parked.append(pl)

## Samolot startujący z najdłuższego pasa
func _setup_mover() -> void:
	if rws.is_empty(): return
	var best: Dictionary = rws[0]
	for r: Dictionary in rws:
		if r.len > best.len: best = r
	var s := Game.s
	var m: AircraftType = Game.model(s.fleet[0]) if s.fleet.size() > 0 else Data.AC.get("a20n")
	var lg: Dictionary = s.airline.get("logo", {})
	var pl := PlaneBuilder.build(m, s.airline.livery, Data.logo_texture(lg.id) if lg.get("type") == "preset" else null, s.airline.name)
	world.add_child(pl)
	mover = {"pl": pl, "rw": best, "t": -6.0}

func focus(key: String) -> void:
	var d := terminal_dims(Hubs.lvl(iata, "terminal"))
	var at := {"terminal": [0.0, 40.0, 520.0], "gates": [0.0, 80.0, 420.0], "lounge": [-d.len * 0.3, -40.0, 420.0], "mro": [d.len / 2 + 250, 60.0, 700.0],
		"cargo": [-d.len / 2 - 260, 40.0, 700.0], "fuel": [d.len / 2 + 150, -250.0, 500.0]}
	var a: Array = at.get(key, [0.0, 0.0, 1000.0])
	cam.target = P(a[0], a[1])
	cam.distance = a[2]
	cam.pitch = 0.65
	cam.auto_rotate = 0.0

func _process(dt: float) -> void:
	if ft == null: return
	for c in cranes:
		if is_instance_valid(c): c.get_node("Jib").rotation.y += dt * float(c.get_meta("sp"))
	if radar: radar.rotation.y += dt * 2
	for p in parked:
		if is_instance_valid(p): PlaneBuilder.animate(p, dt)
	if not mover.is_empty():
		mover.t += dt
		var T := 26.0
		if mover.t > T: mover.t = -8.0
		var pl: Node3D = mover.pl
		pl.visible = mover.t >= 0
		if mover.t >= 0:
			var rw: Dictionary = mover.rw
			var grp: Node3D = rw.node
			var length: float = rw.len
			var k: float = mover.t / T
			var roll := minf(1.0, k / 0.45)
			var dist := (roll * roll * 0.45 if k < 0.45 else 0.45 + (k - 0.45) * 1.6) * length
			var lift := 0.0 if k < 0.45 else pow((k - 0.45) / 0.55, 1.6) * 420
			var dir := Vector3(sin(grp.rotation.y), 0, cos(grp.rotation.y))
			var start := grp.position + dir * (-length / 2 + 120)
			pl.position = start + dir * dist
			pl.position.y = lift
			pl.rotation = Vector3(0, grp.rotation.y - PI / 2, 0.0 if k < 0.45 else minf(0.2, (k - 0.45) * 1.2))
			PlaneBuilder.animate(pl, dt, 40.0)
	_ui_t += dt
	if _ui_t > 1.0:
		_ui_t = 0
		var b: Variant = Hubs.get_hub(iata).get("build")
		if b is Dictionary and is_instance_valid(_progress): _progress.value = Hubs.progress(iata) * 100

# ---------------------------------------------------------------- panel rozbudowy

func _on_changed() -> void:
	var st := JSON.stringify(Hubs.get_hub(iata))
	if st != _state:
		_state = st
		rebuild_all()
		render_panel()

func render_panel() -> void:
	Ui.clear(panel_box)
	var h := Hubs.ensure(iata)
	var cong := Hubs.congestion(iata)
	panel_box.add_child(Ui.label("Samoloty latające z/do %s: %d / stanowiska: %d" % [iata, Hubs.based(iata), Hubs.gates(iata)], "Bad" if cong > 0 else "Muted", true))
	if cong > 0: panel_box.add_child(Ui.label("⚠ Za mało gate'ów – korki i opóźnienia w hubie! Rozbuduj gate'y.", "Bad", true))
	var b: Variant = h.get("build")
	if b is Dictionary:
		var bar := Ui.bar(Hubs.progress(iata) * 100, 100, Color("#ffd54f"))
		_progress = bar
		var left: float = maxf(0.0, (float(b.until) - Game.s.t) / 1440.0)
		panel_box.add_child(Ui.card(Ui.vbox([Ui.label("🏗️ Budowa: %s → poz. %d (zostało %.1f dnia)" % [Hubs.UPG[b.key].name, b.lvl, left], "Gold", true), bar])))
	for key: String in Hubs.KEYS:
		var u: Dictionary = Hubs.UPG[key]
		if u.get("pax", false) and Game.mode == "cargo": continue
		var l := int(h[key])
		var nxt := l + 1
		var why := Hubs.can_build(iata, key)
		var on := sel == key
		var v := Ui.vbox([], 4)
		var pips := ""
		for i in int(u.max): pips += "●" if i < l else "○"
		var head := Button.new()
		head.text = "%s %s   %s" % [u.icon, u.name, pips]
		head.alignment = HORIZONTAL_ALIGNMENT_LEFT
		head.flat = not on
		head.pressed.connect(func():
			sel = key
			focus(key)
			show_preview(key)
			render_panel())
		v.add_child(head)
		if on:
			v.add_child(Ui.label(u.desc, "Muted", true))
			v.add_child(Ui.label("Teraz: " + (Hubs.effect_text(key, l) if l > 0 else "brak"), "", true))
			if nxt <= int(u.max):
				v.add_child(Ui.label("Poziom %d: %s" % [nxt, Hubs.effect_text(key, nxt)], "Good", true))
				var cost := Hubs.cost(iata, key, nxt)
				var row := Ui.hbox([
					Ui.button("Ukryj podgląd" if preview == key else "Podgląd rozbudowy", func():
						if preview == key:
							show_preview("")
						else:
							show_preview(key)
							focus(key)
						render_panel()),
					Ui.spacer(),
					Ui.button("🏗️ Buduj %s · %d dni" % [U.money(cost), u.days[nxt]], func():
						get_tree().current_scene.confirm("Rozbudować: %s do poziomu %d za %s? Budowa potrwa %d dni." % [u.name, nxt, U.money(cost), u.days[nxt]], func():
							if Hubs.start_build(iata, key):
								show_preview("")
								Sfx.play("purchase", 0.6), "Buduj"), "Primary", why != "" or Game.s.cash < cost),
				])
				v.add_child(row)
				if why != "": v.add_child(Ui.label(why, "Bad", true))
			else:
				v.add_child(Ui.label("★ Maksymalny poziom", "Gold"))
		panel_box.add_child(v)
	panel_box.add_child(Ui.label("Utrzymanie rozbudowy: %s dziennie za każdy poziom ponad podstawowy." % U.money(Data.bal.hub_upkeep), "Muted", true))
