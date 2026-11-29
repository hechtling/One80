"""Backen von Texturen, glTF-Export und Vorschaubilder."""
import bpy


def export_glb(obj, path: str) -> None:
    """Exportiert obj samt Kindern als .glb (Y oben)."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in [obj, *obj.children_recursive]:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True)
