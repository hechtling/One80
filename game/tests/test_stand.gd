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
	check(scene.get_tree().get_nodes_in_group("goods_stack").is_empty(), "Tisch nicht leer")
	_trip(scene)
	await tree.process_frame
	var table := 0
	var trunk := 0
	for s in scene.get_tree().get_nodes_in_group("goods_stack"):
		check(s.has_meta("product"), "Stapel ohne Daten: " + s.name)
		if s.get_meta("where") == "table":
			table += 1
			check(s.get_node_or_null("PriceTag") != null, "kein Preisschild")
		else:
			trunk += 1
	check(table == 8 and trunk > 0, "Tisch %d, Kofferraum %d" % [table, trunk])
	check(scene.shop.cash > 0.0 and scene.shop.cash < 50.0 and scene.shop.opened, "Startkasse %.2f" % scene.shop.cash)
	scene.queue_free()

## Einkaufsfahrt wie ein Spieler: Menue auf, Kofferraum voll machen (60), losfahren.
func _trip(scene: Node) -> void:
	scene.open_trip()
	for o in scene.shop.offers():
		scene.menu.add(Shop.key(o[0], o[1]), {"papers": 30, "tips": 12, "lighter": 12, "grinder": 6}[o[0]])
	scene.menu._go()
	check(scene.menu == null, "Menue bleibt offen")

func test_serve_customer() -> void:
	var scene := await _spawn()
	_trip(scene)
	await tree.process_frame
	scene.spawn_in = INF
	var c: Customer = scene.spawn_customer({"type": "party", "name": "Partyvolk", "tiers": ["ranzig", "okay"], "qty": 2, "ok": true, "want": "papers"})
	c.position = scene._spot(0)
	for _f in 3:
		await tree.process_frame
	check(c.state == "waiting", "Kunde wartet nicht: " + c.state)
	var papers: Node3D = null
	var grinder: Node3D = null
	for s in scene.get_tree().get_nodes_in_group("goods_stack"):
		if s.get_meta("where") != "table": continue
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

func test_day_report_and_next_day() -> void:
	var scene := await _spawn()
	_trip(scene)
	await tree.process_frame
	scene.end_day()
	check(scene.report == null and scene.end_armed, "vor 18 Uhr ohne Rueckfrage beendet")
	scene.shop.advance(999)
	scene.end_day()
	check(scene.report != null and scene.report.quip != "", "keine Abrechnung")
	scene.report._go()
	check(scene.report == null and scene.shop.day == 2 and scene.shop.minutes == 0.0, "kein neuer Tag")
	scene.queue_free()
