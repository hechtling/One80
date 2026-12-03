extends CanvasLayer
## Anzeige im Stil von Referenzbild 1: weiss umrandete Kaesten mit abgeschraegter Ecke, Oswald fett, Grossbuchstaben.

var fps_label: Label
var money_label: Label
var clock_label: Label
var task_title: Label
var task_text: Label
var task_progress: Label
var hover_label: Label
var toast_label: Label
var toast_time := 0.0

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

func _outlined(l: Label) -> Label:
	l.add_theme_constant_override("outline_size", 8)
	l.add_theme_color_override("font_outline_color", Color(0.07, 0.07, 0.08))
	return l

func setup(layout: Dictionary) -> void:
	var task: Dictionary = layout["task"]
	setup_game()
	set_task(task["title"], task["text"], "FORTSCHRITT: %d / %d" % [task["done"], task["goal"]])
	set_money("%s $" % ("%.2f" % layout["money"]).replace(".", ","))
	clock_label.visible = false

## Grundgeruest der Anzeige; Inhalte ueber set_* setzen.
func setup_game() -> void:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", _box())
	p.position = Vector2(28, 28)
	var v := VBoxContainer.new()
	p.add_child(v)
	task_title = _label("", 30)
	task_text = _label("", 22, 600)
	task_progress = _label("", 20, 600, Color(0.97, 0.83, 0.23))
	for l in [task_title, task_text, task_progress]:
		v.add_child(l)
	add_child(p)

	money_label = _outlined(_label("", 34))
	money_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	money_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	money_label.position.y = 24
	money_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	add_child(money_label)

	clock_label = _outlined(_label("", 34))
	clock_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	clock_label.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	clock_label.position = Vector2(-28, 24)
	clock_label.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	add_child(clock_label)

	hover_label = _outlined(_label("", 24, 600))
	hover_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hover_label.set_anchors_preset(Control.PRESET_CENTER)
	hover_label.position.y = 40
	hover_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	add_child(hover_label)

	toast_label = _outlined(_label("", 30, 700, Color(0.97, 0.83, 0.23)))
	toast_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_label.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	toast_label.position.y = -140
	toast_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	add_child(toast_label)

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

func set_task(title: String, text: String, progress: String) -> void:
	task_title.text = title
	task_text.text = text
	task_progress.text = progress

func set_money(text: String) -> void:
	money_label.text = "GUTHABEN:\n" + text

func set_clock(text: String) -> void:
	clock_label.text = text

func set_hover(text: String) -> void:
	hover_label.text = text

## Kurze Meldung unten; secs <= 0 = bleibt stehen.
func toast(text: String, secs := 2.5) -> void:
	toast_label.text = text
	toast_time = secs if secs > 0 else INF

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and event.physical_keycode == KEY_F3:
		fps_label.visible = not fps_label.visible

func _process(_d: float) -> void:
	if toast_label and toast_time != INF:
		toast_time -= _d
		if toast_time <= 0:
			toast_label.text = ""
	if fps_label and fps_label.visible:
		fps_label.text = "%d FPS" % Engine.get_frames_per_second()
