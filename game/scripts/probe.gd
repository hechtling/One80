extends Node3D
## Grafik-Probe: Parkplatz, Karre, Stand, Licht, Spieler, Anzeige. Ware laut data/probe_layout.json.

const LAYOUT := "res://data/probe_layout.json"
const WARM := Color(1.0, 0.72, 0.42)

var env_nodes := {}

func _ready() -> void:
	var layout := _load_layout()
	for n in ["lot", "car", "stand"]:
		var inst: Node3D = load("res://assets/env/%s.glb" % n).instantiate()
		inst.name = n
		add_child(inst)
		env_nodes[n] = inst
	_style_puddles(env_nodes["lot"])
	_ground_collision()
	_lights(env_nodes["lot"])
	_environment()
	_reflections()
	ProbeBuilder.build(self, _goods(layout), env_nodes["stand"])
	_setup_hud(layout)

## Ueberschreibbar (stand.gd): Layout laden, Ware liefern, Anzeige einrichten.
func _load_layout() -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string(LAYOUT))

func _goods(layout: Dictionary) -> Array:
	return layout["goods"]

func _setup_hud(layout: Dictionary) -> void:
	$HUD.setup(layout)

func _style_puddles(lot: Node) -> void:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.06, 0.06, 0.08)
	m.roughness = 0.02
	m.metallic = 0.2
	m.metallic_specular = 1.0
	for mi in lot.find_children("puddle*", "MeshInstance3D", true, false):
		mi.material_override = m

func _ground_collision() -> void:
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = WorldBoundaryShape3D.new()
	body.add_child(shape)
	add_child(body)

func _lights(lot: Node) -> void:
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-9, -120, 0)
	sun.light_color = Color(1.0, 0.55, 0.35)
	sun.light_energy = 0.22
	sun.shadow_enabled = true
	add_child(sun)
	var anchor: Node3D = lot.find_child("light_street", true, false)
	var spot := SpotLight3D.new()
	spot.light_color = WARM
	spot.light_energy = 9.0
	spot.spot_range = 12.0
	spot.spot_angle = 62.0
	spot.spot_attenuation = 0.6
	spot.shadow_enabled = true
	add_child(spot)
	spot.global_position = anchor.global_position
	spot.rotation_degrees = Vector3(-90, 0, 0)
	var glow := OmniLight3D.new()
	glow.light_color = WARM
	glow.light_energy = 0.8
	glow.omni_range = 7.0
	add_child(glow)
	glow.global_position = anchor.global_position + Vector3(0, -0.4, 0)
	# Gluehbirne am Kabel im Kofferraum
	var bulb_pos := Vector3(-1.75, 1.45, 0.0)
	var bulb := OmniLight3D.new()
	bulb.light_color = Color(1.0, 0.78, 0.5)
	bulb.light_energy = 2.2
	bulb.omni_range = 3.5
	bulb.shadow_enabled = true
	add_child(bulb)
	bulb.position = bulb_pos
	var glass := MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = 0.035
	sm.height = 0.08
	glass.mesh = sm
	var em := StandardMaterial3D.new()
	em.emission_enabled = true
	em.emission = Color(1.0, 0.8, 0.5)
	em.emission_energy_multiplier = 6.0
	em.albedo_color = Color(1.0, 0.9, 0.7)
	glass.material_override = em
	glass.position = bulb_pos
	add_child(glass)
	var cable := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 0.006
	cm.bottom_radius = 0.006
	cm.height = 0.5
	cable.mesh = cm
	var cmat := StandardMaterial3D.new()
	cmat.albedo_color = Color(0.08, 0.08, 0.08)
	cable.material_override = cmat
	cable.position = bulb_pos + Vector3(0.05, 0.27, 0)
	cable.rotation_degrees = Vector3(0, 0, 12)
	add_child(cable)

func _reflections() -> void:
	## Spiegelungen fuer Pfuetzen, Chrom und Glas: eine Sonde ueber dem Spielbereich.
	var probe := ReflectionProbe.new()
	probe.size = Vector3(13, 6, 9)
	probe.position = Vector3(-1.5, 2.5, 0)
	probe.origin_offset = Vector3(0, -1.6, 0)
	probe.box_projection = true
	probe.enable_shadows = true
	probe.update_mode = ReflectionProbe.UPDATE_ONCE
	probe.intensity = 1.0
	add_child(probe)

func _environment() -> void:
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = Color(0.09, 0.08, 0.22)
	sky_mat.sky_horizon_color = Color(0.85, 0.45, 0.35)
	sky_mat.ground_horizon_color = Color(0.3, 0.2, 0.2)
	sky_mat.ground_bottom_color = Color(0.05, 0.05, 0.06)
	sky_mat.sun_angle_max = 20.0
	var sky := Sky.new()
	sky.sky_material = sky_mat
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.ambient_light_energy = 0.7
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.1
	env.ssao_enabled = true
	env.ssao_radius = 0.8
	env.ssao_intensity = 1.6
	env.ssr_enabled = true
	env.ssr_max_steps = 96
	env.glow_enabled = true
	env.glow_intensity = 0.6
	env.glow_bloom = 0.08
	env.fog_enabled = true
	env.fog_light_color = Color(0.35, 0.28, 0.4)
	env.fog_density = 0.012
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.0
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
