extends RefCounted
class_name ProbeBuilder
## Legt die Ware laut Layout auf die Ablage-Punkte (slot_*) und stellt an jeden Stapel ein Preisschild.

const TAG_SCALE := 1.8
const GAP := 0.003
const SLOT_SIZE := Vector2(0.38, 0.28)  # x (Tiefe), z (Breite) in Metern

static func price_path(text: String) -> String:
	var safe := ""
	for ch in text:
		safe += ch if (ch.is_valid_identifier() or ch.is_valid_int()) else "_"
	return "res://assets/goods/price_%s.glb" % safe

static func _aabb(node: Node) -> AABB:
	var box := AABB()
	var first := true
	for mi in node.find_children("*", "MeshInstance3D", true, false):
		var b: AABB = mi.transform * mi.get_aabb()
		box = b if first else box.merge(b)
		first = false
	return box

static func build(root: Node3D, layout: Dictionary, slots_parent: Node) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 42
	for g in layout["goods"]:
		var slot: Node3D = slots_parent.find_child(g["slot"], true, false)
		if slot == null:
			push_error("Slot fehlt: " + g["slot"])
			continue
		var stack := Node3D.new()
		stack.name = "%s_%s" % [g["slot"], g["model"]]
		stack.add_to_group("goods_stack")
		root.add_child(stack)
		stack.global_position = slot.global_position
		var scene: PackedScene = load("res://assets/goods/%s.glb" % g["model"])
		var probe: Node3D = scene.instantiate()
		var size := _aabb(probe).size
		probe.free()
		# Liegend in Reihen: laengste Seite quer zum Spieler (entlang z)
		var cols := maxi(1, int(SLOT_SIZE.y / (size.x + GAP)))
		var rows := maxi(1, int(SLOT_SIZE.x / (size.z + GAP)))
		for i in int(g["count"]):
			var item: Node3D = scene.instantiate()
			var layer := i / (cols * rows)
			var k := i % (cols * rows)
			var r := k / cols
			var c := k % cols
			item.position = Vector3(
				(r - (rows - 1) / 2.0) * (size.z + GAP) + rng.randf_range(-0.004, 0.004),
				layer * (size.y + 0.002),
				(c - (cols - 1) / 2.0) * (size.x + GAP) + rng.randf_range(-0.004, 0.004))
			# Leserichtung (lokal +X) zeigt zur rechten Hand des Spielers (+Z)
			item.rotation.y = -PI / 2 + rng.randf_range(-0.08, 0.08)
			stack.add_child(item)
		var tag: Node3D = load(price_path(g["price"])).instantiate()
		tag.name = "PriceTag"
		stack.add_child(tag)
		tag.scale = Vector3.ONE * TAG_SCALE
		tag.position = Vector3(-SLOT_SIZE.x / 2 - 0.02, 0.0, rng.randf_range(-0.06, 0.06))
		tag.rotation.y = -PI / 2 + rng.randf_range(-0.15, 0.15)
