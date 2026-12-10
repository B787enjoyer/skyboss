extends Node
## Test hubu 3D: zrzuty do /tmp/shots. Argument po "--": IATA bazy (domyślnie WAW).

var out := "/tmp/shots/"

func shot(name: String) -> void:
	await get_tree().process_frame
	await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(out + name + ".png")
	print("shot ", name)

func _ready() -> void:
	DirAccess.make_dir_recursive_absolute(out)
	var args := OS.get_cmdline_user_args()
	var home: String = args[0] if args.size() > 0 else "WAW"
	var main: Node = load("res://scenes/main.tscn").instantiate()
	get_tree().root.add_child.call_deferred(main)
	await get_tree().process_frame
	await get_tree().process_frame
	get_tree().current_scene = main
	Game.new_game({"name": "Bałtyk Air", "code": "BA", "country": "PL", "home": home, "logo": {"type": "preset", "id": "logo1"}, "primary": "#1565c0", "mode": "pax"})
	main.start_game()
	main.close_all_modals()
	Events.set_papers(false)
	Game.s.cash = 5e8
	for mid in ["a20n", "b789", "atr72"]: Game.buy_aircraft(mid, false, true)
	var h := Hubs.ensure(home)
	h.terminal = 3; h.gates = 3; h.lounge = 1; h.mro = 1; h.cargo = 1; h.fuel = 1
	Game.s.speed = 0
	var t0 := Time.get_ticks_msec()
	GameDialogs.hub3d(home)
	print("build ms ", Time.get_ticks_msec() - t0)
	await get_tree().create_timer(0.5).timeout
	var hv: Node = main.modal_layer.get_child(main.modal_layer.get_child_count() - 1)
	hv.cam.auto_rotate = 0
	await shot("hub_%s" % home)
	hv.cam.target = hv.P(0, 0); hv.cam.distance = 1300; hv.cam.pitch = 1.45; hv.cam.yaw = atan2(hv.site.ax, -hv.site.ay)
	await shot("hub_%s_top" % home)
	hv.cam.target = hv.P(0, 0); hv.cam.distance = 700; hv.cam.pitch = 0.35; hv.cam.yaw = atan2(hv.site.ax, -hv.site.ay) + PI
	await shot("hub_%s_city" % home)
	hv.cam.yaw = atan2(hv.site.ax, -hv.site.ay)
	hv.sel = "gates"; hv.focus("gates"); hv.show_preview("gates"); hv.render_panel()
	await get_tree().create_timer(0.3).timeout
	await shot("hub_%s_preview" % home)
	Hubs.start_build(home, "terminal")
	Game.emit_change()
	await get_tree().create_timer(0.3).timeout
	hv.focus("terminal")
	await shot("hub_%s_build" % home)
	hv.cam.target = hv.P(0, 0); hv.cam.distance = 5200; hv.cam.pitch = 1.0
	await shot("hub_%s_all" % home)
	get_window().size = Vector2i(420, 860)
	await get_tree().create_timer(0.3).timeout
	await shot("hub_%s_phone" % home)
	print("HUB TEST DONE")
	get_tree().quit()
