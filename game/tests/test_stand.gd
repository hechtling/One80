extends TestBase
## Verkaufsstand-Szene: Ware aus dem Katalog, Kunde wird bedient.

const SCENE := "res://scenes/stand.tscn"

func _spawn() -> Node:
	var scene: Node = load(SCENE).instantiate()
	tree.root.add_child(scene)
	await tree.process_frame
	await tree.process_frame
	return scene

func test_stand_built_from_catalog() -> void:
	var scene := await _spawn()
	var stacks: Array = scene.get_tree().get_nodes_in_group("goods_stack")
	check(stacks.size() == scene.cfg["start_goods"].size(), "Stapel %d" % stacks.size())
	for s in stacks:
		check(s.has_meta("product") and s.get_node_or_null("PriceTag") != null, "Stapel ohne Daten: " + s.name)
	check(scene.shop.cash > 0.0 and scene.shop.cash < 50.0, "Startkasse %.2f" % scene.shop.cash)
	scene.queue_free()

func test_serve_customer() -> void:
	var scene := await _spawn()
	scene.spawn_in = INF
	var c: Customer = scene.spawn_customer({"type": "party", "name": "Partyvolk", "tiers": ["ranzig", "okay"], "qty": 2, "ok": true, "want": "papers"})
	c.position = scene._spot(0)
	for _f in 3:
		await tree.process_frame
	check(c.state == "waiting", "Kunde wartet nicht: " + c.state)
	var papers: Node3D = null
	var grinder: Node3D = null
	for s in scene.get_tree().get_nodes_in_group("goods_stack"):
		if s.get_meta("product") == "papers": papers = s
		if s.get_meta("product") == "grinder": grinder = s
	var cash0: float = scene.shop.cash
	check(not scene.hand_over(grinder), "falsche Ware verkauft")
	check(scene.hand_over(papers) and scene.hand_over(papers), "Papers nicht verkauft")
	check(is_equal_approx(scene.shop.cash - cash0, 2.0) and scene.shop.sales == 2, "Kasse/Verkaeufe")
	check(c.state == "leaving" and scene.queue.is_empty(), "Kunde geht nicht")
	scene.queue_free()

func test_seller_aims_at_goods() -> void:
	var scene := await _spawn()
	await tree.process_frame
	var cam: Camera3D = scene.get_node("Player/Head/Camera3D")
	var fwd := -cam.global_basis.z
	check(fwd.x < -0.5, "Verkaeufer schaut nicht zur Kundschaft")
	scene.queue_free()
