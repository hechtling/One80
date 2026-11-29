extends TestBase

func test_runner_alive() -> void:
	check(true, "runner")

func test_shot_tour_script_loads() -> void:
	check(load("res://scripts/shot_tour.gd") != null, "shot_tour.gd fehlt")
