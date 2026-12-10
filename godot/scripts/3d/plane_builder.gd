class_name PlaneBuilder
extends RefCounted
## Buduje samolot 3D z kodu: z prawdziwych wymiarów (AircraftType.length_m/span_m/diameter_m)
## i z kształtu (AircraftType.look). Malowanie = tekstura rysowana według wzoru i kolorów linii.
## Jeśli samolot ma przypisany własny model (AircraftType.model_3d, np. .glb z Blendera),
## używany jest ten model zamiast modelu z kodu.
##
## Układ: nos w stronę +X, góra +Y, koła stoją na y = 0.
## Zwracany węzeł ma metadane: L, span, D, H (wysokość do czubka ogona) i "props" (śmigła).

const DEFAULT_LOOK := {"ratio": 10.0, "nose": "airbus", "wing": "low", "eng": "fan", "engN": 1, "engSize": 1.0,
	"tail": "conv", "winglet": "none", "gear": 2, "deck2": 0.0, "rows": 1, "fixed": false, "strut": false,
	"finH": 1.7, "tailLen": 0.22}

static var _mat_cache := {}

## Wymiary samolotu: L (długość), span (rozpiętość), D (średnica kadłuba) w metrach
static func dims(m: AircraftType) -> Dictionary:
	if m.length_m > 0:
		return {"L": m.length_m, "span": m.span_m if m.span_m > 0 else m.length_m * 0.95, "D": m.diameter_m if m.diameter_m > 0 else m.length_m / 10.0}
	var L := 10.0 + sqrt(m.cap) * 3.2
	return {"L": L, "span": L * 0.95, "D": L / float(m.look.get("ratio", 10.0))}

static func build(m: AircraftType, livery: Dictionary, logo: Texture2D = null, airline_name := "") -> Node3D:
	if m.model_3d:
		return _custom(m)
	return _procedural(m, livery, logo, airline_name)

## Własny model gracza (.glb / .tscn). Ustawiamy go na ziemi i liczymy wymiary z jego obrysu.
static func _custom(m: AircraftType) -> Node3D:
	var root := Node3D.new()
	root.name = "Plane_" + m.id
	var inst := m.model_3d.instantiate()
	root.add_child(inst)
	var box := _aabb(inst, Transform3D.IDENTITY)
	if inst is Node3D and box.size != Vector3.ZERO:
		(inst as Node3D).position.y -= box.position.y
	var d := dims(m)
	root.set_meta("L", maxf(box.size.x, box.size.z) if box.size != Vector3.ZERO else d.L)
	root.set_meta("span", minf(box.size.x, box.size.z) if box.size != Vector3.ZERO else d.span)
	root.set_meta("D", d.D)
	root.set_meta("H", box.size.y if box.size != Vector3.ZERO else d.D * 2.5)
	root.set_meta("props", [])
	return root

static func _aabb(n: Node, xf: Transform3D) -> AABB:
	var out := AABB()
	var first := true
	var t := xf
	if n is Node3D: t = xf * (n as Node3D).transform
	if n is VisualInstance3D:
		var b: AABB = t * (n as VisualInstance3D).get_aabb()
		out = b; first = false
	for c in n.get_children():
		var cb := _aabb(c, t)
		if cb.size == Vector3.ZERO: continue
		if first: out = cb; first = false
		else: out = out.merge(cb)
	return out

# ---------------------------------------------------------------- materiały

static func mat(color: Variant, rough := 0.42, metal := 0.18, tex: Texture2D = null) -> StandardMaterial3D:
	var c: Color = color if color is Color else Color(str(color))
	var key := "%s|%s|%s" % [c.to_html(), rough, metal]
	if tex == null and _mat_cache.has(key): return _mat_cache[key]
	var mt := StandardMaterial3D.new()
	mt.albedo_color = c
	mt.roughness = rough
	mt.metallic = metal
	mt.cull_mode = BaseMaterial3D.CULL_DISABLED
	if tex:
		mt.albedo_texture = tex
		mt.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	else:
		_mat_cache[key] = mt
	return mt

static func unshaded(c: Color) -> StandardMaterial3D:
	var mt := StandardMaterial3D.new()
	mt.albedo_color = c
	mt.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return mt

static func is_dark(c: Color) -> bool:
	return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.45

# ---------------------------------------------------------------- siatki

## Siatka z trójkątów (kolejność wierzchołków jak w Three.js – przeciwnie do wskazówek zegara)
static func mesh_from(pos: PackedVector3Array, idx: PackedInt32Array, uv := PackedVector2Array(), smooth := true) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	if not smooth:
		for i in range(0, idx.size(), 3):
			for k in [0, 2, 1]:
				if uv.size(): st.set_uv(uv[idx[i + k]])
				st.add_vertex(pos[idx[i + k]])
		st.generate_normals()
		return st.commit()
	for i in pos.size():
		if uv.size(): st.set_uv(uv[i])
		st.add_vertex(pos[i])
	for i in range(0, idx.size(), 3):
		st.add_index(idx[i]); st.add_index(idx[i + 2]); st.add_index(idx[i + 1])
	st.generate_normals()
	return st.commit()

## Płaski kształt 2D (w płaszczyźnie XY) wyciągnięty na grubość `depth` wzdłuż Z (od -depth/2 do +depth/2).
## Zwraca [pozycje, indeksy, uv]. UV = pozycja XY podzielona przez `uv_size`.
static func extrude(poly: PackedVector2Array, depth: float, uv_size := Vector2.ONE) -> Array:
	var pos := PackedVector3Array()
	var uv := PackedVector2Array()
	var idx := PackedInt32Array()
	var tri := Geometry2D.triangulate_polygon(poly)
	var n := poly.size()
	var ccw := not Geometry2D.is_polygon_clockwise(poly)
	for side: float in [1.0, -1.0]:
		var base := pos.size()
		for p in poly:
			pos.append(Vector3(p.x, p.y, side * depth / 2)); uv.append(p / uv_size)
		for i in range(0, tri.size(), 3):
			var a := tri[i]; var b := tri[i + 1]; var c := tri[i + 2]
			var front := (side > 0) == ccw
			if front: idx.append_array([base + a, base + b, base + c])
			else: idx.append_array([base + a, base + c, base + b])
	for i in n:
		var j := (i + 1) % n
		var base := pos.size()
		var a := poly[i]; var b := poly[j]
		pos.append_array([Vector3(a.x, a.y, depth / 2), Vector3(b.x, b.y, depth / 2), Vector3(b.x, b.y, -depth / 2), Vector3(a.x, a.y, -depth / 2)])
		uv.append_array([a / uv_size, b / uv_size, b / uv_size, a / uv_size])
		if ccw: idx.append_array([base, base + 3, base + 2, base, base + 2, base + 1])
		else: idx.append_array([base, base + 2, base + 3, base, base + 1, base + 2])
	return [pos, idx, uv]

static func xform(data: Array, t: Transform3D) -> Array:
	var p: PackedVector3Array = data[0].duplicate()
	for i in p.size(): p[i] = t * p[i]
	var idx: PackedInt32Array = data[1].duplicate()
	if t.basis.determinant() < 0:
		for i in range(0, idx.size(), 3):
			var tmp := idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = tmp
	return [p, idx, data[2]]

static func mi(mesh: Mesh, material: Material, pos := Vector3.ZERO) -> MeshInstance3D:
	var m := MeshInstance3D.new()
	m.mesh = mesh
	m.material_override = material
	m.position = pos
	return m

static func data_mesh(data: Array, smooth := false) -> ArrayMesh:
	return mesh_from(data[0], data[1], data[2], smooth)

## Obrys skrzydła: krawędź natarcia w x=0, cięciwa w stronę −X, rozpiętość w +Z, grubość w Y
static func planform(root_c: float, tip_c: float, semi: float, sweep_deg: float, thick: float) -> Dictionary:
	var sw := tan(deg_to_rad(sweep_deg)) * semi
	var poly := PackedVector2Array([Vector2(0, 0), Vector2(sw, semi), Vector2(sw + tip_c, semi), Vector2(root_c, 0)])
	var d := extrude(poly, thick)
	# (x, y, z) -> (-x, -z, y): rozpiętość na Z, cięciwa do tyłu
	var t := Transform3D(Basis(Vector3(-1, 0, 0), Vector3(0, 0, 1), Vector3(0, -1, 0)), Vector3.ZERO)
	return {"data": xform(d, t), "sw": sw}

static func mirror_z(data: Array) -> Array:
	return xform(data, Transform3D(Basis.from_scale(Vector3(1, 1, -1)), Vector3.ZERO))

## Gondola silnika: przód w x=0, oś wzdłuż −X
static func nacelle(length: float, rad: float, col: Color, fan := true) -> Node3D:
	var pts: Array[Vector2] = []
	var n := 14
	for i in n + 1:
		var t := float(i) / n
		var r := rad * (0.86 + t * 1.1 if t < 0.12 else (1.0 if t < 0.65 else 1.0 - (t - 0.65) * 0.75))
		pts.append(Vector2(r, t * length))
	pts.append(Vector2(rad * 0.45, length * 1.02)); pts.append(Vector2(0.01, length * 1.12))
	var seg := 28
	var pos := PackedVector3Array(); var idx := PackedInt32Array()
	for i in pts.size():
		for j in seg + 1:
			var ph := TAU * j / seg
			pos.append(Vector3(-pts[i].y, pts[i].x * cos(ph), pts[i].x * sin(ph)))
	for i in pts.size() - 1:
		for j in seg:
			var a := i * (seg + 1) + j; var b := a + seg + 1
			idx.append_array([a, a + 1, b, b, a + 1, b + 1])
	var g := Node3D.new()
	g.add_child(mi(mesh_from(pos, idx), mat(col, 0.3, 0.3)))
	var intake := CylinderMesh.new()
	intake.top_radius = rad * 0.85; intake.bottom_radius = rad * 0.85; intake.height = 0.02; intake.radial_segments = 24
	var im := mi(intake, mat(Color("#1a1f25"), 0.8, 0.1), Vector3(-length * 0.04, 0, 0))
	im.rotation.z = PI / 2
	g.add_child(im)
	if fan:
		var cone := CylinderMesh.new()
		cone.top_radius = 0.0; cone.bottom_radius = rad * 0.25; cone.height = rad * 0.5; cone.radial_segments = 16
		var cm := mi(cone, mat(Color("#c9ced4"), 0.4, 0.6), Vector3(-length * 0.02 + rad * 0.1, 0, 0))
		cm.rotation.z = -PI / 2
		g.add_child(cm)
	return g

static func propeller(rad: float, blades: int, col := Color("#2a2f35")) -> Node3D:
	var p := Node3D.new()
	var hub := CylinderMesh.new()
	hub.top_radius = 0.0; hub.bottom_radius = rad * 0.16; hub.height = rad * 0.45; hub.radial_segments = 16
	var hm := mi(hub, mat(Color("#e8ecef"), 0.4, 0.4))
	hm.rotation.z = -PI / 2
	p.add_child(hm)
	for i in blades:
		var arm := Node3D.new()
		arm.rotation.x = float(i) / blades * TAU
		var b := BoxMesh.new()
		b.size = Vector3(rad * 0.06, rad, rad * 0.14)
		var bm := mi(b, mat(col, 0.6, 0.1), Vector3(0, rad / 2, 0))
		bm.rotation.y = 0.25
		arm.add_child(bm)
		p.add_child(arm)
	return p

static func wheels(r: float, n: int, width: float) -> Node3D:
	var g := Node3D.new()
	var tire := mat(Color("#15181b"), 0.9, 0.0)
	var rim := mat(Color("#9aa3ab"), 0.4, 0.6)
	var xs: Array = [-1, 0, 1] if n == 6 else ([-0.5, 0.5] if n == 4 else [0])
	var tm := CylinderMesh.new(); tm.top_radius = r; tm.bottom_radius = r; tm.height = width; tm.radial_segments = 18
	var rm := CylinderMesh.new(); rm.top_radius = r * 0.55; rm.bottom_radius = r * 0.55; rm.height = width * 1.02; rm.radial_segments = 12
	for x in xs:
		for z in [-1, 1]:
			var p := Vector3(x * r * 2.3, 0, z * width * 0.75)
			var w := mi(tm, tire, p); w.rotation.x = PI / 2; g.add_child(w)
			var h := mi(rm, rim, p); h.rotation.x = PI / 2; g.add_child(h)
	if xs.size() > 1:
		var bb := BoxMesh.new(); bb.size = Vector3(r * 2.3 * (xs.size() - 1) + r, r * 0.25, width * 0.4)
		g.add_child(mi(bb, rim))
	return g

# ---------------------------------------------------------------- tekstury

static func _fuselage_texture(m: AircraftType, liv: Dictionary, k: Dictionary, L: float, D: float, nose: float, tail: float) -> ImageTexture:
	var W := 2048; var H := 512
	var img := Image.create(W, H, false, Image.FORMAT_RGBA8)
	var cols: Array = liv.get("colors", ["#1565c0", "#90caf9", "#ffffff"])
	var c1 := Color(str(cols[0])); var c2 := Color(str(cols[1])); var c3 := Color(str(cols[2]))
	var pat: String = liv.get("pattern", "classic")
	var v_of := func(h: float) -> float: return acos(clampf(h, -1, 1)) / TAU
	var band := func(u0: float, u1: float, h0: float, h1: float, col: Color) -> void:
		var va: float = v_of.call(h1); var vb: float = v_of.call(h0)
		var x0 := int(u0 * W); var w := maxi(1, int(u1 * W) - x0)
		var hh := int((vb - va) * H) + 1
		img.fill_rect(Rect2i(x0, int(va * H), w, hh), col)
		img.fill_rect(Rect2i(x0, int((1.0 - vb) * H), w, hh), col)
	var curve := func(u0: float, u1: float, f0: Callable, f1: Callable, col: Color) -> void:
		var x := int(u0 * W)
		while x < int(u1 * W):
			var u := float(x) / W
			band.call(u, u + 2.0 / W, f0.call(u), f1.call(u), col)
			x += 2
	var base := c1 if pat == "full" else Color("#f4f6f8")
	img.fill(base)
	if pat != "full": band.call(0.0, 1.0, -1.0, -0.55, Color("#b9c2ca") if pat == "retro" else Color("#dde3e8"))
	var tail_u := 1.0 - tail / L; var nose_u := nose / L
	match pat:
		"classic":
			band.call(0.02, tail_u + 0.05, -0.08, 0.1, c1); band.call(0.02, tail_u + 0.05, -0.2, -0.12, c2)
		"retro":
			band.call(0.0, 1.0, -0.1, 0.32, c1); band.call(0.0, 1.0, -0.2, -0.13, c2); band.call(0.0, 1.0, 0.34, 0.38, c3)
		"stripes":
			band.call(0.04, 0.98, -0.02, 0.05, c1); band.call(0.04, 0.98, -0.1, -0.04, c2); band.call(0.04, 0.98, -0.18, -0.12, c3)
		"belly":
			band.call(0.0, 1.0, -1.0, -0.38, c1); band.call(0.0, 1.0, -0.38, -0.3, c2)
		"full":
			band.call(0.0, 1.0, -1.0, -0.6, c2); band.call(0.0, 1.0, -0.6, -0.52, c3)
		"nose":
			band.call(0.0, nose_u * 1.25, -1.0, 1.0, c1); band.call(nose_u * 1.25, nose_u * 1.25 + 0.05, -1.0, 1.0, c2); band.call(tail_u, 1.0, -1.0, 1.0, c1)
		"swoosh":
			var lo := func(u: float) -> float: return -0.6 + pow((u - 0.18) / 0.82, 1.6) * 1.7
			var hi := func(u: float) -> float: return -0.5 + pow((u - 0.18) / 0.82, 1.6) * 1.75
			curve.call(0.18, 1.0, func(_u: float) -> float: return -1.0, lo, c1)
			curve.call(0.18, 1.0, lo, hi, c2)
		"tail":
			band.call(tail_u - 0.02, 1.0, 0.3, 1.0, c1)
	# okna pasażerskie
	var r := D / 2
	var win_c := Color("#d9e8f5") if pat == "full" or pat == "retro" or is_dark(base) else Color("#22303d")
	var cabin0 := nose_u + 0.045; var cabin1 := tail_u - 0.03
	if m.type != "cargo":
		var pitch := (0.7 if k.eng == "prop" or k.nose == "single" else 0.53) / L * W
		var ww := maxf(2.0, 0.24 / L * W)
		var hh := 0.36 / r / TAU * H
		var rows: Array = [0.2, 0.72] if int(k.rows) == 2 else [0.2]
		for hr in rows:
			var x := cabin0 * W
			while x < cabin1 * W:
				var v: float = v_of.call(hr) * H
				for vy in [v, H - v]:
					img.fill_rect(Rect2i(int(x), int(vy - hh / 2), int(ww), maxi(2, int(hh))), win_c)
				x += pitch
	# drzwi (obrys)
	var door_c := Color(0.16, 0.2, 0.24, 1.0).lerp(base, 0.45)
	var door_h := minf(1.9, D * 0.62) / (TAU * r) * H
	var door_w := 0.9 / L * W
	var doors: Array = [nose_u + 0.01, 0.2] if m.type == "cargo" else [nose_u + 0.01, 0.42, tail_u - 0.02]
	for du in doors:
		var vc: float = v_of.call(0.02) * H
		var dw := door_w * 3.5 if du == 0.2 and m.type == "cargo" else door_w
		for vy in [vc, H - vc]:
			var rc := Rect2i(int(du * W), int(vy - door_h / 2), int(dw), int(door_h))
			img.fill_rect(Rect2i(rc.position.x, rc.position.y, rc.size.x, 2), door_c)
			img.fill_rect(Rect2i(rc.position.x, rc.end.y - 2, rc.size.x, 2), door_c)
			img.fill_rect(Rect2i(rc.position.x, rc.position.y, 2, rc.size.y), door_c)
			img.fill_rect(Rect2i(rc.end.x - 2, rc.position.y, 2, rc.size.y), door_c)
	# okna kokpitu
	var cu0 := nose_u * 0.42; var cu1 := nose_u * 0.82
	var v0: float = v_of.call(0.62) * H; var v1: float = v_of.call(0.3) * H
	img.fill_rect(Rect2i(int(cu0 * W), int(v0), int((cu1 - cu0) * W), int(v1 - v0)), Color("#121a22"))
	img.fill_rect(Rect2i(int(cu0 * W), int(H - v1), int((cu1 - cu0) * W), int(v1 - v0)), Color("#121a22"))
	# panelowanie
	var x := 0.0
	while x < W:
		img.fill_rect(Rect2i(int(x), 0, 1, H), img.get_pixel(int(x), H / 4).darkened(0.05))
		x += W / 60.0
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

static func _fin_texture(liv: Dictionary) -> ImageTexture:
	var S := 256
	var img := Image.create(S, S, false, Image.FORMAT_RGBA8)
	var cols: Array = liv.get("colors", ["#1565c0", "#90caf9", "#ffffff"])
	var c1 := Color(str(cols[0])); var c2 := Color(str(cols[1])); var c3 := Color(str(cols[2]))
	var pat: String = liv.get("pattern", "classic")
	img.fill(c2 if pat == "full" else c1)
	# UV: x 0..1 = od krawędzi natarcia do tyłu, y 0 = dół statecznika (obraz: y 0 = góra)
	var poly_fill := func(pts: PackedVector2Array, col: Color) -> void:
		for yy in S:
			for xx in S:
				if Geometry2D.is_point_in_polygon(Vector2(xx, yy), pts): img.set_pixel(xx, yy, col)
	match pat:
		"tail": poly_fill.call(PackedVector2Array([Vector2(0, S * 0.95), Vector2(S, S * 0.25), Vector2(S, S * 0.4), Vector2(0, S * 1.1)]), c2)
		"stripes":
			img.fill_rect(Rect2i(0, int(S * 0.66), S, int(S * 0.07)), c2); img.fill_rect(Rect2i(0, int(S * 0.76), S, int(S * 0.07)), c3)
		"retro": img.fill_rect(Rect2i(0, int(S * 0.22), S, int(S * 0.08)), Color.WHITE)
		"full": poly_fill.call(PackedVector2Array([Vector2(S * 0.3, S), Vector2(S, S * 0.1), Vector2(S, S)]), c3)
		"swoosh": poly_fill.call(PackedVector2Array([Vector2(0, S), Vector2(S * 0.5, S * 0.6), Vector2(S, 0), Vector2(S, S * 0.18), Vector2(S * 0.6, S * 0.72), Vector2(S * 0.25, S)]), c2)
		"belly": img.fill_rect(Rect2i(0, int(S * 0.86), S, int(S * 0.14)), c2)
		"nose", "classic": img.fill_rect(Rect2i(0, int(S * 0.9), S, int(S * 0.1)), c2)
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)

# ---------------------------------------------------------------- składanie samolotu

static func _procedural(m: AircraftType, liv: Dictionary, logo: Texture2D, airline_name: String) -> Node3D:
	if liv.is_empty(): liv = {"pattern": "classic", "colors": ["#1565c0", "#90caf9", "#ffffff"]}
	var k := DEFAULT_LOOK.duplicate()
	k.merge(m.look, true)
	var d := dims(m)
	var L: float = d.L; var span: float = d.span; var D: float = d.D
	var pat: String = liv.get("pattern", "classic")
	var cols: Array = liv.get("colors", ["#1565c0", "#90caf9", "#ffffff"])
	var c1 := Color(str(cols[0])); var c2 := Color(str(cols[1])); var c3 := Color(str(cols[2]))
	var root := Node3D.new()
	root.name = "Plane_" + m.id
	var plane := Node3D.new()
	root.add_child(plane)
	var props: Array = []
	var sy := 1.2 if int(k.rows) == 2 else 1.04
	var nose_k: String = k.nose
	var shape := m.shape

	# --- kadłub
	var nose := D * (1.9 if nose_k in ["b787", "a350"] else (1.2 if nose_k == "prop" else (1.0 if nose_k == "single" else (1.55 if nose_k == "b737" else 1.65))))
	var tail := L * float(k.tailLen) * 1.25
	var drop := 0.12 if nose_k in ["boeing", "b737"] else (0.08 if nose_k == "b787" else 0.04)
	var ttail: bool = k.tail == "T"
	var prof := func(s: float) -> Vector2:
		var x := s * L
		var r := D / 2; var cy := 0.0
		if x < nose:
			var t := x / nose
			var e := 0.35 if nose_k == "single" else (0.45 if nose_k in ["boeing", "b737"] else 0.5)
			r = D / 2 * pow(1.0 - pow(1.0 - t, 2), e)
			cy = -drop * D * pow(1.0 - t, 1.5)
			if nose_k == "single": r = maxf(r, D * 0.18)
		elif x > L - tail:
			var t := (x - (L - tail)) / tail
			r = D / 2 * (1.0 - 0.86 * pow(t, 1.25))
			cy = (D / 2 - r) * (0.8 if ttail else 0.9)
		return Vector2(r, cy)
	var N := 90; var M := 40
	var pos := PackedVector3Array(); var uv := PackedVector2Array(); var idx := PackedInt32Array()
	for i in N + 1:
		var s := float(i) / N
		var pr: Vector2 = prof.call(s)
		for j in M + 1:
			var th := float(j) / M * TAU
			pos.append(Vector3(L / 2 - s * L, pr.y + pr.x * sy * cos(th), pr.x * sin(th)))
			uv.append(Vector2(s, float(j) / M))
	for i in N:
		for j in M:
			var a := i * (M + 1) + j; var b := a + M + 1
			idx.append_array([a, b, a + 1, b, b + 1, a + 1])
	var ftex := _fuselage_texture(m, liv, k, L, D, nose, tail)
	var fus := mi(mesh_from(pos, idx, uv), mat(Color.WHITE, 0.32, 0.12, ftex))
	fus.name = "Fuselage"
	plane.add_child(fus)
	var X := func(s: float) -> float: return L / 2 - s * L
	var top := func(s: float) -> float:
		var p: Vector2 = prof.call(s)
		return p.y + p.x * sy
	var bot := func(s: float) -> float:
		var p: Vector2 = prof.call(s)
		return p.y - p.x * sy

	# --- garb 747
	var deck2 := float(k.deck2)
	if deck2 > 0 and deck2 < 1:
		var hl := L * (deck2 + 0.04)
		var hp := PackedVector3Array(); var hi := PackedInt32Array()
		var seg := 24
		for i in 17:
			var t := i / 16.0
			var rr := D * 0.34 * sqrt(sin(PI * minf(1.0, t * 1.6) / 2)) * (1.0 - (t - 0.75) * 2.6 if t > 0.75 else 1.0)
			for j in seg + 1:
				var ph := TAU * j / seg
				hp.append(Vector3(-t * hl, rr * cos(ph) * 1.05, rr * sin(ph) * 1.15))
		for i in 16:
			for j in seg:
				var a := i * (seg + 1) + j; var b := a + seg + 1
				hi.append_array([a, a + 1, b, b, a + 1, b + 1])
		plane.add_child(mi(mesh_from(hp, hi), mat(c1 if pat == "full" else Color("#f4f6f8"), 0.42, 0.18), Vector3(X.call(0.035), D * 0.3, 0)))

	# --- skrzydła
	var eng: String = k.eng
	var jet := eng == "fan" or eng == "rear"
	var big := shape == "wide" or shape == "jumbo"
	var sweep := (32.0 if big else 26.0) if jet else 3.0
	var semi := span / 2 - D * 0.35
	var chord := float(k.get("chord", 0.16 if jet else 0.12))
	var root_c := L * chord * ((0.95 if shape == "jumbo" else 1.05) if jet else 1.05)
	var tip_c := root_c * (0.26 if jet else 0.62)
	var thick := root_c * (0.09 if jet else 0.1)
	var high: bool = k.wing == "high"
	var wing_s := float(k.get("wingPos", (0.45 if eng == "rear" else 0.37) if jet else 0.38))
	var wing_y: float = (top.call(wing_s) - thick * 0.5) if high else (bot.call(wing_s) + D * 0.2)
	var dih := deg_to_rad(1.2 if high else 5.5 + float(k.get("dihedral", 0.0)) * 3)
	var wing_mat := mat(Color("#cfd6dd"), 0.48, 0.35)
	var P := planform(root_c, tip_c, semi, sweep, thick)
	var wing_le_x: float = X.call(wing_s)
	var wing_tip_y := func(z: float) -> float: return wing_y + tan(dih) * z
	var le_x := func(z: float) -> float: return wing_le_x - P.sw * (z / semi)
	var winglet: String = k.winglet
	for sg: int in [1, -1]:
		var wd: Array = P.data if sg > 0 else mirror_z(P.data)
		var w := mi(data_mesh(wd), wing_mat, Vector3(wing_le_x, wing_y, sg * D * 0.35))
		w.rotation.x = -sg * dih
		plane.add_child(w)
		if jet and winglet not in ["none", "raked", "fin"]:
			var wh := tip_c * 0.9 if winglet == "fence" else (span * 0.045 if winglet in ["a350", "blended"] else span * 0.055)
			var wpoly := PackedVector2Array([Vector2(0, 0), Vector2(tip_c * 0.45, wh), Vector2(tip_c * 0.75, wh), Vector2(tip_c, 0)])
			var wgd := xform(extrude(wpoly, thick * 0.3), Transform3D(Basis(Vector3.UP, PI), Vector3.ZERO))
			var wl := mi(data_mesh(wgd), mat(c1 if pat in ["full", "tail", "swoosh"] else c2), Vector3(le_x.call(semi), wing_tip_y.call(semi), sg * (D * 0.35 + semi)))
			wl.rotation.x = sg * 0.2
			plane.add_child(wl)
			if winglet == "split" or winglet == "fence":
				var w2 := wl.duplicate() as MeshInstance3D
				w2.scale.y = -0.5 if winglet == "split" else -0.6
				plane.add_child(w2)
		if k.strut:
			var a := Vector3(X.call(wing_s + 0.04), bot.call(wing_s + 0.04) + 0.1, sg * D * 0.45)
			var b := Vector3(le_x.call(semi * 0.55) - root_c * 0.3, wing_y, sg * (D * 0.35 + semi * 0.55))
			plane.add_child(_rod(a, b, 0.06, wing_mat))
	# owiewka skrzydło–kadłub
	if not high and D > 2.5:
		var sp := SphereMesh.new(); sp.radius = 1; sp.height = 2
		var fair := mi(sp, mat(Color("#e3e8ec")), Vector3(wing_le_x - root_c * 0.45, bot.call(wing_s) + D * 0.12, 0))
		fair.scale = Vector3(root_c * 0.75, D * 0.22, D * 0.5)
		plane.add_child(fair)

	# --- usterzenie pionowe
	var fh := D * float(k.finH) * 0.95
	var fin_root := tail * 0.95; var fin_sweep_top := fin_root * 0.62; var fin_tip := fin_root * 0.38
	var fin_thick := maxf(0.12, D * 0.06)
	var fpoly := PackedVector2Array([Vector2(0, 0), Vector2(fin_sweep_top, fh), Vector2(fin_sweep_top + fin_tip, fh), Vector2(fin_root, 0)])
	var fd := extrude(fpoly, fin_thick, Vector2(fin_sweep_top + fin_tip, -fh))
	var fuv: PackedVector2Array = fd[2]
	for i in fuv.size(): fuv[i].y = 1.0 + fuv[i].y   # y 0 (dół) -> v 1, góra -> v 0
	fd = xform(fd, Transform3D(Basis(Vector3.UP, PI), Vector3.ZERO))
	var fin_s := 1.0 - tail / L
	var fin_pos := Vector3(X.call(fin_s) + 0.1, top.call(fin_s + 0.03) - D * 0.06, 0)
	var fin := mi(data_mesh(fd), mat(Color.WHITE, 0.42, 0.18, _fin_texture(liv)), fin_pos)
	fin.name = "Fin"
	plane.add_child(fin)
	if logo:
		for side: int in [1, -1]:
			var spr := Sprite3D.new()
			spr.texture = logo
			spr.pixel_size = fh * 0.4 / maxf(1.0, logo.get_height())
			spr.position = fin_pos + Vector3(-(fin_sweep_top + fin_tip) * 0.58, fh * 0.55, side * (fin_thick / 2 + 0.03))
			spr.rotation.y = 0.0 if side > 0 else PI
			spr.double_sided = false
			spr.shaded = true
			plane.add_child(spr)
	var fin_color := c2 if pat == "full" else c1

	# --- usterzenie poziome
	var hs := span * (0.28 if ttail else 0.34) / 2
	var hc := fin_root * (0.5 if ttail else 0.62)
	var HP := planform(hc, hc * 0.4, hs, 30.0 if jet else 8.0, hc * 0.08)
	var h_mat := mat(fin_color if ttail else Color("#cfd6dd"), 0.45, 0.3)
	for sg: int in [1, -1]:
		var hd: Array = HP.data if sg > 0 else mirror_z(HP.data)
		var hp2: Vector3
		if ttail: hp2 = Vector3(fin_pos.x - fin_sweep_top * 0.9, fin_pos.y + fh, 0)
		else: hp2 = Vector3(X.call(1.0 - tail / L * 0.8), (top.call(0.93) + bot.call(0.93)) / 2 + D * 0.05, sg * D * 0.12)
		var h := mi(data_mesh(hd), h_mat, hp2)
		h.rotation.x = -sg * (0.02 if ttail else 0.08)
		plane.add_child(h)

	# --- silniki
	var eng_cols := {"tail": c3, "belly": c1, "full": c3, "swoosh": c1, "nose": c2, "stripes": c1}
	var eng_col: Color = eng_cols.get(pat, Color("#eef1f4"))
	if pat == "classic" and k.get("engColor", false): eng_col = c1
	var eng_size := float(k.engSize)
	if eng == "fan":
		var le := D * eng_size * (0.78 if shape == "jumbo" else 1.12)
		var re := D * eng_size * (0.2 if shape == "jumbo" else 0.27)
		var spots: Array = [0.33, 0.64] if int(k.engN) == 2 else [0.35]
		for f in spots:
			for sg: int in [1, -1]:
				var z: float = semi * f
				var wx: float = le_x.call(z); var wy: float = wing_tip_y.call(z)
				var n := nacelle(le, re, eng_col)
				n.position = Vector3(wx + le * 0.62, wy - re * 1.05 - thick * 0.2, sg * (D * 0.35 + z))
				plane.add_child(n)
				var pb := BoxMesh.new(); pb.size = Vector3(le * 0.75, re * 0.7, re * 0.22)
				plane.add_child(mi(pb, wing_mat, Vector3(wx + le * 0.05, wy - re * 0.45, sg * (D * 0.35 + z))))
	elif eng == "rear":
		var le := D * 1.15; var re := D * 0.21
		for sg: int in [1, -1]:
			var n := nacelle(le, re, eng_col)
			n.position = Vector3(X.call(0.74), top.call(0.74) - D * 0.15, sg * (D / 2 + re * 1.25))
			plane.add_child(n)
			var pb := BoxMesh.new(); pb.size = Vector3(le * 0.5, re * 0.35, re * 1.2)
			plane.add_child(mi(pb, wing_mat, Vector3(X.call(0.74) - le * 0.5, top.call(0.74) - D * 0.18, sg * (D / 2 + re * 0.3))))
	elif eng == "prop":
		var prr := float(k.get("propR", 0.85)) * D * 0.78
		var le := root_c * (1.5 if k.get("longNac", false) else 1.25); var re := D * 0.17
		var six := m.id in ["atr72", "atr42", "atr72f", "q400"]
		for sg: int in [1, -1]:
			var z := semi * (0.28 if high else 0.3)
			var wx: float = le_x.call(z)
			var ny: float = (wing_tip_y.call(z) - re * 0.6) if high else (wing_tip_y.call(z) + re * 0.2)
			var n := nacelle(le, re, Color("#f2f4f6") if eng_col == Color("#eef1f4") else eng_col, false)
			n.position = Vector3(wx + le * 0.35, ny, sg * (D * 0.35 + z))
			plane.add_child(n)
			var p := propeller(prr, 6 if six else 4)
			p.position = Vector3(wx + le * 0.38, ny, sg * (D * 0.35 + z))
			plane.add_child(p); props.append(p)
	elif eng == "single":
		var p := propeller(D * 0.65, 3)
		p.position = Vector3(L / 2 + 0.15, 0, 0)
		plane.add_child(p); props.append(p)

	# --- podwozie
	var gear_h := D * ((0.65 if k.fixed else 0.5) if high else (0.75 if eng == "prop" else (0.72 if big else 0.85)))
	var ground_y: float = bot.call(0.45) - gear_h
	var wr := maxf(0.28, D * 0.15); var wwid := wr * 0.7
	var strut_mat := mat(Color("#b8c0c7"), 0.3, 0.7)
	var leg := func(x: float, z: float, n: int, top_y: float) -> void:
		plane.add_child(_rod(Vector3(x, ground_y + wr, z), Vector3(x, top_y, z), wr * 0.18, strut_mat))
		var wg := wheels(wr, n, wwid)
		wg.position = Vector3(x, ground_y + wr, z)
		plane.add_child(wg)
	leg.call(X.call(0.1 if nose_k == "single" else 0.085), 0.0, 2, bot.call(0.085) + 0.05)
	var mg_s := float(k.get("mainGearPos", 0.5 if high else wing_s + root_c / L * 0.55))
	var mg_z := D * 0.55 if high else D * 0.35 + semi * 0.1 + (semi * 0.05 if shape == "jumbo" else 0.0)
	for sg: int in [1, -1]:
		leg.call(X.call(mg_s), sg * mg_z, int(k.gear), (bot.call(mg_s) + 0.2) if high else wing_y)
	if k.get("bodyGear", false):
		for sg: int in [1, -1]: leg.call(X.call(mg_s + 0.04), sg * D * 0.22, 4, bot.call(mg_s + 0.04) + 0.1)
	if high and not k.fixed:
		for sg: int in [1, -1]:
			var sp := SphereMesh.new(); sp.radius = 1; sp.height = 2
			var pod := mi(sp, mat(Color("#e8ecef")), Vector3(X.call(mg_s), bot.call(mg_s) + D * 0.05, sg * D * 0.46))
			pod.scale = Vector3(root_c * 0.6, D * 0.18, D * 0.16)
			plane.add_child(pod)

	# --- napis linii na kadłubie
	if airline_name != "":
		var tail_u := 1.0 - tail / L; var nose_u := nose / L
		var cx: float = X.call(nose_u + (tail_u - nose_u) * 0.42)
		var name_col := c3 if pat == "full" else c1
		var base := c1 if pat == "full" else Color("#f4f6f8")
		if is_dark(base) == is_dark(name_col): name_col = Color.WHITE if pat == "full" else Color("#1a2733")
		var hgt := D * 0.5 * sy * 0.5
		for side: int in [1, -1]:
			var lb := Label3D.new()
			lb.text = airline_name
			lb.modulate = name_col
			lb.outline_size = 0
			lb.font_size = 96
			lb.pixel_size = minf(D * 0.32, (1.0 - tail / L - nose / L) * L * 0.6 / maxf(6.0, airline_name.length()) * 1.6) / 96.0
			lb.double_sided = false
			lb.shaded = true
			lb.position = Vector3(cx, hgt, side * sqrt(maxf(0.0, (D / 2) * (D / 2) - (hgt / sy) * (hgt / sy))) * 1.0 + side * 0.04)
			lb.rotation.y = 0.0 if side > 0 else PI
			lb.rotation.x = -side * 0.0
			plane.add_child(lb)

	# --- światła pozycyjne
	var lamp := SphereMesh.new(); lamp.radius = 0.12; lamp.height = 0.24
	var nav_z := D * 0.35 + semi
	plane.add_child(mi(lamp, unshaded(Color("#ff2b2b")), Vector3(le_x.call(semi) - tip_c * 0.3, wing_tip_y.call(semi), -nav_z)))
	plane.add_child(mi(lamp, unshaded(Color("#2bff6a")), Vector3(le_x.call(semi) - tip_c * 0.3, wing_tip_y.call(semi), nav_z)))
	var beacon := mi(lamp, unshaded(Color("#ff3b1f")), Vector3(X.call(0.4), top.call(0.4) + 0.05, 0))
	beacon.name = "Beacon"
	plane.add_child(beacon)

	plane.position.y = -ground_y
	root.set_meta("L", L); root.set_meta("span", span); root.set_meta("D", D)
	root.set_meta("H", fin_pos.y + fh - ground_y)
	root.set_meta("props", props)
	root.set_meta("beacon", beacon)
	return root

## Pręt (cylinder) od a do b
static func _rod(a: Vector3, b: Vector3, r: float, material: Material) -> MeshInstance3D:
	var cm := CylinderMesh.new()
	cm.top_radius = r; cm.bottom_radius = r; cm.height = a.distance_to(b); cm.radial_segments = 8
	var m := mi(cm, material, (a + b) / 2)
	var dir := (b - a).normalized()
	var axis := Vector3.UP.cross(dir)
	if axis.length() > 0.0001:
		m.basis = Basis(axis.normalized(), Vector3.UP.angle_to(dir))
	return m

## Animacja: kręcące się śmigła i migające światło. propeller_speed w obrotach/s (rad/s).
static func animate(root: Node3D, dt: float, prop_speed := 0.6) -> void:
	var t: float = root.get_meta("t", 0.0) + dt
	root.set_meta("t", t)
	for p in root.get_meta("props", []):
		(p as Node3D).rotation.x += dt * prop_speed
	var b: MeshInstance3D = root.get_meta("beacon", null)
	if b:
		(b.material_override as StandardMaterial3D).albedo_color = Color("#ff5a3a") if sin(t * 6) > 0.85 else Color("#5a1208")
