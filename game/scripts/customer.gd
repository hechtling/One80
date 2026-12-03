extends Node3D
class_name Customer
## Platzhalter-Kunde (Kapsel + Kopf + Sprechblase). Echte Figuren bekommen eine eigene Probe.

var data: Dictionary
var target := Vector3.ZERO
var speed := 1.3
var state := "coming"  # coming -> waiting -> leaving
var patience := 30.0
var patience_max := 30.0
var got := 0
var bubble: Label3D

static func _mat(c: Array) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(c[0], c[1], c[2])
	m.roughness = 0.85
	return m

func setup(d: Dictionary, look: Dictionary, patience_s: float, walk_speed: float) -> void:
	data = d
	patience = patience_s
	patience_max = patience_s
	speed = walk_speed * (1.25 if d["type"] == "bauarbeiter" else 1.0)
	var h := float(look.get("height", 1.0))
	var body := MeshInstance3D.new()
	var cap := CapsuleMesh.new()
	cap.radius = 0.21
	cap.height = 1.25 * h
	body.mesh = cap
	body.material_override = _mat(look["body"])
	body.position.y = cap.height / 2.0
	add_child(body)
	var head := MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = 0.13
	sm.height = 0.27
	head.mesh = sm
	head.material_override = _mat(look["head"])
	head.position.y = cap.height + 0.14
	add_child(head)
	bubble = Label3D.new()
	bubble.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	bubble.font = load("res://fonts/Oswald.ttf")
	bubble.font_size = 48
	bubble.pixel_size = 0.0022
	bubble.outline_size = 14
	bubble.outline_modulate = Color(0.07, 0.07, 0.08)
	bubble.no_depth_test = true
	bubble.position.y = cap.height + 0.4
	bubble.visible = false
	add_child(bubble)

func say(text: String) -> void:
	bubble.text = text
	bubble.visible = true

func request_text() -> String:
	return "%d× %s" % [int(data["qty"]) - got, String(data["want_name"]).to_upper()]

func leave(to: Vector3) -> void:
	state = "leaving"
	target = to

func _process(delta: float) -> void:
	var to := target - position
	to.y = 0
	if to.length() > 0.05:
		var step := minf(speed * delta, to.length())
		position += to.normalized() * step
		look_at(global_position + to.normalized(), Vector3.UP)  # Gesicht in Laufrichtung
	elif state == "leaving":
		queue_free()
	if state == "waiting" and bubble.visible:
		var k := clampf(patience / patience_max, 0.0, 1.0)
		bubble.modulate = Color(1.0, 0.35 + 0.6 * k, 0.3 + 0.6 * k)
