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
var stock := {}  # "pid:tier" -> Stueck

static func from_files(seed := 0) -> Shop:
	var s := Shop.new()
	s.cat = JSON.parse_string(FileAccess.get_file_as_string(CATALOG))
	s.bal = JSON.parse_string(FileAccess.get_file_as_string(BALANCE))
	s.cash = float(s.cat["start"]["cash"])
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

## Kauft Startware vom Startgeld (Einkauf selbst kommt in Schritt 4).
func buy_start_stock(pid: String, tier: String, n: int) -> void:
	add_stock(pid, tier, n)
	cash -= n * price(pid, tier, "buy")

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
