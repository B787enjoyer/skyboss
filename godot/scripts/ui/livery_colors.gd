class_name LiveryColors
extends RefCounted
## Kolory malowania: odcienie koloru przewodniego i pełna paleta (do odblokowania).

const PALETTE := ["#0d47a1", "#1565c0", "#4fc3f7", "#00838f", "#2e7d32", "#9ccc65", "#f9a825", "#ffd54f", "#ef6c00", "#c62828", "#ad1457", "#6a1b9a", "#3e2723", "#212121", "#78909c", "#ffffff"]
const SETS := [["#1565c0", "#90caf9", "#ffffff"], ["#c62828", "#ffd54f", "#1a237e"], ["#0b2545", "#8da9c4", "#ef6c00"], ["#2e7d32", "#ffd54f", "#ffffff"], ["#6a1b9a", "#ce93d8", "#ffd54f"]]

## Odcienie koloru od prawie czarnego do białego
static func shades(hex: String, n := 14) -> Array:
	var c := Color(hex)
	var out: Array = []
	for i in n:
		var l := (4.0 + i * (96.0 / (n - 1))) / 100.0
		var s := minf(0.9, c.s) * (0.5 if l > 0.9 else 1.0)
		out.append(Color.from_ok_hsl(c.ok_hsl_h, s, l).to_html(false))
	out[0] = "0b0d10"
	out[n - 1] = "ffffff"
	return out.map(func(x): return "#" + x)

static func sets(hex: String) -> Array:
	var sh := shades(hex)
	return [[hex, sh[10], "#ffffff"], ["#ffffff", hex, sh[3]], [sh[3], hex, sh[11]], [hex, "#ffffff", sh[2]], [sh[2], sh[9], "#ffffff"], [sh[11], hex, sh[4]]]

static func swatch(col: String, size := 30.0, selected := false) -> Button:
	var b := Button.new()
	b.custom_minimum_size = Vector2(size, size)
	var st := StyleBoxFlat.new()
	st.bg_color = Color(col)
	st.set_corner_radius_all(int(size / 2))
	st.border_color = Color.WHITE if selected else Color(1, 1, 1, 0.25)
	st.set_border_width_all(3 if selected else 1)
	for k in ["normal", "hover", "pressed", "focus"]: b.add_theme_stylebox_override(k, st)
	return b
