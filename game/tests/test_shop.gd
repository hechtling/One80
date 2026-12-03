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

func test_start_stock_costs_start_cash() -> void:
	var s := Shop.from_files(1)
	s.buy_start_stock("grinder", "ranzig", 2)
	check(is_equal_approx(s.cash, 50.0 - 3.0), "Kasse %.2f" % s.cash)
