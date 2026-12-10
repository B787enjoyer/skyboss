class_name NavButton
extends Button
## Przycisk dolnego paska zakładek: ikona nad podpisem, podświetlona "pigułka" pod ikoną,
## gdy zakładka jest otwarta, i czerwona kropka, gdy jest coś nowego (np. wiadomości).

## Kolor wyróżnienia otwartej zakładki
@export var accent := Color("#2d8cff")
@export var text_color := Color("#8fa3bf")

var icon_label := Label.new()
var name_label := Label.new()
var pill := PanelContainer.new()
var badge := Label.new()

func _init(icon_text := "", name_text := "") -> void:
	flat = true
	toggle_mode = true
	focus_mode = Control.FOCUS_NONE
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	custom_minimum_size = Vector2(44, 60)
	var empty := StyleBoxEmpty.new()
	for st in ["normal", "hover", "pressed", "hover_pressed", "focus", "disabled"]:
		add_theme_stylebox_override(st, empty)
	var v := VBoxContainer.new()
	v.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	v.add_theme_constant_override("separation", 1)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(v)
	var sb := StyleBoxFlat.new()
	sb.set_corner_radius_all(14)
	sb.content_margin_left = 12
	sb.content_margin_right = 12
	sb.content_margin_top = 1
	sb.content_margin_bottom = 1
	pill.add_theme_stylebox_override("panel", sb)
	pill.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	pill.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(pill)
	icon_label.text = icon_text
	icon_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	icon_label.add_theme_font_size_override("font_size", 24)
	icon_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pill.add_child(icon_label)
	name_label.text = name_text
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	name_label.add_theme_font_size_override("font_size", 12)
	name_label.clip_text = true
	name_label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	name_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(name_label)
	badge.text = "●"
	badge.add_theme_color_override("font_color", Color("#ef5350"))
	badge.add_theme_font_size_override("font_size", 11)
	badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	badge.visible = false
	add_child(badge)
	toggled.connect(func(_b): _restyle())
	_restyle()

func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED:
		badge.position = Vector2(size.x * 0.5 + 12, 4)

func set_icon_text(t: String) -> void:
	icon_label.text = t

func set_badge(on: bool) -> void:
	badge.visible = on

func _restyle() -> void:
	var sb: StyleBoxFlat = pill.get_theme_stylebox("panel")
	sb.bg_color = Color(accent, 0.28) if button_pressed else Color(0, 0, 0, 0)
	name_label.add_theme_color_override("font_color", accent.lightened(0.35) if button_pressed else text_color)
	icon_label.modulate = Color.WHITE if button_pressed else Color(1, 1, 1, 0.75)
