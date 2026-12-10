extends SceneTree
## Generuje scenę budynku hangaru: scenes/3d/hangar_building.tscn
## Uruchom: godot --headless --path . -s tools/make_hangar.gd
## UWAGA: ponowne uruchomienie nadpisze zmiany zrobione ręcznie w edytorze.
## Po wygenerowaniu możesz w edytorze przesuwać/usuwać/dodawać elementy (szafki, beczki, lampy...).

const W := 140.0   # szerokość (oś X)
const DP := 130.0  # głębokość (oś Z, brama od strony +Z)
const H := 32.0    # wysokość

var hroot: Node3D

func _init() -> void:
	hroot = Node3D.new()
	hroot.name = "HangarBuilding"
	_environment()
	_floor()
	_walls()
	_roof()
	_equipment()
	_no_shadow(hroot.get_node("Walls"))
	_no_shadow(hroot.get_node("Roof"))
	_no_shadow(hroot.get_node("Ground"))
	_set_owner(hroot)
	var ps := PackedScene.new()
	ps.pack(hroot)
	DirAccess.make_dir_recursive_absolute("res://scenes/3d")
	var err := ResourceSaver.save(ps, "res://scenes/3d/hangar_building.tscn")
	print("saved hangar_building.tscn ", err)
	quit()

func _no_shadow(n: Node) -> void:
	for c in n.get_children():
		if c is GeometryInstance3D: (c as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_no_shadow(c)

func _set_owner(n: Node) -> void:
	for c in n.get_children():
		c.owner = hroot
		_set_owner(c)

func _mat(c: String, rough := 0.6, metal := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(c)
	m.roughness = rough
	m.metallic = metal
	return m

func _add(parent: Node, n: Node, nm: String, pos := Vector3.ZERO) -> Node:
	n.name = nm
	if n is Node3D: (n as Node3D).position = pos
	parent.add_child(n, true)
	return n

func _box(parent: Node, nm: String, size: Vector3, pos: Vector3, m: Material) -> MeshInstance3D:
	var bm := BoxMesh.new()
	bm.size = size
	var mi := MeshInstance3D.new()
	mi.mesh = bm
	mi.material_override = m
	return _add(parent, mi, nm, pos) as MeshInstance3D

func _cyl(parent: Node, nm: String, r_top: float, r_bot: float, h: float, pos: Vector3, m: Material, seg := 16) -> MeshInstance3D:
	var cm := CylinderMesh.new()
	cm.top_radius = r_top; cm.bottom_radius = r_bot; cm.height = h; cm.radial_segments = seg
	var mi := MeshInstance3D.new()
	mi.mesh = cm
	mi.material_override = m
	return _add(parent, mi, nm, pos) as MeshInstance3D

func _plane(parent: Node, nm: String, size: Vector2, pos: Vector3, m: Material) -> MeshInstance3D:
	var pm := PlaneMesh.new()
	pm.size = size
	var mi := MeshInstance3D.new()
	mi.mesh = pm
	mi.material_override = m
	return _add(parent, mi, nm, pos) as MeshInstance3D

func _noise_tex(seed_v: int, freq: float, c0: String, c1: String) -> NoiseTexture2D:
	var n := FastNoiseLite.new()
	n.seed = seed_v
	n.frequency = freq
	n.fractal_octaves = 4
	var t := NoiseTexture2D.new()
	t.width = 512; t.height = 512
	t.seamless = true
	t.noise = n
	var g := Gradient.new()
	g.set_color(0, Color(c0)); g.set_color(1, Color(c1))
	t.color_ramp = g
	t.generate_mipmaps = true
	return t

func _environment() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	var sky := Sky.new()
	var sm := ProceduralSkyMaterial.new()
	sm.sky_top_color = Color("#5f97d1")
	sm.sky_horizon_color = Color("#bcd6ee")
	sm.ground_horizon_color = Color("#bcd6ee")
	sm.ground_bottom_color = Color("#5d7f45")
	sky.sky_material = sm
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#d8d4cc")
	env.ambient_light_energy = 0.45
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.fog_enabled = false
	env.tonemap_exposure = 0.85
	env.fog_light_color = Color("#9fc3e6")
	env.fog_density = 0.0006
	we.environment = env
	_add(hroot, we, "WorldEnvironment")
	var sun := DirectionalLight3D.new()
	sun.light_color = Color("#fff4e0")
	sun.light_energy = 0.55
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 260.0
	_add(hroot, sun, "Sun")
	sun.rotation_degrees = Vector3(-55, 20, 0)
	var lights: Node3D = _add(hroot, Node3D.new(), "Lights")
	for p in [Vector2(-35, -30), Vector2(35, -30), Vector2(-35, 30), Vector2(35, 30), Vector2(0, 0)]:
		var o := OmniLight3D.new()
		o.light_color = Color("#fff3d6")
		o.light_energy = 0.3
		o.omni_range = 70.0
		o.omni_attenuation = 1.2
		_add(lights, o, "Lamp", Vector3(p.x, H - 5, p.y))

func _floor() -> void:
	var g: Node3D = _add(hroot, Node3D.new(), "Ground")
	var fm := _mat("#ffffff", 0.85)
	fm.albedo_texture = _noise_tex(3, 0.05, "#7d8389", "#9aa0a6")
	fm.uv1_scale = Vector3(W / 16, DP / 16, 1)
	fm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_plane(g, "Floor", Vector2(W, DP), Vector3.ZERO, fm)
	var line := _mat("#f2c200", 0.6)
	_plane(g, "LineCenter", Vector2(0.4, DP * 0.9), Vector3(0, 0.02, 0), line)
	_plane(g, "LineLeft", Vector2(0.3, DP * 0.85), Vector3(-W * 0.42, 0.02, 0), line)
	_plane(g, "LineRight", Vector2(0.3, DP * 0.85), Vector3(W * 0.42, 0.02, 0), line)
	_plane(g, "LineBack", Vector2(W * 0.84, 0.3), Vector3(0, 0.02, -DP * 0.42), line)
	var am := _mat("#ffffff", 0.9)
	am.albedo_texture = _noise_tex(7, 0.08, "#62686e", "#7a8086")
	am.uv1_scale = Vector3(30, 12, 1)
	_plane(g, "Apron", Vector2(600, 240), Vector3(0, -0.02, DP / 2 + 120), am)
	_plane(g, "TaxiLine", Vector2(0.5, 230), Vector3(0, 0.01, DP / 2 + 115), line)
	_plane(g, "Grass", Vector2(2000, 2000), Vector3(0, -0.06, 0), _mat("#5d7f45", 1.0))

func _walls() -> void:
	var g: Node3D = _add(hroot, Node3D.new(), "Walls")
	var wm := _mat("#ffffff", 0.55, 0.3)
	# blacha falista: powtarzany gradient (pionowe żeberka)
	var ribs := GradientTexture2D.new()
	var gr := Gradient.new()
	gr.set_color(0, Color("#9ea6ae")); gr.set_color(1, Color("#9ea6ae"))
	gr.add_point(0.5, Color("#dfe4e8"))
	ribs.gradient = gr
	ribs.width = 64; ribs.height = 8
	ribs.repeat = GradientTexture2D.REPEAT
	wm.albedo_texture = ribs
	wm.uv1_scale = Vector3(W / 1.2, 1, 1)
	# ściany tylko od środka (z zewnątrz widać wnętrze jak w domku dla lalek)
	wm.cull_mode = BaseMaterial3D.CULL_BACK
	var back := _plane(g, "Back", Vector2(W, H), Vector3(0, H / 2, -DP / 2), wm)
	back.rotation_degrees = Vector3(90, 0, 0)
	var left := _plane(g, "Left", Vector2(DP, H), Vector3(-W / 2, H / 2, 0), wm)
	left.rotation_degrees = Vector3(90, 90, 0)
	var right := _plane(g, "Right", Vector2(DP, H), Vector3(W / 2, H / 2, 0), wm)
	right.rotation_degrees = Vector3(90, -90, 0)
	var lintel := _plane(g, "DoorLintel", Vector2(W, 6), Vector3(0, H - 3, DP / 2), wm)
	lintel.rotation_degrees = Vector3(90, 180, 0)
	var dm := _mat("#7d8a96", 0.5, 0.5)
	_box(g, "DoorL", Vector3(14, H - 6, 0.6), Vector3(-(W / 2 - 7), (H - 6) / 2, DP / 2 + 0.8), dm)
	_box(g, "DoorR", Vector3(14, H - 6, 0.6), Vector3(W / 2 - 7, (H - 6) / 2, DP / 2 + 0.8), dm)
	var banner := _box(g, "Banner", Vector3(48, 12, 0.2), Vector3(0, H - 12, -DP / 2 + 0.3), _mat("#1565c0", 0.7))
	banner.set_meta("banner", true)

func _roof() -> void:
	var g: Node3D = _add(hroot, Node3D.new(), "Roof")
	var rm := _mat("#5b6670", 0.8)
	rm.cull_mode = BaseMaterial3D.CULL_FRONT
	_plane(g, "RoofPlate", Vector2(W, DP), Vector3(0, H, 0), rm)
	var steel := _mat("#d0d6db", 0.4, 0.6)
	var lamp := _mat("#ffffff")
	lamp.emission_enabled = true
	lamp.emission = Color("#fff6d8")
	lamp.emission_energy_multiplier = 1.4
	var z := -DP / 2 + 8
	var i := 0
	while z < DP / 2:
		var truss: Node3D = _add(g, Node3D.new(), "Truss%d" % i, Vector3(0, 0, z))
		_box(truss, "Top", Vector3(W, 0.5, 0.5), Vector3(0, H - 0.4, 0), steel)
		_box(truss, "Bottom", Vector3(W, 0.4, 0.4), Vector3(0, H - 3.4, 0), steel)
		var x := -W / 2 + 6
		var j := 0
		while x < W / 2:
			var d := _box(truss, "Diag%d" % j, Vector3(0.25, 4.2, 0.25), Vector3(x, H - 1.9, 0), steel)
			d.rotation.z = 0.75 * (1 if j % 2 else -1)
			x += 8; j += 1
		x = -W / 2 + 15
		j = 0
		while x < W / 2:
			_cyl(truss, "Lamp%d" % j, 1.1, 1.3, 0.4, Vector3(x, H - 4, 0), lamp)
			x += 25; j += 1
		z += 14; i += 1

func _equipment() -> void:
	var g: Node3D = _add(hroot, Node3D.new(), "Equipment")
	var x := -W / 2 + 6
	var i := 0
	while x < -10:
		_box(g, "Locker%d" % i, Vector3(2.8, 2, 0.9), Vector3(x, 1, -DP / 2 + 0.8), _mat("#c62828" if i % 2 else "#1565c0"))
		x += 3.2; i += 1
	x = 14; i = 0
	while x < W / 2 - 4:
		_box(g, "Cabinet%d" % i, Vector3(4, 3.2, 1.6), Vector3(x, 1.6, -DP / 2 + 1.2), _mat("#455a64"))
		x += 5; i += 1
	for k in 6:
		_cyl(g, "Barrel%d" % k, 0.4, 0.4, 0.9, Vector3(-W / 2 + 3 + (k % 3) * 0.9, 0.45, DP / 2 - 12 - floori(k / 3.0) * 0.9), _mat("#1565c0" if k % 2 else "#f9a825", 0.6, 0.4), 14)
	for k in 4:
		var tm := TorusMesh.new()
		tm.inner_radius = 0.33; tm.outer_radius = 0.77
		var t := MeshInstance3D.new()
		t.mesh = tm
		t.material_override = _mat("#111111", 0.9)
		_add(g, t, "Tyre%d" % k, Vector3(W / 2 - 4, 0.22 + k * 0.44, -10))
	var ext := 0
	for p in [Vector2(-W / 2 + 0.6, -20), Vector2(W / 2 - 0.6, 20), Vector2(-W / 2 + 0.6, 25)]:
		_cyl(g, "Extinguisher%d" % ext, 0.15, 0.15, 0.7, Vector3(p.x, 0.35, p.y), _mat("#d50000"), 10)
		ext += 1
	# ciągnik samolotowy (ustawiany przed nosem samolotu)
	var tug: Node3D = _add(hroot, Node3D.new(), "Tug")
	_box(tug, "Body", Vector3(5, 1.3, 2.6), Vector3(0, 1.1, 0), _mat("#fbc02d", 0.6, 0.2))
	_box(tug, "Cab", Vector3(1.4, 1.2, 2.2), Vector3(-1.4, 2.3, 0), _mat("#263238", 0.2, 0.4))
	for p in [Vector2(-1.7, -1.3), Vector2(1.7, -1.3), Vector2(-1.7, 1.3), Vector2(1.7, 1.3)]:
		var w := _cyl(tug, "Wheel", 0.55, 0.55, 0.5, Vector3(p.x, 0.55, p.y), _mat("#111111", 0.9))
		w.rotation.x = PI / 2
	# podest roboczy (ustawiany przy silniku)
	var plat: Node3D = _add(hroot, Node3D.new(), "Platform")
	var pm := _mat("#f9a825", 0.5, 0.5)
	for p in [Vector2(-1.2, -1), Vector2(1.2, -1), Vector2(-1.2, 1), Vector2(1.2, 1)]:
		_box(plat, "Leg", Vector3(0.12, 3, 0.12), Vector3(p.x, 1.5, p.y), pm)
	_box(plat, "Deck", Vector3(2.6, 0.12, 2.2), Vector3(0, 3, 0), _mat("#607d8b", 0.5, 0.5))
	_box(plat, "Rail1", Vector3(2.6, 0.06, 0.06), Vector3(0, 4, 1.1), pm)
	_box(plat, "Rail2", Vector3(2.6, 0.06, 0.06), Vector3(0, 4, -1.1), pm)
	for k in 6:
		_box(plat, "Step%d" % k, Vector3(0.5, 0.06, 0.9), Vector3(1.6 + k * 0.25, 0.5 * k + 0.3, 0), pm)
	# wózek narzędziowy
	var cart: Node3D = _add(hroot, Node3D.new(), "Cart")
	_box(cart, "Box", Vector3(1.4, 0.9, 0.7), Vector3(0, 0.65, 0), _mat("#d32f2f", 0.6, 0.3))
	for p in [Vector2(-0.55, -0.28), Vector2(0.55, -0.28), Vector2(-0.55, 0.28), Vector2(0.55, 0.28)]:
		var w := _cyl(cart, "Wheel", 0.1, 0.1, 0.06, Vector3(p.x, 0.1, p.y), _mat("#222222"), 10)
		w.rotation.x = PI / 2
	# pachołki (rozstawiane wokół samolotu)
	var cones: Node3D = _add(hroot, Node3D.new(), "Cones")
	for k in 6:
		_cyl(cones, "Cone%d" % k, 0.0, 0.22, 0.7, Vector3(k * 2, 0.35, 0), _mat("#ff6d00"), 12)
