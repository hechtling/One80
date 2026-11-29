extends TestBase
## Tests fuer die Probe-Szene (Kofferraum-Stand).

const SCENE := "res://scenes/probe.tscn"

func _spawn() -> Node:
	var scene: Node = load(SCENE).instantiate()
	tree.root.add_child(scene)
	await tree.process_frame
	await tree.process_frame
	return scene

func _layout() -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string("res://data/probe_layout.json"))

func test_scene_loads_without_missing_resources() -> void:
	check(ResourceLoader.exists(SCENE), "probe.tscn fehlt")
	if not ResourceLoader.exists(SCENE):
		return
	for g in _layout()["goods"]:
		var p := "res://assets/goods/%s.glb" % g["model"]
		check(ResourceLoader.exists(p), "Modell fehlt: " + p)
	var scene := await _spawn()
	check(scene.get_node_or_null("Player") != null, "Player fehlt")
	scene.queue_free()

func test_every_goods_stack_has_price_tag() -> void:
	if not ResourceLoader.exists(SCENE):
		check(false, "probe.tscn fehlt")
		return
	var scene := await _spawn()
	var stacks: Array = scene.get_tree().get_nodes_in_group("goods_stack")
	check(stacks.size() == _layout()["goods"].size(), "Stapelanzahl %d" % stacks.size())
	for s in stacks:
		check(s.get_node_or_null("PriceTag") != null, "Preisschild fehlt bei " + s.name)
	scene.queue_free()

func test_player_bounds() -> void:
	if not ResourceLoader.exists(SCENE):
		check(false, "probe.tscn fehlt")
		return
	var scene := await _spawn()
	var player = scene.get_node("Player")
	var stand := Vector3(-3.45, 0, 0)
	for i in 8:
		var a := i * PI / 4.0
		player.debug_move = Vector2(cos(a), sin(a))
		for _f in 75:
			await tree.physics_frame
		var p: Vector3 = player.global_position
		check(Vector2(p.x - stand.x, p.z - stand.z).length() < 7.0, "zu weit weg: %s" % p)
		check(p.y > -0.5, "durch den Boden: %s" % p)
	scene.queue_free()

func test_player_spawn_view() -> void:
	if not ResourceLoader.exists(SCENE):
		check(false, "probe.tscn fehlt")
		return
	var scene := await _spawn()
	var cam: Camera3D = scene.get_node("Player/Head/Camera3D")
	var fwd := -cam.global_transform.basis.z
	var to_trunk := (Vector3(-1.95, 0.6, 0) - cam.global_position).normalized()
	check(rad_to_deg(fwd.angle_to(to_trunk)) < 15.0, "Blick nicht auf Kofferraum")
	scene.queue_free()

func test_labels_read_left_to_right_for_player() -> void:
	## Spieler schaut nach +X; seine rechte Hand zeigt nach +Z. Die Leserichtung (lokal +X) muss dorthin zeigen.
	if not ResourceLoader.exists(SCENE):
		check(false, "probe.tscn fehlt")
		return
	var scene := await _spawn()
	for s in scene.get_tree().get_nodes_in_group("goods_stack"):
		var item: Node3D = s.get_child(0)
		check(item.global_basis.x.normalized().dot(Vector3(0, 0, 1)) > 0.9, "Etikett verdreht: " + s.name)
		break
	scene.queue_free()

func test_price_tags_are_readable_size() -> void:
	if not ResourceLoader.exists(SCENE):
		check(false, "probe.tscn fehlt")
		return
	var scene := await _spawn()
	for s in scene.get_tree().get_nodes_in_group("goods_stack"):
		check(s.get_node("PriceTag").scale.x >= 1.5, "Preisschild zu klein: " + s.name)
	scene.queue_free()
