"""Prozedurale Abnutzung als Blender-Material: Kantenabrieb, Schmutz in Ecken, Flecken, Verblassen, Rost.

Das Material wird danach mit bake.bake_textures in Bildtexturen gebrannt.
"""
import bpy
from . import palette


def _n(nt, kind, loc, **inputs):
    node = nt.nodes.new(kind)
    node.location = loc
    for k, v in inputs.items():
        node.inputs[k].default_value = v
    return node


def _mix(nt, a_socket, b_color, fac_socket, loc):
    m = nt.nodes.new("ShaderNodeMix")
    m.data_type = "RGBA"
    m.location = loc
    nt.links.new(fac_socket, m.inputs[0])
    nt.links.new(a_socket, m.inputs[6])
    if isinstance(b_color, tuple):
        m.inputs[7].default_value = b_color
    else:
        nt.links.new(b_color, m.inputs[7])
    return m.outputs[2]


def _scaled(nt, sock, amount, loc):
    m = nt.nodes.new("ShaderNodeMath")
    m.operation = "MULTIPLY"
    m.location = loc
    m.use_clamp = True
    nt.links.new(sock, m.inputs[0])
    m.inputs[1].default_value = amount
    return m.outputs[0]


def _ramp(nt, sock, lo, hi, loc):
    r = nt.nodes.new("ShaderNodeMapRange")
    r.location = loc
    r.clamp = True
    nt.links.new(sock, r.inputs[0])
    r.inputs[1].default_value = lo
    r.inputs[2].default_value = hi
    return r.outputs[0]


_NOISE_SCALE = [1.0]


def _noise(nt, scale, detail, seed, loc, coord=None):
    scale = scale * _NOISE_SCALE[0]
    t = nt.nodes.new("ShaderNodeTexNoise")
    t.location = loc
    t.inputs["Scale"].default_value = scale
    t.inputs["Detail"].default_value = detail
    t.noise_dimensions = "4D"
    t.inputs["W"].default_value = seed * 1.37
    if coord is not None:
        nt.links.new(coord, t.inputs["Vector"])
    return t.outputs["Fac"]


def material(name: str, base, *, edge_wear: float, grime: float, stains: float, fade: float,
             rust: float = 0.0, seed: int = 0, roughness: float = 0.6, metallic: float = 0.0,
             base_image=None, wear_color: str = "cream", edge_radius: float = 0.05, noise_scale: float = 1.0):
    """Baut das prozedurale Material. base = Palettenname oder Bild-Socket-Lieferant (base_image)."""
    _NOISE_SCALE[0] = noise_scale
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    coord = nt.nodes.new("ShaderNodeTexCoord").outputs["Object"]

    if base_image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = base_image
        tex.location = (-1400, 300)
        uv = nt.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "label"
        nt.links.new(uv.outputs[0], tex.inputs[0])
        col = tex.outputs["Color"]
    else:
        rgb = nt.nodes.new("ShaderNodeRGB")
        rgb.outputs[0].default_value = palette.linear(base)
        col = rgb.outputs[0]

    rough = None
    # Verblassen: Richtung Grau-Creme, fleckig
    if fade > 0:
        f = _scaled(nt, _ramp(nt, _noise(nt, 3, 2, seed, (-1200, 0), coord), 0.3, 0.7, (-1000, 0)), fade, (-900, 0))
        hs = nt.nodes.new("ShaderNodeHueSaturation")
        hs.inputs["Saturation"].default_value = 0.55
        hs.inputs["Value"].default_value = 1.15
        nt.links.new(col, hs.inputs["Color"])
        col = _mix(nt, col, hs.outputs[0], f, (-700, 200))
    # Rost: fleckig, dunkel-orange
    if rust > 0:
        rn = _ramp(nt, _noise(nt, 5, 10, seed + 11, (-1200, -200), coord), 0.7 - rust * 0.2, 0.74 - rust * 0.2, (-1000, -200))
        col = _mix(nt, col, palette.linear("rust"), rn, (-500, 200))
    # Flecken: dunkelbraune Kleckse
    if stains > 0:
        sn = _ramp(nt, _noise(nt, 9, 3, seed + 5, (-1200, -400), coord), 0.62, 0.66, (-1000, -400))
        col = _mix(nt, col, palette.linear("grime"), _scaled(nt, sn, stains, (-900, -400)), (-300, 200))
    # Schmutz in Ecken: Ambient Occlusion
    if grime > 0:
        ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
        ao.location = (-1200, -600)
        ao.inputs["Distance"].default_value = 0.15
        inv = nt.nodes.new("ShaderNodeMath")
        inv.operation = "SUBTRACT"
        inv.inputs[0].default_value = 1.0
        nt.links.new(ao.outputs["AO"], inv.inputs[1])
        g = _scaled(nt, _ramp(nt, inv.outputs[0], 0.05, 0.5, (-1000, -600)), grime, (-900, -600))
        dirt = _noise(nt, 20, 6, seed + 2, (-1200, -750), coord)
        g2 = nt.nodes.new("ShaderNodeMath"); g2.operation = "MULTIPLY"; g2.use_clamp = True
        nt.links.new(g, g2.inputs[0]); nt.links.new(dirt, g2.inputs[1]); g2.inputs[1].default_value = 1
        g3 = _scaled(nt, g2.outputs[0], 2.0, (-800, -650))
        col = _mix(nt, col, palette.linear("grime"), g3, (-100, 200))
    # Kantenabrieb: Bevel-Normal vs. Geometrie-Normal
    if edge_wear > 0:
        bev = nt.nodes.new("ShaderNodeBevel")
        bev.location = (-1200, -900)
        bev.samples = 16
        bev.inputs["Radius"].default_value = edge_radius
        geo = nt.nodes.new("ShaderNodeNewGeometry")
        dot = nt.nodes.new("ShaderNodeVectorMath"); dot.operation = "DOT_PRODUCT"
        nt.links.new(bev.outputs[0], dot.inputs[0]); nt.links.new(geo.outputs["Normal"], dot.inputs[1])
        inv = nt.nodes.new("ShaderNodeMath"); inv.operation = "SUBTRACT"; inv.inputs[0].default_value = 1.0
        nt.links.new(dot.outputs["Value"], inv.inputs[1])
        edge = _ramp(nt, inv.outputs[0], 0.003, 0.03, (-900, -900))
        brk = _noise(nt, 40, 4, seed + 9, (-1200, -1050), coord)
        e2 = nt.nodes.new("ShaderNodeMath"); e2.operation = "MULTIPLY"; e2.use_clamp = True
        nt.links.new(edge, e2.inputs[0]); nt.links.new(brk, e2.inputs[1])
        e3 = _scaled(nt, _ramp(nt, e2.outputs[0], 0.2, 0.35, (-700, -900)), edge_wear * 1.5, (-600, -900))
        col = _mix(nt, col, palette.linear(wear_color), e3, (100, 200))
        rough = e3
    nt.links.new(col, bsdf.inputs["Base Color"])
    # Rauheit: Grundwert, an Abrieb etwas glatter
    rv = nt.nodes.new("ShaderNodeValue"); rv.outputs[0].default_value = roughness
    rsock = rv.outputs[0]
    if rough is not None:
        rm = nt.nodes.new("ShaderNodeMapRange"); rm.clamp = True
        nt.links.new(rough, rm.inputs[0])
        rm.inputs[3].default_value = roughness
        rm.inputs[4].default_value = max(roughness - 0.25, 0.1)
        rsock = rm.outputs[0]
    nt.links.new(rsock, bsdf.inputs["Roughness"])
    bsdf.inputs["Metallic"].default_value = metallic
    # Feine Unebenheit fuer die Normal-Map
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.15 + 0.3 * (grime + rust + stains) / 3
    bump.inputs["Distance"].default_value = 0.002
    nt.links.new(_noise(nt, 60, 6, seed + 4, (-400, -1200), coord), bump.inputs["Height"])
    nt.links.new(bump.outputs[0], bsdf.inputs["Normal"])
    return mat


def apply(obj, base: str, *, edge_wear: float, grime: float, stains: float, fade: float,
          rust: float = 0.0, seed: int, label: str | None = None, **kw) -> None:
    """Weist obj ein prozedurales Abnutzungs-Material zu (alle Faces)."""
    img = bpy.data.images.load(label, check_existing=True) if label else None
    size = max(obj.dimensions) if max(obj.dimensions) > 0 else 1.0
    kw.setdefault("noise_scale", min(1.0, 0.4 / size))  # grosse Objekte: groebere Flecken statt "Granit"
    mat = material(f"{obj.name}_wear", base, edge_wear=edge_wear, grime=grime, stains=stains,
                   fade=fade, rust=rust, seed=seed, base_image=img, **kw)
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def tiled(obj, png: str, repeat: tuple[float, float], roughness: float = 0.8, name: str | None = None) -> None:
    """Kachelnde Bildtextur ohne Backen (fuer grosse Flaechen): skaliert die 'label'-UVs um repeat."""
    uv = obj.data.uv_layers["label"]
    for d in uv.data:
        d.uv = (d.uv.x * repeat[0], d.uv.y * repeat[1])
    mat = bpy.data.materials.new(name or f"{obj.name}_tiled")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(png, check_existing=True)
    tex.extension = "REPEAT"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    obj.data.materials.clear()
    obj.data.materials.append(mat)
