extends Node
## Test UI: przeklikuje grę i robi zrzuty ekranu do user://shots (uruchamiać z ekranem).

var main: Node
var out := "/tmp/shots/"

func shot(name: String) -> void:
	await get_tree().process_frame
	await get_tree().process_frame
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(out + name + ".png")
	print("shot ", name)

func _ready() -> void:
	DirAccess.make_dir_recursive_absolute(out)
	for f in ["auto", 1]: Save.remove(f)
	main = load("res://scenes/main.tscn").instantiate()
	get_tree().root.add_child.call_deferred(main)
	await get_tree().process_frame
	await get_tree().process_frame
	get_tree().current_scene = main
	await shot("01_menu")
	main.show_setup()
	await get_tree().process_frame
	var st: Node = main.current
	st.name_edit.text = "Bałtyk Air"
	st.name_edit.text_changed.emit("Bałtyk Air")
	await shot("02_setup")
	st._on_start_pressed()
	await get_tree().process_frame
	var gs: Node = main.current
	await shot("02b_tutorial_ask")
	main.close_all_modals()
	gs.tutorial.start()
	gs.tutorial._next()
	await get_tree().create_timer(0.3).timeout
	await shot("02c_tutorial_step")
	gs.tutorial.stop()
	Game.create_route("WAW", "GDN")
	Game.create_route("WAW", "CDG")
	Game.assign_route(Game.s.fleet[0], Game.s.routes[0])
	Game.s.speed = 2
	Game.advance(1440 * 3 + 300)
	await shot("03_map")
	for t in ["fleet", "routes", "crew", "market", "airports", "ranking", "finance", "news"]:
		gs.open_tab(t)
		await get_tree().process_frame
		await shot("04_" + t)
	gs.open_tab("map")
	gs.show_aircraft(Game.s.fleet[0])
	await shot("05_aircraft")
	main.close_all_modals()
	gs.show_airport("CDG")
	await shot("06_airport")
	main.close_all_modals()
	gs._on_menu_pressed()
	await shot("07_menu_airline")
	main.close_all_modals()
	GameDialogs.repaint(gs)
	await shot("07b_livery")
	main.close_all_modals()
	main.toggle_console()
	main.console._run("/admin123")
	await shot("08_admin")
	main.close_all_modals()
	main.toggle_console()
	Events.force("volcano")
	Events.force("summit")
	await get_tree().create_timer(0.8).timeout
	await shot("12_paper")
	main.newspaper._on_next_pressed()
	await get_tree().create_timer(0.8).timeout
	main.newspaper._on_next_pressed()
	assert(Game.s.speed > 0)
	get_window().size = Vector2i(420, 860)
	await get_tree().process_frame
	gs.open_tab("fleet")
	await shot("09_phone_fleet")
	gs.open_tab("map")
	await shot("10_phone_map")
	main.exit_to_menu()
	await shot("11_menu_after")
	print("UI TEST DONE")
	get_tree().quit()
