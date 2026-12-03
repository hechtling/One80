extends TestBase
## Verkaufslogik ohne Grafik.

func _shop() -> Shop:
	var s := Shop.from_files(7)
	s.cash = 0.0
	return s

func test_sell_moves_stock_and_cash() -> void:
	var s := _shop()
	s.add_stock("papers", "ranzig", 2)
	check(is_equal_approx(s.sell("papers", "ranzig"), 1.0), "Preis Papers")
	check(s.count("papers", "ranzig") == 1 and s.sales == 1 and is_equal_approx(s.cash, 1.0), "Bestand/Kasse")
	s.sell("papers", "ranzig")
	check(s.sell("papers", "ranzig") == 0.0 and s.sales == 2, "leerer Stapel verkauft")

func test_customers_want_what_is_there() -> void:
	var s := _shop()
	s.add_stock("papers", "ranzig", 99)
	var ok := 0
	for i in 300:
		var c := s.roll_customer()
		if c["ok"]:
			ok += 1
			check(c["want"] == "papers" and "ranzig" in c["tiers"], "will was anderes: %s" % c)
		else:
			check(c["reason"] in ["tier", "empty"], "Grund fehlt")
		check(c["qty"] >= 1, "Menge")
	check(ok > 100, "zu wenige zufrieden: %d" % ok)

func test_hippie_refuses_ranzig() -> void:
	var s := _shop()
	s.add_stock("grinder", "ranzig", 5)
	for i in 400:
		var c := s.roll_customer()
		if c["type"] == "hippie":
			check(not c["ok"] and c["reason"] == "tier", "Hippie kauft Ramsch")

func test_clock_and_closing() -> void:
	var s := _shop()
	check(s.clock_text() == "10:00", "Start " + s.clock_text())
	s.advance(90.5)
	check(s.clock_text() == "11:30", "Uhr " + s.clock_text())
	check(not s.is_closed(), "zu frueh zu")
	s.advance(400)
	check(s.is_closed(), "nicht zu")

func test_trip_buys_into_trunk() -> void:
	var s := Shop.from_files(1)
	check(s.offers().size() == 4, "nur Ramsch am Anfang: %s" % [s.offers()])
	check(s.buy_trip({"grinder:ranzig": 2}) == "" and s.opened, "Fahrt")
	check(is_equal_approx(s.cash, 50.0 - 3.0 - 2.0), "Kasse %.2f" % s.cash)
	check(s.trunk["grinder:ranzig"] == 2 and s.minutes == 0.0, "Kofferraum/Zeit")
	check(s.to_table("grinder:ranzig", 5) == 2 and s.count("grinder", "ranzig") == 2 and s.trunk.is_empty(), "auf den Tisch")
	check(s.buy_trip({}) == "" and is_equal_approx(s.minutes, 60.0), "Fahrt kostet Zeit")
	s.advance(999)
	s.buy_trip({})
	check(s.day == 1, "Fahrt nach Feierabend startet keinen neuen Tag")

func test_day_report() -> void:
	var s := Shop.from_files(1)
	s.buy_trip({"papers:ranzig": 10})
	s.to_table("papers:ranzig", 10)
	s.sell("papers", "ranzig")
	s.sell("papers", "ranzig")
	s.note_missed()
	var r := s.day_report(40.0)
	check(r["sales"] == 2 and r["missed"] == 1 and r["best"] == "papers", "Zahlen %s" % [r])
	check(is_equal_approx(r["profit"], r["revenue"] - r["goods"] - r["fuel"]) and r["fuel"] > 0.0, "Ergebnis")
	check(r["mood"] == "loss", "Spruch-Kategorie " + r["mood"])
	s.advance(999)
	s.end_day()
	check(s.day == 2 and s.minutes == 0.0 and s.today["sales"] == 0 and s.day_report(40.0)["mood"] == "zero", "neuer Tag")

func test_trip_limits() -> void:
	var s := Shop.from_files(1)
	check(s.cart_error({"papers:ranzig": 61}) != "", "Kofferraum ueberladen")
	check(s.cart_error({"grinder:ranzig": 33}) != "", "zu teuer")
	check(s.buy_trip({"grinder:ranzig": 99}) != "" and s.trunk.is_empty(), "trotzdem gekauft")
