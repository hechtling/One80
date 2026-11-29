def test_cube_exports_glb(tmp_path):
    import bpy
    from pipeline.bake import export_glb
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.mesh.primitive_cube_add()
    out = tmp_path / "c.glb"
    export_glb(bpy.context.active_object, str(out))
    assert out.exists() and out.stat().st_size > 500
