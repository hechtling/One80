extends SceneTree
## Screenshot Verkaufsstand mit Schlange. Aufruf: godot --path game -s res://scripts/shot_stand.gd -- <ausgabeordner>

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var out: String = OS.get_cmdline_user_args()[0]
	var scene: Node = load("res://scenes/stand.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	scene.open_trip()
	for o in scene.shop.offers():
		scene.menu.add(Shop.key(o[0], o[1]), {"papers": 30, "tips": 12, "lighter": 12, "grinder": 6}[o[0]])
	if "--menu" in OS.get_cmdline_user_args():  # Screenshot vom Grosshandel-Menue
		for _i in 10:
			await process_frame
		root.get_texture().get_image().save_png(out.path_join("grosshandel.png"))
		print("SHOT grosshandel")
	scene.menu._go()
	scene.spawn_in = INF
	for i in 3:
		var c: Customer = scene.spawn_customer()
		c.position = scene._spot(i)
	for _i in 40:
		await process_frame
	for shot in scene.cfg["shots"]:
		var cam: Camera3D = scene.get_node("Player/Head/Camera3D")
		if shot["name"] != "verkaeufer":
			cam = Camera3D.new()
			root.add_child(cam)
			var p: Array = shot["pos"]
			var t: Array = shot["look_at"]
			cam.position = Vector3(p[0], p[1], p[2])
			cam.look_at(Vector3(t[0], t[1], t[2]))
			cam.make_current()
		for _i in 20:
			await process_frame
		root.get_texture().get_image().save_png(out.path_join(String(shot["name"]) + ".png"))
		print("SHOT ", shot["name"])
	if "--report" in OS.get_cmdline_user_args():  # Screenshot der Tagesabrechnung
		for k in ["papers:ranzig", "tips:ranzig", "lighter:ranzig"]:
			var a: PackedStringArray = k.split(":")
			for _n in 7:
				scene.shop.sell(a[0], a[1])
		scene.shop.note_missed()
		scene.shop.advance(999)
		scene.end_day()
		for _i in 10:
			await process_frame
		root.get_texture().get_image().save_png(out.path_join("abrechnung.png"))
		print("SHOT abrechnung")
	quit(0)
