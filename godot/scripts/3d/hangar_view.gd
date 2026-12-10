extends Control
## Hangar 3D: podgląd floty w barwach linii, z pracującymi mechanikami.
## Budynek to osobna scena (scenes/3d/hangar_building.tscn) – możesz ją zmieniać w edytorze.
## Samolot: własny model z AircraftType.model_3d albo model budowany z kodu (PlaneBuilder).

const VESTS := ["#ff9800", "#c6ff00", "#ff9800", "#ffeb3b", "#ff5722", "#c6ff00"]

## Ile mechaników chodzi po hangarze
@export_range(0, 6) var worker_count := 6

var pauses_game := false
var idx := 0
var plane: Node3D
var workers: Array[Worker3D] = []
var dims := {"L": 30.0, "S": 30.0, "D": 3.0, "H": 8.0}
var prop_speed := 0.6
var _t := 0.0

@onready var cam: OrbitCamera = %Camera
@onready var world: Node3D = %World
@onready var building: Node3D = %Building
@onready var spot: Node3D = %PlaneSpot

func _ready() -> void:
	%View.gui_input.connect(func(e: InputEvent): if cam.handle_input(e): accept_event())
	%Close.pressed.connect(close)
	%Prev.pressed.connect(func(): step(-1))
	%Next.pressed.connect(func(): step(1))
	%Paint.pressed.connect(func(): GameDialogs.repaint(get_tree().current_scene.current))
	%Details.pressed.connect(func():
		var ac: Dictionary = Game.s.fleet[idx]
		GameDialogs.aircraft(get_tree().current_scene.current, ac))
	%Engines.toggled.connect(func(on: bool): prop_speed = 40.0 if on else 0.6)
	Game.changed.connect(_on_changed)
	_setup_banner()
	for i in worker_count:
		var w := Worker3D.new()
		w.vest = Color(VESTS[i % VESTS.size()])
		w.helmet = Color("#ffffff") if i % 3 else Color("#ffeb3b")
		%Workers.add_child(w)
		workers.append(w)
	show_plane()
	Sfx.play("hangar", 0.55)

## Otwiera hangar na wybranym samolocie (id z floty) albo na ostatnio oglądanym
func open_at(ac_id: String) -> void:
	var fl: Array = Game.s.fleet
	for i in fl.size():
		if fl[i].id == ac_id: idx = i
	if is_node_ready(): show_plane()

func close() -> void:
	queue_free()

func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("ui_cancel"):
		close()
		get_viewport().set_input_as_handled()

var _liv_key := ""
func _on_changed() -> void:
	if not Game.has_game() or Game.s.fleet.is_empty():
		close(); return
	idx = clampi(idx, 0, Game.s.fleet.size() - 1)
	var key: String = JSON.stringify(Game.s.airline.livery) + Game.s.airline.name + str(Game.s.fleet.size())
	if key != _liv_key:
		_setup_banner()
		show_plane()
	else:
		_update_card()

func _setup_banner() -> void:
	var s := Game.s
	var liv: Dictionary = s.airline.livery
	var cols: Array = liv.get("colors", ["#1565c0", "#90caf9", "#ffffff"])
	var banner: MeshInstance3D = building.get_node_or_null("Walls/Banner")
	if banner == null: return
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(str(cols[0]))
	m.roughness = 0.7
	banner.material_override = m
	for c in banner.get_children(): c.queue_free()
	var lb := Label3D.new()
	lb.text = str(s.airline.name).to_upper()
	lb.font_size = 160
	lb.outline_size = 0
	lb.pixel_size = 0.03
	lb.modulate = Color.WHITE if PlaneBuilder.is_dark(Color(str(cols[0]))) else Color("#111111")
	lb.position = Vector3(5, 0, 0.12)
	lb.width = 1200
	lb.autowrap_mode = TextServer.AUTOWRAP_OFF
	lb.shaded = false
	banner.add_child(lb)
	var stripe := MeshInstance3D.new()
	var sb := BoxMesh.new(); sb.size = Vector3(48, 1.2, 0.05)
	stripe.mesh = sb
	stripe.material_override = PlaneBuilder.mat(Color(str(cols[1])), 0.7, 0.0)
	stripe.position = Vector3(0, -4.2, 0.12)
	banner.add_child(stripe)
	var lg: Dictionary = s.airline.get("logo", {})
	var tex: Texture2D = Data.logo_texture(lg.id) if lg.get("type") == "preset" else null
	if tex:
		var spr := Sprite3D.new()
		spr.texture = tex
		spr.pixel_size = 8.0 / maxf(1.0, tex.get_height())
		spr.position = Vector3(-18, 0.5, 0.13)
		banner.add_child(spr)
		lb.position.x = 4

func show_plane() -> void:
	var s := Game.s
	if s.fleet.is_empty(): return
	idx = clampi(idx, 0, s.fleet.size() - 1)
	_liv_key = JSON.stringify(s.airline.livery) + s.airline.name + str(s.fleet.size())
	if plane: plane.queue_free()
	var ac: Dictionary = s.fleet[idx]
	var m := Game.model(ac)
	var lg: Dictionary = s.airline.get("logo", {})
	var logo: Texture2D = Data.logo_texture(lg.id) if lg.get("type") == "preset" else null
	plane = PlaneBuilder.build(m, s.airline.livery, logo, s.airline.name)
	plane.rotation.y = -PI / 2  # nos w stronę bramy (+Z)
	spot.add_child(plane)
	var L: float = plane.get_meta("L"); var S: float = plane.get_meta("span")
	dims = {"L": L, "S": S, "D": plane.get_meta("D"), "H": plane.get_meta("H")}
	cam.target = Vector3(0, dims.H * 0.32, 0)
	cam.distance = maxf(L, S) * 1.05 + 8
	# rozstaw wyposażenia względem samolotu
	var tug: Node3D = building.get_node_or_null("Tug")
	if tug:
		tug.position = Vector3(0, 0, L / 2 + 5)
		tug.rotation.y = PI / 2
	var plat: Node3D = building.get_node_or_null("Platform")
	if plat:
		plat.position = Vector3(-S * 0.17 - 3, 0, L * 0.08)
		plat.visible = dims.D > 2.4
	var cones: Node3D = building.get_node_or_null("Cones")
	if cones:
		var cp := [Vector2(S / 2 + 1, -L * 0.05), Vector2(-S / 2 - 1, -L * 0.05), Vector2(S * 0.25, L / 2 + 1),
			Vector2(-S * 0.25, L / 2 + 1), Vector2(0, -L / 2 - 2), Vector2(S * 0.15, -L / 2 - 1.5)]
		for i in mini(cones.get_child_count(), cp.size()):
			(cones.get_child(i) as Node3D).position = Vector3(cp[i].x, 0.35, cp[i].y)
	_update_card()

func step(d: int) -> void:
	var n: int = Game.s.fleet.size()
	idx = (idx + d + n) % n
	Sfx.play("click", 0.4)
	show_plane()

func _update_card() -> void:
	var s := Game.s
	var ac: Dictionary = s.fleet[idx]
	var m := Game.model(ac)
	%Reg.text = str(ac.reg)
	%Model.text = "%s · %d/%d" % [m.name, idx + 1, s.fleet.size()]
	var info := GameDialogs.status_text(ac)
	info += " · stan %d%% · %s h nalotu" % [roundi(ac.condition), U.num(ac.hours, 0)]
	%Info.text = info
	%Prev.disabled = s.fleet.size() < 2
	%Next.disabled = s.fleet.size() < 2
	%Title.text = "Hangar – %s" % s.airline.name

func _process(dt: float) -> void:
	_t += dt
	var roof: Node3D = building.get_node_or_null("Roof")
	if roof: roof.visible = cam.position.y < 30.0
	if plane: PlaneBuilder.animate(plane, dt, prop_speed)
	if workers.is_empty(): return
	var d := dims
	var t := _t
	# 0: obchód dookoła samolotu
	if workers.size() > 0:
		var a := t * 0.12
		var p := workers[0]
		p.position = Vector3(cos(a) * (d.S / 2 + 4), 0, sin(a) * (d.L / 2 + 5))
		p.rotation.y = -a
		p.walk(dt)
	# 1: na podeście przy silniku – młotek
	var plat: Node3D = building.get_node_or_null("Platform")
	if workers.size() > 1 and plat:
		var p := workers[1]
		p.visible = plat.visible
		p.position = plat.position + Vector3(0, 3.06, 0)
		p.rotation.y = PI / 2
		p.hammer(dt)
	# 2: chodzi wzdłuż szafek
	if workers.size() > 2:
		var p := workers[2]
		var k := (sin(t * 0.18) + 1) / 2
		p.position = Vector3(-70 + 8 + k * 40, 0, -65 + 3)
		p.rotation.y = PI / 2 if cos(t * 0.18) > 0 else -PI / 2
		p.walk(dt)
	# 3: pod kadłubem – inspekcja
	if workers.size() > 3:
		var p := workers[3]
		p.position = Vector3(2, 0, -d.L * 0.1)
		p.rotation.y = 0.5
		p.idle(dt)
		p.arm_r.rotation.x = -2.6 + sin(t * 2) * 0.1
	# 4: pcha wózek
	var cart: Node3D = building.get_node_or_null("Cart")
	if workers.size() > 4 and cart:
		var p := workers[4]
		var a := t * 0.08 + 3
		var rx := maxf(14.0, d.S * 0.42); var rz: float = d.L * 0.45 + 6
		cart.position = Vector3(cos(a) * rx, 0, sin(a) * rz)
		var nxt := Vector3(cos(a + 0.05) * rx, 0, sin(a + 0.05) * rz)
		var dir := (nxt - cart.position).normalized()
		cart.rotation.y = atan2(-dir.z, dir.x)
		p.position = cart.position - dir * 1.3
		p.rotation.y = atan2(dir.x, dir.z)
		p.walk(dt, 0.8)
		p.arm_l.rotation.x = -1.1; p.arm_r.rotation.x = -1.1
	# 5: przy ciągniku
	var tug: Node3D = building.get_node_or_null("Tug")
	if workers.size() > 5 and tug:
		var p := workers[5]
		p.position = tug.position + Vector3(2.2, 0, 1)
		p.rotation.y = PI
		p.idle(dt)
