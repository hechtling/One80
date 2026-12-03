extends RefCounted
class_name Shop
## Reine Spiellogik fuer den Verkauf (ohne Grafik, testbar). Zahlen aus catalog_s1.json + balance_s1.json.

const CATALOG := "res://data/catalog_s1.json"
const BALANCE := "res://data/balance_s1.json"

var cat: Dictionary
var bal: Dictionary
var rng := RandomNumberGenerator.new()
var cash := 0.0
var sales := 0
var day := 1
var minutes := 0.0  # Spielminuten seit Tagesbeginn
var stock := {}  # "pid:tier" -> Stueck auf dem Tisch (nur davon wird verkauft)
var trunk := {}  # "pid:tier" -> Stueck im Kofferraum (Lager)
var opened := false  # Tag 1: erst nach der ersten Einkaufsfahrt
var today := {}  # Tageszahlen fuer die Abrechnung, siehe _new_day()

static func from_files(seed := 0) -> Shop:
	var s := Shop.new()
	s.cat = JSON.parse_string(FileAccess.get_file_as_string(CATALOG))
	s.bal = JSON.parse_string(FileAccess.get_file_as_string(BALANCE))
	s.cash = float(s.cat["start"]["cash"])
	s._new_day()
	if seed != 0:
		s.rng.seed = seed
	else:
		s.rng.randomize()
	return s

static func euro(v: float) -> String:
	return ("%.2f €" % v).replace(".", ",")

func product(pid: String) -> Dictionary:
	for p in cat["products"]:
		if p["id"] == pid:
			return p
	return {}

func price(pid: String, tier: String, kind := "sell") -> float:
	return float(product(pid)["tiers"][tier][kind])

func count(pid: String, tier: String) -> int:
	return int(stock.get("%s:%s" % [pid, tier], 0))

func add_stock(pid: String, tier: String, n: int) -> void:
	stock["%s:%s" % [pid, tier]] = count(pid, tier) + n

# --- Kofferraum + Einkaufsfahrt ------------------------------------------
static func key(pid: String, tier: String) -> String:
	return "%s:%s" % [pid, tier]

static func total(d: Dictionary) -> int:
	var n := 0
	for k in d:
		n += int(d[k])
	return n

func capacity() -> int:
	return int(cat["start"]["trunk_capacity"])

## Alles, was man dabei hat (Kofferraum + Tisch), muss in die Karre passen.
func load_total() -> int:
	return total(trunk) + total(stock)

func tier_ok(t: String) -> bool:
	if t == "ranzig":
		return true
	if t == "okay":
		return sales >= int(cat["tier_unlocks"]["okay"]["sales"])
	return false  # premium: Skill/Kiosk (spaeter)

## Was der Grosshandel gerade anbietet: [[pid, tier], ...]
func offers() -> Array:
	var out := []
	for p in cat["products"]:
		var u: Dictionary = p.get("unlock", {})
		if u.has("location") or sales < int(u.get("sales", 0)):
			continue
		for t in p["tiers"]:
			if tier_ok(t):
				out.append([p["id"], t])
	return out

func fuel() -> float:
	return minf(float(bal["trip_fuel_eur"]), cash)

func cart_cost(cart: Dictionary) -> float:
	var c := 0.0
	for k in cart:
		var a: PackedStringArray = k.split(":")
		c += int(cart[k]) * price(a[0], a[1], "buy")
	return c

func cart_error(cart: Dictionary) -> String:
	if load_total() + total(cart) > capacity():
		return "PASST NICHT IN DIE KARRE."
	if cart_cost(cart) + fuel() > cash + 0.001:
		return "ZU WENIG KOHLE."
	return ""

## Fahrt zum Grosshandel: Ware in den Kofferraum, Sprit + Zeit weg. "" = ok.
## Nach Feierabend kostet die Fahrt keine Zeit mehr (Ware fuer morgen); den Tag beendet end_day().
func buy_trip(cart: Dictionary) -> String:
	var err := cart_error(cart)
	if err != "":
		return err
	today["goods"] += cart_cost(cart)
	today["fuel"] += fuel()
	cash -= cart_cost(cart) + fuel()
	for k in cart:
		if int(cart[k]) > 0:
			trunk[k] = int(trunk.get(k, 0)) + int(cart[k])
	if not opened:
		opened = true
	elif not is_closed():
		minutes = minf(minutes + float(bal["trip_minutes"]), float(bal["day_hours"]) * 60.0)
	return ""

func _new_day() -> void:
	today = {"revenue": 0.0, "goods": 0.0, "fuel": 0.0, "sales": 0, "missed": 0, "sold": {}, "cash_start": cash}

func note_missed() -> void:
	today["missed"] += 1

## Zahlen fuer die Tagesabrechnung. mood waehlt den Spruch (stand_s1.json report.lines).
func day_report(great_profit: float) -> Dictionary:
	var r := today.duplicate(true)
	r["day"] = day
	r["profit"] = r["revenue"] - r["goods"] - r["fuel"]
	r["cash"] = cash
	var best := ""
	for pid in r["sold"]:
		if best == "" or r["sold"][pid] > r["sold"][best]:
			best = pid
	r["best"] = best
	if r["sales"] == 0:
		r["mood"] = "zero"
	elif r["profit"] < 0.0:
		r["mood"] = "loss"
	elif r["missed"] > r["sales"]:
		r["mood"] = "missed"
	elif r["profit"] >= great_profit:
		r["mood"] = "great"
	else:
		r["mood"] = "normal"
	return r

## Tag abschliessen: naechster Morgen, 10 Uhr.
func end_day() -> void:
	day += 1
	minutes = 0.0
	_new_day()

## Legt bis zu n Stueck aus dem Kofferraum auf den Tisch, gibt die Menge zurueck.
func to_table(k: String, n: int) -> int:
	var m := mini(n, int(trunk.get(k, 0)))
	if m <= 0:
		return 0
	trunk[k] = int(trunk[k]) - m
	if trunk[k] == 0:
		trunk.erase(k)
	stock[k] = int(stock.get(k, 0)) + m
	return m

func tier_in_stock(pid: String, tiers: Array) -> String:
	var rev := tiers.duplicate()
	rev.reverse()
	for t in rev:
		if count(pid, t) > 0:
			return t
	return ""

func sell(pid: String, tier: String) -> float:
	if count(pid, tier) <= 0:
		return 0.0
	stock["%s:%s" % [pid, tier]] -= 1
	var p := price(pid, tier)
	cash += p
	sales += 1
	today["revenue"] += p
	today["sales"] += 1
	today["sold"][pid] = int(today["sold"].get(pid, 0)) + 1
	return p

## Wuerfelt den naechsten Kunden. want = Produkt, ok = false wenn nix Passendes da ist.
func roll_customer() -> Dictionary:
	var w: Dictionary = bal["frequency_weight"]
	var pool := []
	var total := 0.0
	for cu in cat["customers"]:
		if cu["from"] == "start":
			pool.append(cu)
			total += float(w[cu["frequency"]])
	var x := rng.randf() * total
	var cu: Dictionary = pool[-1]
	for c in pool:
		x -= float(w[c["frequency"]])
		if x <= 0.0:
			cu = c
			break
	var likes := []
	for pid in cu["likes"]:
		if tier_in_stock(pid, cu["tiers"]) != "":
			likes.append(pid)
	var qty := 1
	if cu["id"] == "party":
		qty = rng.randi_range(int(bal["party_qty"][0]), int(bal["party_qty"][1]))
	var res := {"type": cu["id"], "name": cu["name"], "tiers": cu["tiers"], "qty": qty, "ok": not likes.is_empty()}
	if likes.is_empty():
		var any_tier := false  # da, aber zu ranzig?
		for pid in cu["likes"]:
			for t in ["ranzig", "okay", "premium"]:
				if count(pid, t) > 0:
					any_tier = true
		res["want"] = cu["likes"][rng.randi() % cu["likes"].size()]
		res["reason"] = "tier" if any_tier else "empty"
	else:
		res["want"] = likes[rng.randi() % likes.size()]
	return res

func patience_sec(type: String) -> float:
	var p := float(bal["patience_sec"])
	return p * float(bal["patience_factor"].get(type, 1.0))

func customer_interval_min() -> float:
	return 60.0 / float(bal["customers_per_hour"])

func advance(game_minutes: float) -> void:
	minutes += game_minutes

func is_closed() -> bool:
	return minutes >= float(bal["day_hours"]) * 60.0

func clock_text() -> String:
	var m := int(minutes) + int(bal["day_start_hour"]) * 60
	return "%02d:%02d" % [m / 60, m % 60]

func product_name(pid: String) -> String:
	return String(product(pid)["name"])
