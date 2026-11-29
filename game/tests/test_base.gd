extends RefCounted
class_name TestBase
var tree: SceneTree
var errors: Array[String] = []

func check(cond: bool, msg: String) -> void:
	if not cond:
		errors.append(msg)
