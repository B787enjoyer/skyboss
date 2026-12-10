extends Control
## Okienko na środku ekranu (przyciemnione tło). Zawartość podaje kod przez setup().

var pauses_game := false

@onready var title_label: Label = %Title
@onready var body: VBoxContainer = %Body
@onready var box: PanelContainer = %Box

func setup(title: String, content: Control, width := 520.0) -> void:
	title_label.text = title
	body.add_child(content)
	var vw := get_viewport_rect().size.x
	box.custom_minimum_size.x = minf(width, vw - 24)

func close() -> void:
	queue_free()

func _on_close_pressed() -> void:
	Sfx.play("click", 0.4)
	close()

func _on_dim_gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT: close()

func _ready() -> void:
	_fit.call_deferred()

func _fit() -> void:
	await get_tree().process_frame
	var vh := get_viewport_rect().size.y
	%Scroll.custom_minimum_size.y = minf(body.get_combined_minimum_size().y + 4, vh * 0.78)
