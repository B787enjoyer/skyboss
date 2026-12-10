extends Node
## Test hangaru 3D: zrzuty kilku samolotów do /tmp/shots (uruchamiać z ekranem).
## Argument po "--": lista id samolotów, np. -- b789,a388

var out := "/tmp/shots/"

func shot(name: String) -> void:
	await get_tree().process_frame
	await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(out + name + ".png")
	print("shot ", name)

func _ready() -> void:
	DirAccess.make_dir_recursive_absolute(out)
	var ids := ["b789", "atr72", "a388", "crj9", "c208"]
	var args := OS.get_cmdline_user_args()
	if args.size() > 0: ids = Array(args[0].split(","))
	var main: Node = load("res://scenes/main.tscn").instantiate()
	get_tree().root.add_child.call_deferred(main)
	await get_tree().process_frame
	await get_tree().process_frame
	get_tree().current_scene = main
	Game.new_game({"name": "Bałtyk Air", "code": "BA", "country": "PL", "home": "WAW", "logo": {"type": "preset", "id": "logo1"}, "primary": "#1565c0", "mode": "pax"})
	Game.s.airline.livery = {"pattern": "swoosh", "colors": ["#1565c0", "#ffb300", "#ffffff"]}
	main.start_game()
	main.close_all_modals()
	Events.set_papers(false)
	for mid in ids: Game.buy_aircraft(mid, false, true)
	Game.s.speed = 0
	await get_tree().process_frame
	var first: int = Game.s.fleet.size() - ids.size()
	for i in range(first, Game.s.fleet.size()):
		GameDialogs.hangar(Game.s.fleet[i].id)
		await get_tree().create_timer(0.3).timeout
		var hv: Node = main.modal_layer.get_child(main.modal_layer.get_child_count() - 1)
		hv.cam.auto_rotate = 0
		await shot("h_%s" % Game.s.fleet[i].model)
		if i == first:
			hv.cam.yaw = 2.6; hv.cam.pitch = 0.15; hv.cam.distance *= 0.6
			await shot("h_%s_side" % Game.s.fleet[i].model)
			hv.cam.pitch = 1.3; hv.cam.distance = 170
			await shot("h_top")
		main.close_all_modals()
	print("HANGAR TEST DONE")
	get_tree().quit()
