extends SceneTree
## Mini-Testrunner: jede Methode test_* in den Testdateien wird ausgefuehrt.
## Aufruf: godot --headless --path game -s res://tests/run_tests.gd  (Exit 0 = gruen)

const SUITES := ["res://tests/test_core.gd", "res://tests/test_probe.gd", "res://tests/test_shop.gd", "res://tests/test_stand.gd"]

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var failed := 0
	var passed := 0
	for path in SUITES:
		var suite = load(path).new()
		suite.tree = self
		for m in suite.get_method_list():
			var n: String = m["name"]
			if not n.begins_with("test_"):
				continue
			suite.errors.clear()
			await suite.call(n)
			if suite.errors.is_empty():
				passed += 1
				print("PASS ", n)
			else:
				failed += 1
				print("FAIL ", n, ": ", "; ".join(suite.errors))
	print("RESULT %d passed, %d failed" % [passed, failed])
	quit(1 if failed > 0 else 0)
