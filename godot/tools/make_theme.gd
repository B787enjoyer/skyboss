extends SceneTree
## Generuje theme/skyboss_theme.tres. Uruchom: godot --headless --path . -s tools/make_theme.gd
## (Motyw możesz też edytować ręcznie w edytorze – kliknij dwa razy plik .tres.)

func box(bg: Color, radius := 8, border := Color(0, 0, 0, 0), bw := 0, pad := 8) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.set_corner_radius_all(radius)
	s.border_color = border
	s.set_border_width_all(bw)
	s.content_margin_left = pad + 2
	s.content_margin_right = pad + 2
	s.content_margin_top = pad - 2
	s.content_margin_bottom = pad - 2
	return s

func _init() -> void:
	var t := Theme.new()
	var text := Color("#e6eef8")
	var accent := Color("#2d8cff")
	t.default_font_size = 15
	t.set_color("font_color", "Label", text)
	t.set_stylebox("panel", "Panel", box(Color("#16263d"), 10))
	t.set_stylebox("panel", "PanelContainer", box(Color("#16263d"), 10, Color("#24405f"), 1, 10))
	# przyciski
	t.set_stylebox("normal", "Button", box(Color("#22395a"), 8, Color("#2f5079"), 1))
	t.set_stylebox("hover", "Button", box(Color("#2b4a73"), 8, Color("#3d6ca3"), 1))
	t.set_stylebox("pressed", "Button", box(accent.darkened(0.2), 8, accent, 1))
	t.set_stylebox("disabled", "Button", box(Color("#1a2a40"), 8, Color("#22344d"), 1))
	t.set_stylebox("focus", "Button", box(Color(0, 0, 0, 0), 8, Color("#7fb6ff"), 1))
	t.set_color("font_color", "Button", text)
	t.set_color("font_disabled_color", "Button", Color("#6f8099"))
	# pola tekstowe
	t.set_stylebox("normal", "LineEdit", box(Color("#0f1b2d"), 6, Color("#2f5079"), 1))
	t.set_stylebox("focus", "LineEdit", box(Color("#0f1b2d"), 6, accent, 1))
	t.set_stylebox("normal", "TextEdit", box(Color("#0f1b2d"), 6, Color("#2f5079"), 1))
	t.set_stylebox("normal", "OptionButton", box(Color("#22395a"), 8, Color("#2f5079"), 1))
	t.set_stylebox("hover", "OptionButton", box(Color("#2b4a73"), 8, Color("#3d6ca3"), 1))
	t.set_stylebox("pressed", "OptionButton", box(Color("#2b4a73"), 8, accent, 1))
	t.set_stylebox("panel", "PopupMenu", box(Color("#16263d"), 6, Color("#2f5079"), 1, 4))
	t.set_stylebox("panel", "PopupPanel", box(Color("#16263d"), 10, Color("#2f5079"), 1, 12))
	t.set_stylebox("panel", "AcceptDialog", box(Color("#16263d"), 10, Color("#2f5079"), 1, 12))
	t.set_stylebox("background", "ProgressBar", box(Color("#0f1b2d"), 4, Color(), 0, 0))
	t.set_stylebox("fill", "ProgressBar", box(Color("#4caf50"), 4, Color(), 0, 0))
	t.set_stylebox("panel", "TabContainer", box(Color("#16263d"), 8))
	t.set_stylebox("panel", "ItemList", box(Color("#0f1b2d"), 6, Color("#2f5079"), 1))
	# warianty etykiet (Inspector -> Theme Type Variation)
	for v in [["Muted", Color("#8aa4c2"), 13], ["Good", Color("#66bb6a"), 15], ["Bad", Color("#ef5350"), 15], ["Gold", Color("#ffd54f"), 15], ["Title", text, 22], ["Big", text, 18]]:
		t.add_type(v[0])
		t.set_type_variation(v[0], "Label")
		t.set_color("font_color", v[0], v[1])
		t.set_font_size("font_size", v[0], v[2])
	# karta (PanelContainer z wariantem "Card")
	t.add_type("Card")
	t.set_type_variation("Card", "PanelContainer")
	t.set_stylebox("panel", "Card", box(Color("#1b2f4b"), 10, Color("#2a4a70"), 1, 10))
	t.add_type("TopBar")
	t.set_type_variation("TopBar", "PanelContainer")
	t.set_stylebox("panel", "TopBar", box(Color("#0d1a2b"), 0, Color("#24405f"), 0, 8))
	t.add_type("Primary")
	t.set_type_variation("Primary", "Button")
	t.set_stylebox("normal", "Primary", box(accent, 8, accent.lightened(0.2), 1))
	t.set_stylebox("hover", "Primary", box(accent.lightened(0.15), 8, accent.lightened(0.3), 1))
	t.add_type("Danger")
	t.set_type_variation("Danger", "Button")
	t.set_stylebox("normal", "Danger", box(Color("#7a2630"), 8, Color("#a23a46"), 1))
	t.set_stylebox("hover", "Danger", box(Color("#933140"), 8, Color("#c04a58"), 1))
	var err := ResourceSaver.save(t, "res://theme/skyboss_theme.tres")
	print("theme saved: ", err)
	quit()
