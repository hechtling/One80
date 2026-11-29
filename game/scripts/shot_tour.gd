extends SceneTree
## Screenshot-Rundgang.
## Aufruf: godot --path game -s res://scripts/shot_tour.gd -- <szene.tscn> <ausgabeordner> <layout.json>
## Liest "shots": [{"name", "pos": [x,y,z], "look_at": [x,y,z]}] aus der Layout-Datei.

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var args := OS.get_cmdline_user_args()
	var scene_path: String = args[0]
	var out_dir: String = args[1]
	var layout_path: String = args[2] if args.size() > 2 else "res://data/probe_layout.json"
	DirAccess.make_dir_recursive_absolute(out_dir)
	var layout: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(layout_path))
	var scene: Node = load(scene_path).instantiate()
	root.add_child(scene)
	var cam := Camera3D.new()
	cam.fov = 75.0
	root.add_child(cam)
	for _i in 10:
		await process_frame
	for shot in layout["shots"]:
		var p: Array = shot["pos"]
		var t: Array = shot["look_at"]
		cam.position = Vector3(p[0], p[1], p[2])
		cam.look_at(Vector3(t[0], t[1], t[2]))
		cam.make_current()
		for _i in 30:
			await process_frame
		var img := root.get_texture().get_image()
		var file: String = out_dir.path_join(String(shot["name"]) + ".png")
		img.save_png(file)
		print("SHOT ", file)
	quit(0)
