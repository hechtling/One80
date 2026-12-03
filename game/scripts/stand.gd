extends "res://scripts/probe.gd"
## Verkaufstag am Kofferraum: Kunden kommen, wollen Ware, Spieler reicht sie per Linksklick rueber.

const STAND := "res://data/stand_s1.json"

var shop: Shop
var cfg: Dictionary
var queue: Array = []  # Customer, vorne zuerst
var spawn_in := 3.0  # Spielminuten bis zum naechsten Kunden
var closed_shown := false
var table: Array = []  # je Tischplatz {key, n}
var menu: Wholesale = null
var report: DayReport = null
var end_armed := false  # [F] vor 18 Uhr: zweimal druecken

func _load_layout() -> Dictionary:
	cfg = JSON.parse_string(FileAccess.get_file_as_string(STAND))
	shop = Shop.from_files()
	for _i in cfg["table_slots"].size():
		table.append({"key": "", "n": 0})
	return cfg

func _model(pid: String, i: int) -> String:
	var m: Array = cfg["models"][pid]
	return m[i % m.size()]

## Stapel fuer Tisch (mit Preis) und Kofferraum (ohne) aus dem aktuellen Bestand.
func _goods(c: Dictionary) -> Array:
	var goods := []
	for i in table.size():
		var t: Dictionary = table[i]
		if t["n"] <= 0:
			continue
		var a: PackedStringArray = t["key"].split(":")
		goods.append({"slot": c["table_slots"][i], "product": a[0], "tier": a[1], "model": _model(a[0], i),
			"count": t["n"], "price": price_tag(shop.price(a[0], a[1])), "where": "table", "slot_i": i})
	var keys := shop.trunk.keys()
	keys.sort_custom(func(x, y): return shop.trunk[x] > shop.trunk[y])
	for j in mini(keys.size(), c["trunk_slots"].size()):
		var a: PackedStringArray = keys[j].split(":")
		goods.append({"slot": c["trunk_slots"][j], "product": a[0], "tier": a[1], "model": _model(a[0], j),
			"count": mini(int(shop.trunk[keys[j]]), int(c["trunk_show_max"])), "where": "trunk"})
	return goods

func _rebuild() -> void:
	for s in get_tree().get_nodes_in_group("goods_stack"):
		s.remove_from_group("goods_stack")
		s.queue_free()
	ProbeBuilder.build(self, _goods(cfg), env_nodes["stand"])

func _top_up(t: Dictionary) -> int:
	var pid: String = t["key"].split(":")[0]
	var m := shop.to_table(t["key"], int(cfg["per_slot"][pid]) - int(t["n"]))
	t["n"] += m
	return m

## Kofferraum -> Tisch: angebrochene Plaetze auffuellen, freie mit neuen Sorten belegen.
func refill_table() -> int:
	var moved := 0
	for t in table:
		if t["n"] > 0:
			moved += _top_up(t)
		else:
			t["key"] = ""
	for t in table:
		if t["key"] != "":
			continue
		var best := ""
		var best_score := -INF
		for k in shop.trunk:
			var on_table := table.filter(func(x): return x["key"] == k).size()
			var score := float(shop.trunk[k]) - 1000.0 * on_table
			if score > best_score:
				best_score = score
				best = k
		if best == "":
			break
		t["key"] = best
		moved += _top_up(t)
	_rebuild()
	return moved

func open_trip() -> void:
	if menu:
		return
	menu = Wholesale.new()
	$HUD.add_child(menu)
	menu.setup(shop, cfg["wholesaler"])
	menu.finished.connect(_on_trip)
	menu.cancelled.connect(_close_menu)
	_ui_mode(true)

func _ui_mode(on: bool) -> void:
	$Player.set_physics_process(not on)
	if DisplayServer.get_name() != "headless":
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if on else Input.MOUSE_MODE_CAPTURED

func _close_menu() -> void:
	if menu:
		menu.queue_free()
		menu = null
	_ui_mode(false)

## [F]: Tag beenden und abrechnen. Vor Feierabend nur nach Rueckfrage (zweites [F]).
func end_day() -> void:
	if report or menu:
		return
	if not shop.opened:
		$HUD.toast("ERST WARE HOLEN: [E] EINKAUFSFAHRT")
		return
	if not shop.is_closed() and not end_armed:
		end_armed = true
		$HUD.toast("NOCH OFFEN BIS %02d:00. NOCHMAL [F] = DICHTMACHEN" % (int(shop.bal["day_start_hour"]) + int(shop.bal["day_hours"])), 3.0)
		return
	for c in queue.duplicate():
		_send_away(c, "SCHON ZU?!")
	_refresh()
	$HUD.toast("", 0.01)
	var rc: Dictionary = cfg["report"]
	var r := shop.day_report(float(rc["great_profit"]))
	var goal: Dictionary = shop.cat["goal"]["kiosk"]
	report = DayReport.new()
	$HUD.add_child(report)
	report.setup(r, rc["lines"], shop.product_name(r["best"]) if r["best"] != "" else "", shop.rng,
		"KIOSK: %d / %d VERKÄUFE · %s / %s" % [shop.sales, int(goal["requires_sales"]), Shop.euro(shop.cash),
		Shop.euro(goal["cost"]).replace(",00", "")])
	report.next_day.connect(_on_next_day)
	_ui_mode(true)

func _on_next_day() -> void:
	shop.end_day()
	report.queue_free()
	report = null
	_ui_mode(false)
	closed_shown = false
	end_armed = false
	spawn_in = 3.0
	refill_table()
	$HUD.toast("TAG %d – STAND IST OFFEN." % shop.day, 3.0)
	_refresh()

func _on_trip(cart: Dictionary) -> void:
	var was_open := shop.opened and not shop.is_closed()
	var err := shop.buy_trip(cart)
	if err != "":
		$HUD.toast(err)
		return
	_close_menu()
	if was_open:  # Wer wartet, ist weg, wenn man wiederkommt.
		for c in queue.duplicate():
			_send_away(c, _line("angry"))
	var lines: Array = cfg["trip_lines"]
	var msg: String = lines[shop.rng.randi() % lines.size()]
	if shop.is_closed():
		msg = "WARE FÜR MORGEN IM KOFFERRAUM. [F] TAG BEENDEN"
	else:
		refill_table()
	$HUD.toast(msg, 3.5)
	_refresh()

static func price_tag(v: float) -> String:
	if is_equal_approx(v, roundf(v)):
		return "%d €" % int(v)
	return Shop.euro(v)

func _setup_hud(_c: Dictionary) -> void:
	$HUD.setup_game()
	$HUD.toast("ERSTMAL WARE HOLEN: [E] EINKAUFSFAHRT", 0)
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
	if menu or report:
		return  # beim Grosshaendler / in der Abrechnung steht die Zeit
	var gm := delta * _game_minutes_per_sec()
	if shop.opened and not shop.is_closed():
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

func _send_away(c: Customer, text: String, missed := true) -> void:
	if missed:
		shop.note_missed()
	c.say(text)
	c.bubble.modulate = Color.WHITE
	queue.erase(c)
	var pts: Array = cfg["spawn_points"]
	c.leave(_v(pts[shop.rng.randi() % pts.size()]))

func _unhandled_input(event: InputEvent) -> void:
	if menu or report:
		return
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT \
			and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		var s := aimed_stack()
		if s and s.get_meta("where", "") == "trunk":
			_refill_toast()
		elif s:
			hand_over(s)
	elif event is InputEventKey and event.pressed and not event.echo:
		if event.physical_keycode == KEY_E:
			open_trip()
		elif event.physical_keycode == KEY_R:
			_refill_toast()
		elif event.physical_keycode == KEY_F:
			end_day()

func _refill_toast() -> void:
	if shop.trunk.is_empty():
		$HUD.toast("KOFFERRAUM IST LEER. [E] EINKAUFEN")
		return
	var n := refill_table()
	$HUD.toast("%d STK AUF DEN TISCH." % n if n > 0 else "TISCH IST VOLL.")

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
	if s.get_meta("where", "") == "trunk":
		return "KOFFERRAUM: %s (%s) · %d STK · KLICK = AUF DEN TISCH" % [shop.product_name(pid).to_upper(),
			String(s.get_meta("tier")).to_upper(), int(shop.trunk.get(Shop.key(pid, s.get_meta("tier")), 0))]
	return "%s (%s) · %s · %d STK" % [shop.product_name(pid).to_upper(), String(s.get_meta("tier")).to_upper(),
		Shop.euro(shop.price(pid, s.get_meta("tier"))), _items(s).size()]

func _items(s: Node3D) -> Array:
	return s.get_children().filter(func(n): return n.name != "PriceTag")

## Ein Stueck vom Stapel an den vordersten Kunden. Gibt true bei Verkauf.
func hand_over(s: Node3D) -> bool:
	if s.get_meta("where", "") != "table":
		return false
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
	table[int(s.get_meta("slot_i"))]["n"] -= 1
	c.got += 1
	$HUD.toast("+ " + Shop.euro(shop.price(pid, tier)), 1.2)
	if c.got >= int(c.data["qty"]):
		_send_away(c, _line("thanks"), false)
	else:
		c.say(c.request_text())
	_refresh()
	return true

func _refresh() -> void:
	var goal: Dictionary = shop.cat["goal"]["kiosk"]
	$HUD.set_money(Shop.euro(shop.cash))
	$HUD.set_clock("TAG %d · %s" % [shop.day, shop.clock_text()])
	$HUD.set_task("ZIEL: KIOSK", "VERKÄUFE: %d / %d · %s ANSPAREN" % [shop.sales, int(goal["requires_sales"]),
		Shop.euro(goal["cost"]).replace(",00", "")],
		"KOFFERRAUM %d/%d · [E] EINKAUF · [R] AUFFÜLLEN · [F] TAG BEENDEN" % [Shop.total(shop.trunk), shop.capacity()])
	if shop.opened and shop.is_closed() and queue.is_empty() and not closed_shown:
		closed_shown = true
		$HUD.toast("FEIERABEND! [F] TAG BEENDEN · [E] EINKAUFEN FÜR MORGEN", 0)
