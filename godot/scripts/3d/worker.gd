class_name Worker3D
extends Node3D
## Mechanik w kamizelce (prosta postać z brył). Animacje: walk(), idle(), hammer().

@export var vest := Color("#ff9800")
@export var helmet := Color("#ffffff")

var arm_l: Node3D
var arm_r: Node3D
var leg_l: Node3D
var leg_r: Node3D
var _t := 0.0

func _ready() -> void:
	var skin := _m(Color("#e0b08a"))
	var pants := _m(Color("#2c3e50"))
	_box(self, Vector3(0.5, 0.65, 0.3), Vector3(0, 1.25, 0), _m(vest))
	_sphere(self, 0.16, Vector3(0, 1.75, 0), skin)
	var hm := _sphere(self, 0.18, Vector3(0, 1.82, 0), _m(helmet))
	hm.scale = Vector3(1, 0.6, 1)
	leg_l = _limb(Vector3(-0.13, 0.92, 0), Vector3(0.18, 0.9, 0.2), pants)
	leg_r = _limb(Vector3(0.13, 0.92, 0), Vector3(0.18, 0.9, 0.2), pants)
	arm_l = _limb(Vector3(-0.33, 1.55, 0), Vector3(0.13, 0.62, 0.13), _m(vest))
	arm_r = _limb(Vector3(0.33, 1.55, 0), Vector3(0.13, 0.62, 0.13), _m(vest))

func _m(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = 0.7
	return m

func _box(parent: Node3D, size: Vector3, pos: Vector3, m: Material) -> MeshInstance3D:
	var b := BoxMesh.new()
	b.size = size
	var mi := MeshInstance3D.new()
	mi.mesh = b
	mi.material_override = m
	mi.position = pos
	parent.add_child(mi)
	return mi

func _sphere(parent: Node3D, r: float, pos: Vector3, m: Material) -> MeshInstance3D:
	var s := SphereMesh.new()
	s.radius = r; s.height = r * 2; s.radial_segments = 12; s.rings = 6
	var mi := MeshInstance3D.new()
	mi.mesh = s
	mi.material_override = m
	mi.position = pos
	parent.add_child(mi)
	return mi

## Kończyna zawieszona w stawie (biodro/bark), wisi w dół
func _limb(joint: Vector3, size: Vector3, m: Material) -> Node3D:
	var j := Node3D.new()
	j.position = joint
	add_child(j)
	_box(j, size, Vector3(0, -size.y / 2, 0), m)
	return j

func walk(dt: float, speed := 1.0) -> void:
	_t += dt * 7.0 * speed
	var a := sin(_t) * 0.6
	leg_l.rotation.x = a; leg_r.rotation.x = -a
	arm_l.rotation.x = -a * 0.8; arm_r.rotation.x = a * 0.8
	arm_l.rotation.z = 0; arm_r.rotation.z = 0

func idle(dt: float) -> void:
	_t += dt
	leg_l.rotation.x = 0; leg_r.rotation.x = 0
	arm_l.rotation.x = sin(_t * 1.3) * 0.05
	arm_r.rotation.x = -sin(_t * 1.3) * 0.05

func hammer(dt: float) -> void:
	_t += dt
	leg_l.rotation.x = 0; leg_r.rotation.x = 0
	arm_r.rotation.x = -1.6 - absf(sin(_t * 5.0)) * 0.9
	arm_l.rotation.x = -0.9
