extends Control
class_name Wholesale
## Einkaufsfahrt: Grosshandel-Menue. Waehlt Ware fuer den Kofferraum, "LOSFAHREN" kauft und faehrt zurueck.

signal finished(cart: Dictionary)
signal cancelled

const HUD := preload("res://scripts/hud.gd")
const CREAM := Color(0.96, 0.94, 0.88)
const YELLOW := Color(0.97, 0.83, 0.23)

var shop: Shop
var cart := {}  # "pid:tier" -> Stueck
var qty_labels := {}
var info: Label
var err_label: Label
var go_btn: Button

func _lbl(text: String, size := 24, weight := 600, color := CREAM) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", HUD._font(weight))
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	return l

func _btn(text: String, cb: Callable, size := 24) -> Button:
	var b := Button.new()
	b.text = text
	b.add_theme_font_override("font", HUD._font(700))
	b.add_theme_font_size_override("font_size", size)
	b.custom_minimum_size = Vector2(64, 0)
	b.pressed.connect(cb)
	return b

func setup(s: Shop, title: String) -> void:
	shop = s
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var dim := ColorRect.new()  # faengt alle Klicks ab
	dim.color = Color(0, 0, 0, 0.55)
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
	v.add_theme_constant_override("separation", 10)
	p.add_child(v)
	v.add_child(_lbl(title, 36, 700))
	var g := GridContainer.new()
	g.columns = 8
	g.add_theme_constant_override("h_separation", 14)
	v.add_child(g)
	for h in ["WARE", "STUFE", "EK", "IM AUTO", "", "", "", ""]:
		g.add_child(_lbl(h, 20, 700, YELLOW))
	for o in shop.offers():
		var k := Shop.key(o[0], o[1])
		g.add_child(_lbl(shop.product_name(o[0]).to_upper()))
		g.add_child(_lbl(String(o[1]).to_upper()))
		g.add_child(_lbl(Shop.euro(shop.price(o[0], o[1], "buy"))))
		g.add_child(_lbl(str(int(shop.trunk.get(k, 0)) + int(shop.stock.get(k, 0)))))
		g.add_child(_btn("−10", add.bind(k, -10)))
		g.add_child(_btn("−1", add.bind(k, -1)))
		var q := _lbl("0", 26, 700, YELLOW)
		q.custom_minimum_size = Vector2(56, 0)
		q.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		qty_labels[k] = q
		g.add_child(q)
		var plus := HBoxContainer.new()
		plus.add_child(_btn("+1", add.bind(k, 1)))
		plus.add_child(_btn("+10", add.bind(k, 10)))
		g.add_child(plus)
	info = _lbl("", 24, 600)
	v.add_child(info)
	err_label = _lbl("", 22, 700, Color(1.0, 0.45, 0.35))
	v.add_child(err_label)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 16)
	go_btn = _btn("LOSFAHREN", _go, 30)
	row.add_child(go_btn)
	row.add_child(_btn("ABBRECHEN", _cancel, 30))
	v.add_child(row)
	_update()

## +n / -n Stueck; nach oben begrenzt durch Platz und Kasse.
func add(k: String, n: int) -> void:
	var cur := int(cart.get(k, 0))
	if n > 0:
		var a: PackedStringArray = k.split(":")
		var unit := shop.price(a[0], a[1], "buy")
		var space := shop.capacity() - shop.load_total() - Shop.total(cart)
		var money := shop.cash - shop.fuel() - shop.cart_cost(cart)
		n = mini(n, mini(space, int(floor(money / unit + 0.0001))))
	cart[k] = maxi(0, cur + n)
	_update()

func _update() -> void:
	for k in qty_labels:
		qty_labels[k].text = str(int(cart.get(k, 0)))
	var cost := shop.cart_cost(cart)
	info.text = "WARE: %s   SPRIT: %s   KASSE DANACH: %s\nKOFFERRAUM: %d / %d" % [
		Shop.euro(cost), Shop.euro(shop.fuel()), Shop.euro(shop.cash - cost - shop.fuel()),
		shop.load_total() + Shop.total(cart), shop.capacity()]
	var e := shop.cart_error(cart)
	err_label.text = e
	go_btn.disabled = e != ""

func _go() -> void:
	finished.emit(cart)

func _cancel() -> void:
	cancelled.emit()

func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and event.physical_keycode == KEY_ESCAPE:
		get_viewport().set_input_as_handled()
		_cancel()
