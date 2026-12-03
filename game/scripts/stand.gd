extends "res://scripts/probe.gd"
## Verkaufstag am Kofferraum: Kunden kommen, wollen Ware, Spieler reicht sie per Linksklick rueber.

const STAND := "res://data/stand_s1.json"

var shop: Shop
var cfg: Dictionary
var queue: Array = []  # Customer, vorne zuerst
var spawn_in := 3.0  # Spielminuten bis zum naechsten Kunden
var closed_shown := false

func _load_layout() -> Dictionary:
	cfg = JSON.parse_string(FileAccess.get_file_as_string(STAND))
	shop = Shop.from_files()
	return cfg

func _goods(c: Dictionary) -> Array:
	var goods := []
	for g in c["start_goods"]:
		shop.buy_start_stock(g["product"], g["tier"], int(g["count"]))
		var e: Dictionary = g.duplicate()
		e["price"] = price_tag(shop.price(g["product"], g["tier"]))
		goods.append(e)
	return goods

static func price_tag(v: float) -> String:
	if is_equal_approx(v, roundf(v)):
		return "%d €" % int(v)
	return Shop.euro(v)

func _setup_hud(_c: Dictionary) -> void:
	$HUD.setup_game()
	var p: Array = cfg["seller_pos"]
	$Player.global_position = Vector3(p[0], p[1], p[2])
	$Player.rotation.y = PI / 2  # Blick nach -X, zur Kundschaft
	$Player/Head.rotation.x = -0.2
	_refresh()

func _v(a: Array) -> Vector3:
	return Vector3(a[0], a[1], a[2])

func _game_minutes_per_sec() -> float:
	return float(shop.bal["day_hours"]) * 60.0 / float(cfg["day_seconds"])

func _process(delta: float) -> void:
	var gm := delta * _game_minutes_per_sec()
	if not shop.is_closed():
		shop.advance(gm)
		spawn_in -= gm
		if spawn_in <= 0.0:
			spawn_in = shop.customer_interval_min() * shop.rng.randf_range(0.5, 1.5)
			if queue.size() < int(cfg["max_queue"]):
				spawn_customer()
	_update_queue(delta)
	$HUD.set_hover(_hover_text())
	_refresh()

func spawn_customer(forced := {}) -> Customer:
	var d: Dictionary = forced if not forced.is_empty() else shop.roll_customer()
	d["want_name"] = shop.product_name(d["want"])
	var c := Customer.new()
	add_child(c)
	var pts: Array = cfg["spawn_points"]
	c.position = _v(pts[shop.rng.randi() % pts.size()])
	c.setup(d, cfg["looks"].get(d["type"], cfg["looks"]["kiffer"]), shop.patience_sec(d["type"]), float(cfg["walk_speed"]))
	queue.append(c)
	return c

func _spot(i: int) -> Vector3:
	return _v(cfg["customer_spot"]) + _v(cfg["queue_dir"]) * i

func _update_queue(delta: float) -> void:
	for i in queue.size():
		var c: Customer = queue[i]
		c.target = _spot(i)
		if i == 0 and c.state == "coming" and c.position.distance_to(c.target) < 0.1:
			c.state = "waiting"
			if not c.data["ok"]:
				_send_away(c, _line(c.data["reason"], c.data["want_name"]))
				return
			c.say(c.request_text())
		elif i == 0 and c.state == "waiting":
			c.patience -= delta
			if c.patience <= 0:
				_send_away(c, _line("angry"))
				return

func _line(kind: String, p := "") -> String:
	var arr: Array = cfg["lines"][kind]
	return String(arr[shop.rng.randi() % arr.size()]).replace("{p}", p.to_upper())

func _send_away(c: Customer, text: String) -> void:
	c.say(text)
	c.bubble.modulate = Color.WHITE
	queue.erase(c)
	var pts: Array = cfg["spawn_points"]
	c.leave(_v(pts[shop.rng.randi() % pts.size()]))

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT \
			and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		var s := aimed_stack()
		if s:
			hand_over(s)

## Stapel unter dem Fadenkreuz (innerhalb Reichweite) oder null.
func aimed_stack() -> Node3D:
	var cam: Camera3D = $Player/Head/Camera3D
	var from := cam.global_position
	var dir := -cam.global_basis.z
	var best: Node3D = null
	var best_d := float(cfg["reach_m"])
	for s in get_tree().get_nodes_in_group("goods_stack"):
		var box := AABB(s.global_position - Vector3(0.2, 0.02, 0.15), Vector3(0.4, 0.14, 0.3))
		var hit = box.intersects_ray(from, dir)
		if hit != null and from.distance_to(hit) < best_d:
			best_d = from.distance_to(hit)
			best = s
	return best

func _hover_text() -> String:
	var s := aimed_stack()
	if s == null or not s.has_meta("product"):
		return ""
	var pid: String = s.get_meta("product")
	return "%s (%s) · %s · %d STK" % [shop.product_name(pid).to_upper(), String(s.get_meta("tier")).to_upper(),
		Shop.euro(shop.price(pid, s.get_meta("tier"))), _items(s).size()]

func _items(s: Node3D) -> Array:
	return s.get_children().filter(func(n): return n.name != "PriceTag")

## Ein Stueck vom Stapel an den vordersten Kunden. Gibt true bei Verkauf.
func hand_over(s: Node3D) -> bool:
	if queue.is_empty() or queue[0].state != "waiting":
		$HUD.toast("GERADE WILL KEINER WAS.")
		return false
	var c: Customer = queue[0]
	var pid: String = s.get_meta("product")
	var tier: String = s.get_meta("tier")
	if pid != c.data["want"] or not tier in c.data["tiers"]:
		var l: String = cfg["lines"]["wrong"]
		$HUD.toast(l.replace("{p}", String(c.data["want_name"]).to_upper()).replace("{q}", shop.product_name(pid).to_upper()))
		return false
	var items := _items(s)
	if items.is_empty() or shop.sell(pid, tier) <= 0.0:
		$HUD.toast("STAPEL IST LEER.")
		return false
	items[-1].queue_free()
	c.got += 1
	$HUD.toast("+ " + Shop.euro(shop.price(pid, tier)), 1.2)
	if c.got >= int(c.data["qty"]):
		_send_away(c, _line("thanks"))
	else:
		c.say(c.request_text())
	_refresh()
	return true

func _refresh() -> void:
	var goal: Dictionary = shop.cat["goal"]["kiosk"]
	$HUD.set_money(Shop.euro(shop.cash))
	$HUD.set_clock("TAG %d · %s" % [shop.day, shop.clock_text()])
	$HUD.set_task("ZIEL: KIOSK", "VERKÄUFE + %s ANSPAREN" % Shop.euro(goal["cost"]).replace(",00", ""),
		"VERKÄUFE: %d / %d" % [shop.sales, int(goal["requires_sales"])])
	if shop.is_closed() and queue.is_empty() and not closed_shown:
		closed_shown = true
		$HUD.toast("FEIERABEND! (TAGESABRECHNUNG KOMMT IN SCHRITT 5)", 0)
