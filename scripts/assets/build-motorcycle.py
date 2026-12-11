"""Original road motorcycle with separate steer, wheel and kickstand pivots.
Run blender -b -t 1 -P scripts/assets/build-motorcycle.py -- src/assets/motorcycle.glb
"""
import math
import sys

import bpy
from mathutils import Vector

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
def position(p):
    return Vector((p[0], -p[2], p[1]))

def finish(name,paint,bevel=0):
    item=bpy.context.object
    item.name=name
    item.data.materials.append(paint)
    for face in item.data.polygons:
        face.use_smooth=True
    if bevel:
        modifier=item.modifiers.new("rounded edges","BEVEL")
        modifier.width=bevel
        modifier.segments=2
        bpy.ops.object.modifier_apply(modifier=modifier.name)
        normal=item.modifiers.new("weighted normals","WEIGHTED_NORMAL")
        bpy.ops.object.modifier_apply(modifier=normal.name)
    return item

def mat(name,color,metal,rough):
    material=bpy.data.materials.new(name)
    material.use_nodes=True
    node=material.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value=(*color,1)
    node.inputs["Metallic"].default_value=metal
    node.inputs["Roughness"].default_value=rough
    return material

def pivot(name,point,parent=None):
    item=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(item)
    item.location=position(point)
    own(item,parent)
    return item

def own(item,parent):
    if parent:
        bpy.context.view_layer.update()
        world=item.matrix_world.copy()
        item.parent=parent
        item.matrix_world=world
    return item

paint=mat("Enamel",(.095,.28,.235),.29,.30)
seat=mat("Saddle leather",(.083,.053,.032),0,.88)
steel=mat("Brushed aluminium",(.51,.51,.47),.71,.35)
chrome=mat("Bright steel",(.64,.63,.55),.85,.24)
rubber=mat("Tire rubber",(.026,.028,.026),0,.92)
black=mat("Engine coating",(.049,.052,.049),.29,.62)
ivory=mat("Fuel pinstripe",(.68,.56,.32),.28,.45)
glass=mat("Headlamp",(.94,.78,.49),.23,.15)
red=mat("Tail lens",(.53,.052,.019),.16,.26)
amber=mat("Indicators",(.79,.31,.047),.16,.30)

def block(name,point,dimensions,material,parent,bevel=.015):
    bpy.ops.mesh.primitive_cube_add(size=1,location=position(point))
    item=bpy.context.object
    item.dimensions=(dimensions[0],dimensions[2],dimensions[1])
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return own(finish(name,material,bevel),parent)
def ellipsoid(name,point,dimensions,material,parent):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,location=position(point))
    bpy.context.object.scale=(dimensions[0],dimensions[2],dimensions[1])
    return own(finish(name,material),parent)
def line(name,a,b,radius,material,parent,vertices=16,radius_end=None):
    a,b=position(a),position(b)
    d=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=vertices,radius1=radius,radius2=radius if radius_end is None else radius_end,
                                    depth=d.length,location=(a+b)/2)
    bpy.context.object.rotation_mode="QUATERNION"
    bpy.context.object.rotation_quaternion=d.to_track_quat("Z","Y")
    return own(finish(name,material),parent)
def mesh(name,coords,faces,material,parent):
    geo=bpy.data.meshes.new(name)
    geo.from_pydata([position(v) for v in coords],[],faces)
    obj=bpy.data.objects.new(name,geo)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(material)
    for p in geo.polygons:
        p.use_smooth=True
    return own(obj,parent)
def loft(name,sections,material,parent):
    n=20
    coords=[(math.cos(a)*width,y+math.sin(a)*height,z) for z,y,width,height in sections
            for a in (i*math.tau/n for i in range(n))]
    faces=[tuple(reversed(range(n)))]
    for i in range(len(sections)-1):
        faces += [(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for j in range(n)]
    faces.append(tuple(range(len(coords)-n,len(coords))))
    return mesh(name,coords,faces,material,parent)
def fender(name,a,b,parent):
    coords=[]
    for i in range(19):
        angle=a+(b-a)*i/18
        for j in range(7):
            t=(j-3)/3
            rad=.369-.019*t*t
            coords.append((.087*t,.33+math.cos(angle)*rad,math.sin(angle)*rad))
    faces=[(i*7+j,(i+1)*7+j,(i+1)*7+j+1,i*7+j+1) for i in range(18) for j in range(6)]
    return mesh(name,coords,faces,paint,parent)

root=pivot("Motorcycle",(0,0,0))
chassis=pivot("Chassis",(0,0,0),root)
rear=pivot("RearWheel",(0,.33,-.76),chassis)
steer=pivot("Steering",(0,.70,.53),chassis)
front=pivot("FrontWheel",(0,.33,.77),steer)
stand=pivot("Kickstand",(-.14,.34,-.27),chassis)
bar=pivot("Handlebar",(0,1.16,.34),steer)

def wheel(parent,z):
    center=(0,.33,z)
    coords=[]
    profile=[(-.056,.273),(-.074,.294),(-.066,.317),(-.037,.333),(.037,.333),(.066,.317),(.074,.294),(.056,.273)]
    for x,r in profile:
        for j in range(48):
            angle=j*math.tau/48
            coords.append((x,center[1]+r*math.cos(angle),z+r*math.sin(angle)))
    faces=[(i*48+j,((i+1)%8)*48+j,((i+1)%8)*48+(j+1)%48,i*48+(j+1)%48) for i in range(8) for j in range(48)]
    mesh("Touring tire",coords,faces,rubber,parent)
    line("Hub",(-.084,.33,z),(.084,.33,z),.041,steel,parent)
    for j in range(24):
        a=j*math.tau/24
        line("Tension spoke",(.039*(-1)**j,.33+math.cos(a)*.024,z+math.sin(a)*.024),
             (.008*(-1)**j,.33+.278*math.cos(a+.12),z+.278*math.sin(a+.12)),.004,chrome,parent,6)
    line("Brake rotor",(.082,.33,z),(.095,.33,z),.108,steel,parent,36)
    line("Rotor center",(.095,.33,z),(.101,.33,z),.063,black,parent,18)

wheel(rear,-.76)
wheel(front,.77)
frontFender=pivot("Front fender fixture",(0,0,.77),steer)
rearFender=pivot("Rear fender fixture",(0,0,-.76),chassis)
for parent,part in [(frontFender,fender("Front fender",-.91,1.18,None)),
                    (rearFender,fender("Rear fender",-1.18,.96,None))]:
    part.parent=parent
    part.location=(0,0,0)

loft("Pressed fuel tank",[(-.26,.80,.09,.055),(-.12,.838,.183,.13),(.09,.855,.205,.155),
                           (.31,.859,.178,.14),(.45,.827,.08,.078)],paint,chassis)
loft("Stitched seat",[(-.80,.843,.065,.035),(-.63,.847,.152,.055),(-.37,.843,.165,.050),
                      (-.24,.848,.138,.052),(-.14,.865,.054,.044)],seat,chassis)
loft("Tail cowl",[(-.91,.758,.083,.050),(-.70,.765,.13,.066),(-.49,.757,.13,.067)],paint,chassis)
line("Fuel cap",(0,.993,.15),(0,1.013,.15),.048,steel,chassis,24)
for side in [-1,1]:
    x=side*.102
    line("Front frame rail",(x,.75,.46),(x,.29,.15),.025,black,chassis)
    line("Lower frame rail",(x,.29,.15),(x,.31,-.43),.025,black,chassis)
    line("Seat stay",(x,.31,-.43),(x,.80,-.63),.025,black,chassis)
    line("Swingarm",(x,.36,-.24),(x,.337,-.76),.026,steel,chassis,radius_end=.019)
    line("Rear shock",(x,.34,-.71),(x,.73,-.47),.031,steel,chassis)
    line("Shock spring",(x,.48,-.63),(x,.66,-.51),.038,black,chassis)
    line("Header",(x,.49,.19),(x,.31,.30),.024,chrome,chassis)
    line("Header return",(x,.31,.30),(side*.149,.30,-.38),.025,chrome,chassis)
    line("Silencer",(side*.154,.30,-.36),(side*.167,.38,-.89),.041,steel,chassis,radius_end=.034)
    line("Passenger peg",(side*.10,.36,-.27),(side*.258,.36,-.27),.022,black,chassis)
    line("Outer front fork",(x,.34,.77),(x,.68,.62),.028,chrome,steer)
    line("Upper front fork",(x,.61,.65),(x,1.0,.49),.034,steel,steer)
    line("Bar bend",(0,1.03,.47),(side*.19,1.16,.43),.016,chrome,steer)
    line("Grip",(side*.19,1.16,.43),(side*.355,1.16,.34),.024,black,steer)
    line("Brake lever",(side*.26,1.16,.435),(side*.38,1.155,.405),.008,steel,steer)
    line("Mirror stem",(side*.21,1.16,.43),(side*.35,1.37,.52),.012,steel,steer)
    ellipsoid("Mirror housing",(side*.368,1.38,.525),(.077,.047,.028),black,steer)
    ellipsoid("Mirror face",(side*.369,1.38,.504),(.058,.035,.008),steel,steer)
    line("Signal stem",(side*.06,.76,-.88),(side*.25,.76,-.89),.011,black,chassis)
    lamp=ellipsoid("Indicator.L" if side>0 else "Indicator.R",(side*.26,.76,-.90),(.038,.025,.022),amber,chassis)
    line("Tank trim",(side*.192,.855,.04),(side*.143,.856,.29),.009,ivory,chassis)
for y in [.48,.525,.57,.615,.66]:
    block("Cooling fin",(0,y,.015),(.287,.018,.272),steel,chassis,.007)
block("Crankcase",(0,.395,-.045),(.33,.15,.36),steel,chassis,.046)
block("Engine block",(0,.555,.01),(.223,.19,.21),black,chassis,.03)
ellipsoid("Headlight housing",(0,.934,.58),(.114,.108,.12),black,steer)
line("Headlight bezel",(0,.937,.656),(0,.937,.687),.103,chrome,steer,32)
line("Headlight.glass",(0,.937,.688),(0,.937,.695),.088,glass,steer,32)
line("Speed gauge",(0,1.062,.444),(0,1.093,.435),.064,black,steer,24)
line("Gauge face",(0,1.093,.435),(0,1.096,.435),.054,glass,steer,24)
block("Brake.lens",(0,.791,-.908),(.167,.069,.047),red,chassis,.017)
line("Kickstand leg",(-.14,.34,-.27),(-.28,.03,-.20),.016,steel,stand)
block("Stand pad",(-.284,.025,-.20),(.066,.023,.055),black,stand,.008)

# Combine meshes by parent and material while preserving moving pivots and lights.
for parent in (chassis,rear,front,steer,stand,frontFender,rearFender):
    sets={}
    for item in list(parent.children):
        if item.type!="MESH" or item.name.startswith(("Indicator.","Headlight.glass","Brake.lens")):
            continue
        sets.setdefault(item.data.materials[0].name,[]).append(item)
    for name,items in sets.items():
        if len(items)>1:
            bpy.ops.object.select_all(action="DESELECT")
            for item in items:
                item.select_set(True)
            bpy.context.view_layer.objects.active=items[0]
            bpy.ops.object.join()
            bpy.context.object.name=parent.name+" "+name

bpy.ops.export_scene.gltf(filepath=sys.argv[-1],export_format="GLB",export_apply=True)
