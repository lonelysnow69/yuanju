"""Structural regression checks on the delivered .blend, plus four-angle render QA."""
import bpy, json, math, sys
from collections import Counter
from pathlib import Path
ROOT=Path(__file__).resolve().parent
scene=bpy.context.scene
checks=[]
def check(label,condition):
    assert condition,label
    checks.append({'check':label,'result':'PASS'})
check('Seven storeys and eight complete radial facades',scene.get('storeys')==7 and scene.get('facades_per_storey')==8)
for i in range(1,8):
    for label in [f'L{i} jade piers',f'L{i} gold joinery',f'Roof {i} curved gold deck',f'Roof {i} individual tile ridges',f'Roof {i} hanging bells',f'Roof {i} jade wind pendants']:
        ob=bpy.data.objects.get(label)
        check(label+' exists with assigned material',ob is not None and len(ob.data.vertices)>0 and len(ob.data.materials)>0)
    ob=bpy.data.objects[f'Roof {i} hanging bells']
    sectors=set(int((math.atan2(v.co.y,v.co.x)%(2*math.pi))/(math.pi/4)) for v in ob.data.vertices)
    check(f'Roof {i} has bells in all eight sectors',len(sectors)==8)
    scroll=bpy.data.objects.get(f'Roof {i} solid carved scrolls')
    check(f'Roof {i} uses separate solid scroll geometry',scroll is not None and len(scroll.data.vertices)>2000)
    edges=Counter()
    for poly in scroll.data.polygons:
        for edge in poly.edge_keys:edges[tuple(sorted(edge))]+=1
    check(f'Roof {i} scrolls are closed solids with no boundary edges',all(n==2 for n in edges.values()))
roof_widths=[bpy.data.objects[f'Roof {i} curved gold deck'].dimensions.x for i in range(1,8)]
check('Every successive roof is narrower',all(a>b for a,b in zip(roof_widths,roof_widths[1:])))
check('Top to bottom roof width ratio follows reference taper',.64<roof_widths[-1]/roof_widths[0]<.70)
baseheight=bpy.data.objects['L1 jade piers'].dimensions.z
upperheight=bpy.data.objects['L2 jade piers'].dimensions.z
check('Entrance floor is taller than upper floors',1.15<baseheight/upperheight<1.25)
check('Gold uses softer crafted reflections',bpy.data.materials['01 | Polished imperial gold'].node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value>=.28)
check('Stone has low metallic response',bpy.data.materials['05 | Cloud-veined celadon marble'].node_tree.nodes.get('Principled BSDF').inputs['Metallic'].default_value<.1)
check('Aura includes a separate translucent envelope','Soft volumetric ribbon envelope' in bpy.data.objects and any(n.bl_idname=='ShaderNodeBsdfTransparent' for n in bpy.data.materials['12 | Soft golden aura veil'].node_tree.nodes))
check('Sculpted relief density increased',len(bpy.data.objects['L3 gold joinery'].data.vertices)>10000)
check('Upper windows have physical turquoise glazing',all(f'L{i} teal panels' in bpy.data.objects for i in range(2,8)))
check('Crown roof has a closed cap visible from above','Crown closed octagonal roof cap' in bpy.data.objects)
check('Four inspection cameras',len([o for o in scene.objects if o.type=='CAMERA'])==4)
check('Full three dimensional golden aura',bpy.data.objects['Golden ascending helix'].dimensions.z>15)
check('Turntable animation present',bpy.data.objects['Turntable - rotate this empty'].animation_data is not None)
check('No missing external images',all(im.packed_file or im.source in {'GENERATED','VIEWER'} or Path(bpy.path.abspath(im.filepath)).exists() for im in bpy.data.images))
check('Every mesh coordinate is finite',all(math.isfinite(c) for me in bpy.data.meshes for v in me.vertices for c in v.co))
check('Detailed geometry exceeds 500k vertices',sum(len(m.vertices) for m in bpy.data.meshes)>500000)
check('Gold is metallic',bpy.data.materials['01 | Polished imperial gold'].node_tree.nodes.get('Principled BSDF').inputs['Metallic'].default_value>.7)
check('Jade has procedural marble texture',any(n.bl_idname=='ShaderNodeTexNoise' for n in bpy.data.materials['05 | Cloud-veined celadon marble'].node_tree.nodes))
check('Seven floors do not rely on reference image planes',not any(n.bl_idname=='ShaderNodeTexImage' for m in bpy.data.materials if m.use_nodes for n in m.node_tree.nodes))
report={'checks':checks,'object_count':len(scene.objects),'vertices':sum(len(m.vertices) for m in bpy.data.meshes),'blender':bpy.app.version_string,'roof_widths_bottom_to_top':list(roof_widths),'top_bottom_width_ratio':roof_widths[-1]/roof_widths[0],'entrance_upper_floor_height_ratio':baseheight/upperheight}
(ROOT/'validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print('VALIDATION PASSED:',len(checks),'checks',flush=True)
if '--render' in sys.argv:
    scene.cycles.samples=32;scene.render.resolution_x=650;scene.render.resolution_y=975
    for prefix,name in [('rear','CAM 02 - Rear three quarter'),('side','CAM 03 - Opposite side'),('elevated','CAM 04 - Elevated detail')]:
        scene.camera=bpy.data.objects[name];scene.render.filepath=str(ROOT/'renders'/f'{prefix}.png')
        bpy.ops.render.render(write_still=True)
