extends Control
class_name DayReport
## Tagesabrechnung: Umsatz, Kosten, Ergebnis und ein Spruch zum Tag. "NAECHSTER TAG" schliesst den Tag ab.

signal next_day

const HUD := preload("res://scripts/hud.gd")
const CREAM := Color(0.96, 0.94, 0.88)
const YELLOW := Color(0.97, 0.83, 0.23)
const RED := Color(1.0, 0.45, 0.35)
const GREEN := Color(0.55, 0.88, 0.45)

var report: Dictionary
var quip := ""

func _lbl(text: String, size := 26, weight := 600, color := CREAM) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", HUD._font(weight))
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l

func _row(g: GridContainer, name: String, value: String, color := CREAM, size := 26) -> void:
	g.add_child(_lbl(name, size, 600))
	var v := _lbl(value, size, 700, color)
	v.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	g.add_child(v)

static func signed(v: float) -> String:
	return ("+ " if v >= 0.0 else "− ") + Shop.euro(absf(v))

## r aus Shop.day_report(), lines = stand_s1.json report.lines, best_name = Name des Renners.
func setup(r: Dictionary, lines: Dictionary, best_name: String, rng: RandomNumberGenerator, goal: String) -> void:
	report = r
	var pool: Array = lines[r["mood"]]
	quip = String(pool[rng.randi() % pool.size()]).replace("{best}", best_name.to_upper()).replace("{missed}", str(r["missed"]))
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var dim := ColorRect.new()
	dim.color = Color(0, 0, 0, 0.7)
	dim.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(dim)
	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(center)
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", HUD._box())
	center.add_child(p)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	p.add_child(v)
	v.add_child(_lbl("FEIERABEND · TAG %d" % r["day"], 40, 700))
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 60)
	g.add_theme_constant_override("v_separation", 4)
	v.add_child(g)
	_row(g, "UMSATZ (%d VERKÄUFE)" % r["sales"], signed(r["revenue"]))
	_row(g, "WARE BEI RONNY", signed(-r["goods"]))
	_row(g, "SPRIT", signed(-r["fuel"]))
	_row(g, "TAGESERGEBNIS", signed(r["profit"]), GREEN if r["profit"] >= 0.0 else RED, 32)
	_row(g, "KASSE", Shop.euro(r["cash"]))
	_row(g, "VERPASSTE KUNDEN", str(r["missed"]), RED if r["missed"] > 0 else CREAM)
	if best_name != "":
		_row(g, "RENNER", "%s (%d×)" % [best_name.to_upper(), r["sold"][r["best"]]])
	var q := _lbl(quip, 28, 700, YELLOW)
	q.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	q.custom_minimum_size = Vector2(640, 0)
	v.add_child(q)
	v.add_child(_lbl(goal, 22, 600))
	var b := Button.new()
	b.text = "NÄCHSTER TAG [LEERTASTE]"
	b.add_theme_font_override("font", HUD._font(700))
	b.add_theme_font_size_override("font_size", 30)
	b.pressed.connect(_go)
	v.add_child(b)

func _go() -> void:
	next_day.emit()

func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo \
			and event.physical_keycode in [KEY_SPACE, KEY_ENTER]:
		get_viewport().set_input_as_handled()
		_go()
