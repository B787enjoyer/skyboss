class_name Ui
extends RefCounted
## Pomocnicze funkcje do budowania list i okienek z kodu.

static func label(text: String, variation := "", wrap := false) -> Label:
	var l := Label.new()
	l.text = text
	if variation != "": l.theme_type_variation = variation
	if wrap:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l

static func button(text: String, cb: Callable, variation := "", disabled := false) -> Button:
	var b := Button.new()
	b.text = text
	if variation != "": b.theme_type_variation = variation
	b.disabled = disabled
	b.pressed.connect(func():
		Sfx.play("click", 0.4)
		cb.call())
	return b

## Rząd elementów. Jeśli nie ma w nim zawijanego tekstu, na wąskim ekranie (telefon)
## przyciski same przechodzą do następnej linii zamiast wychodzić poza ekran.
static func hbox(children: Array = [], sep := 8) -> Container:
	var wraps := children.any(func(c): return c is Label and (c as Label).autowrap_mode != TextServer.AUTOWRAP_OFF)
	if wraps:
		var h := HBoxContainer.new()
		h.add_theme_constant_override("separation", sep)
		for c in children: if c: h.add_child(c)
		return h
	return flow(children, sep)

## Rząd, który zawija się do kolejnej linii, gdy brakuje miejsca
static func flow(children: Array = [], sep := 8) -> HFlowContainer:
	var f := HFlowContainer.new()
	f.add_theme_constant_override("h_separation", sep)
	f.add_theme_constant_override("v_separation", 6)
	for c in children: if c: f.add_child(c)
	return f

static func vbox(children: Array = [], sep := 6) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", sep)
	for c in children: if c: v.add_child(c)
	return v

static func card(content: Control) -> PanelContainer:
	var p := PanelContainer.new()
	p.theme_type_variation = "Card"
	p.add_child(content)
	return p

static func spacer() -> Control:
	var c := Control.new()
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return c

static func bar(value: float, max_v := 100.0, col := Color("#4caf50")) -> ProgressBar:
	var b := ProgressBar.new()
	b.max_value = max_v
	b.value = value
	b.show_percentage = false
	b.custom_minimum_size = Vector2(80, 8)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var fill := StyleBoxFlat.new()
	fill.bg_color = col
	fill.set_corner_radius_all(4)
	b.add_theme_stylebox_override("fill", fill)
	return b

static func option(items: Array, selected := 0, cb: Callable = Callable()) -> OptionButton:
	## items: [[tekst, wartość], ...]
	var o := OptionButton.new()
	for i in items.size():
		o.add_item(str(items[i][0]), i)
		o.set_item_metadata(i, items[i][1])
	if items.size() > 0: o.select(clampi(selected, 0, items.size() - 1))
	if cb.is_valid(): o.item_selected.connect(func(i): cb.call(o.get_item_metadata(i)))
	o.fit_to_longest_item = false
	o.clip_text = true   # długa nazwa nie może rozepchnąć ekranu na telefonie
	o.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return o

static func clear(node: Node) -> void:
	for c in node.get_children():
		node.remove_child(c)
		c.queue_free()

static func cond_color(v: float) -> Color:
	return Color("#66bb6a") if v >= 60 else (Color("#ffca28") if v >= 35 else Color("#ef5350"))

static func airport_name(iata: String) -> String:
	var a: Dictionary = Data.AP.get(iata, {})
	return iata if a.is_empty() else "%s %s (%s)" % [U.flag(a.cc), a.city, iata]
