extends CanvasLayer
## Anzeige im Stil von Referenzbild 1: weiss umrandete Kaesten mit abgeschraegter Ecke, Oswald fett, Grossbuchstaben.

var fps_label: Label

static func _font(weight: int) -> FontVariation:
	var f := FontVariation.new()
	f.base_font = load("res://fonts/Oswald.ttf")
	f.variation_opentype = {"wght": weight}
	return f

static func _box() -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.07, 0.07, 0.08, 0.78)
	sb.border_color = Color(0.96, 0.94, 0.88)
	sb.set_border_width_all(3)
	sb.corner_radius_top_right = 22
	sb.corner_detail = 1  # abgeschraegt statt rund
	sb.set_content_margin_all(14)
	return sb

func _label(text: String, size: int, weight := 700, color := Color(0.96, 0.94, 0.88)) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", _font(weight))
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l

func setup(layout: Dictionary) -> void:
	var task: Dictionary = layout["task"]
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", _box())
	p.position = Vector2(28, 28)
	var v := VBoxContainer.new()
	p.add_child(v)
	v.add_child(_label(task["title"], 30))
	v.add_child(_label(task["text"], 22, 600))
	v.add_child(_label("FORTSCHRITT: %d / %d" % [task["done"], task["goal"]], 20, 600, Color(0.97, 0.83, 0.23)))
	add_child(p)

	var money := _label("GUTHABEN:\n%s $" % String.num(layout["money"], 2).replace(".", ","), 34)
	money.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	money.set_anchors_preset(Control.PRESET_CENTER_TOP)
	money.position.y = 24
	money.grow_horizontal = Control.GROW_DIRECTION_BOTH
	money.add_theme_constant_override("outline_size", 8)
	money.add_theme_color_override("font_outline_color", Color(0.07, 0.07, 0.08))
	add_child(money)

	var dot := ColorRect.new()  # Fadenkreuz
	dot.color = Color(1, 1, 1, 0.85)
	dot.size = Vector2(6, 6)
	dot.set_anchors_preset(Control.PRESET_CENTER)
	dot.position -= Vector2(3, 3)
	add_child(dot)

	fps_label = _label("", 20, 600)
	fps_label.position = Vector2(28, 1020)
	fps_label.visible = false
	add_child(fps_label)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and event.physical_keycode == KEY_F3:
		fps_label.visible = not fps_label.visible

func _process(_d: float) -> void:
	if fps_label and fps_label.visible:
		fps_label.text = "%d FPS" % Engine.get_frames_per_second()
