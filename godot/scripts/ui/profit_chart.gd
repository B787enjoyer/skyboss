class_name ProfitChart
extends Control
## Prosty wykres słupkowy wyniku dziennego.

@export var good_color := Color("#66bb6a")
@export var bad_color := Color("#ef5350")
var data: Array = []

func _draw() -> void:
	if data.is_empty(): return
	var mx := 1.0
	for d in data: mx = maxf(mx, absf(d.op))
	var w := size.x / data.size()
	var mid := size.y / 2
	draw_line(Vector2(0, mid), Vector2(size.x, mid), Color(1, 1, 1, 0.2))
	for i in data.size():
		var v: float = data[i].op
		var h := v / mx * (mid - 4)
		var r := Rect2(i * w + 1, mid - maxf(h, 0), maxf(1, w - 2), absf(h))
		draw_rect(r, good_color if v >= 0 else bad_color)
