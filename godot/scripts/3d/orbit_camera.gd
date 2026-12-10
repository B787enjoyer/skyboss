class_name OrbitCamera
extends Camera3D
## Kamera krążąca wokół punktu. Mysz: lewy przycisk = obrót, prawy/środkowy = przesuw, kółko = zoom.
## Dotyk: jeden palec = obrót, dwa palce = zoom (szczypanie) i przesuw.

@export var target := Vector3.ZERO
@export var distance := 60.0
@export var min_distance := 4.0
@export var max_distance := 250.0
@export var yaw := 0.7
@export var pitch := 0.35
@export var max_pitch := 1.5
## Promień, poza który nie da się przesunąć punktu obserwacji
@export var bounds := 80.0
## Powolny samoczynny obrót (rad/s); zatrzymuje się po ruszeniu kamerą
@export var auto_rotate := 0.06

var _touches := {}
var _pinch_d := 0.0
var _pinch_c := Vector2.ZERO

func _process(dt: float) -> void:
	yaw += auto_rotate * dt
	_apply()

func _apply() -> void:
	pitch = clampf(pitch, 0.03, max_pitch)
	distance = clampf(distance, min_distance, max_distance)
	var flat := Vector2(target.x, target.z)
	if flat.length() > bounds: flat = flat.normalized() * bounds
	target.x = flat.x; target.z = flat.y
	var off := Vector3(cos(pitch) * sin(yaw), sin(pitch), cos(pitch) * cos(yaw)) * distance
	position = target + off
	if position.y < 0.6: position.y = 0.6
	look_at(target, Vector3.UP)

func rotate_by(d: Vector2) -> void:
	auto_rotate = 0.0
	yaw -= d.x * 0.006
	pitch += d.y * 0.005

func pan_by(d: Vector2) -> void:
	auto_rotate = 0.0
	var right := global_basis.x
	var fwd := Vector3(-sin(yaw), 0, -cos(yaw))
	var k := distance * 0.0016
	target += (-right * d.x + fwd * d.y) * k

func zoom_by(f: float) -> void:
	distance *= f

## Wywołuj z gui_input kontenera widoku 3D
func handle_input(e: InputEvent) -> bool:
	if e is InputEventMouseMotion:
		var mm := e as InputEventMouseMotion
		if mm.button_mask & MOUSE_BUTTON_MASK_LEFT and _touches.size() < 2: rotate_by(mm.relative); return true
		if mm.button_mask & (MOUSE_BUTTON_MASK_RIGHT | MOUSE_BUTTON_MASK_MIDDLE): pan_by(mm.relative); return true
	elif e is InputEventMouseButton and e.pressed:
		var mb := e as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_WHEEL_UP: zoom_by(0.9); return true
		if mb.button_index == MOUSE_BUTTON_WHEEL_DOWN: zoom_by(1.1); return true
	elif e is InputEventScreenTouch:
		var st := e as InputEventScreenTouch
		if st.pressed: _touches[st.index] = st.position
		else: _touches.erase(st.index)
		_pinch_d = 0.0
		return true
	elif e is InputEventScreenDrag:
		var sd := e as InputEventScreenDrag
		_touches[sd.index] = sd.position
		if _touches.size() >= 2:
			var pts: Array = _touches.values()
			var a: Vector2 = pts[0]; var b: Vector2 = pts[1]
			var dd := a.distance_to(b); var c := (a + b) / 2
			if _pinch_d > 0:
				zoom_by(_pinch_d / maxf(dd, 1.0))
				pan_by(c - _pinch_c)
			_pinch_d = dd; _pinch_c = c
		return true  # jeden palec obsługuje emulacja myszy
	elif e is InputEventMagnifyGesture:
		zoom_by(1.0 / (e as InputEventMagnifyGesture).factor); return true
	elif e is InputEventPanGesture:
		pan_by((e as InputEventPanGesture).delta * 10); return true
	return false
