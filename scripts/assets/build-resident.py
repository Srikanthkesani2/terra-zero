"""Render-ready, clothed derivative of MakeHuman's CC0 body.

Run with Blender: blender -b -t 1 -P scripts/assets/build-resident.py -- INPUT.obj RIG.mhskel WEIGHTS.mhw OUTPUT.glb [RATIO]
See ASSETS.md for the pinned source URLs and license.
"""
import json
import math
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
obj_path, rig_path, weights_path, output = map(Path, args[:4])
raw, polygons, surfaces = [], [], []
group = ""
for line in obj_path.read_text().splitlines():
    fields = line.split()
    if not fields:
        continue
    if fields[0] == "v":
        raw.append(Vector(tuple(map(float, fields[1:4]))))
    elif fields[0] == "g":
        group = fields[1]
    elif fields[0] == "f" and group in {"body", "helper-l-eye", "helper-r-eye"}:
        polygons.append(tuple(int(item.split("/")[0]) - 1 for item in fields[1:]))
        surfaces.append(group)

rig = json.loads(rig_path.read_text())
original = json.loads(weights_path.read_text())["weights"]
scale = .107
floor = min(v.y for indexes, category in zip(polygons, surfaces) if category == "body" for v in (raw[i] for i in indexes))
def position(v):
    return Vector((v.x * scale, (v.y - floor) * scale, v.z * scale))

def head(name):
    ids = rig["joints"][rig["bones"][name]["head"]]
    return position(sum((raw[i] for i in ids), Vector()) / len(ids))

schema = [("hips", None, "spine05"), ("spine", "hips", "spine04"), ("head", "spine", "neck01")]
for side in ("L", "R"):
    for key, parent, original_bone in (
        ("arm", "spine", "upperarm01"), ("elbow", "arm", "lowerarm01"), ("hand", "elbow", "wrist"), ("fingers", "hand", "finger3-1"),
        ("leg", "hips", "upperleg01"), ("knee", "leg", "lowerleg01"), ("foot", "knee", "foot"),
    ):
        schema.append((f"{key}.{side}", f"{parent}.{side}" if parent not in {"spine","hips"} else parent, f"{original_bone}.{side}"))

def map_bone(name):
    basis, _, side = name.partition(".")
    for prefix, output_name in (
        ("upperarm","arm"), ("lowerarm","elbow"), ("wrist","hand"), ("finger1","hand"), ("finger","fingers"), ("metacarpal","hand"),
        ("upperleg","leg"), ("lowerleg","knee"), ("foot","foot"), ("toe","foot"),
    ):
        if basis.startswith(prefix) and side in {"L","R"}:
            return f"{output_name}.{side}"
    if basis.startswith(("neck","head","eye","jaw","tongue","orbicularis","levator","temporalis")):
        return "head"
    return "hips" if basis.startswith("pelvis") or basis in {"root","spine05"} else "spine"

bone_index = {name: i for i, (name, _, _) in enumerate(schema)}
weights = {}
for original_name, entries in original.items():
    i = bone_index[map_bone(original_name)]
    for index, weight in entries:
        weights.setdefault(index, {})
        weights[index][i] = weights[index].get(i, 0) + weight

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
used = sorted({i for face in polygons for i in face})
indexes = {value:key for key,value in enumerate(used)}
geometry = bpy.data.meshes.new("Field clothing")
geometry.from_pydata([position(raw[i]) for i in used], [], [[indexes[i] for i in face] for face in polygons])
body = bpy.data.objects.new("Resident", geometry)
bpy.context.collection.objects.link(body)
bpy.context.view_layer.objects.active = body
body.select_set(True)

# Named vertex groups let the collapse modifier interpolate the skin.
groups = [body.vertex_groups.new(name=name) for name, _, _ in schema]
for point, source_index in enumerate(used):
    values = weights.get(source_index, {2:1})
    for i, value in values.items():
        if value > 0:
            groups[i].add([point], value, "REPLACE")

palette = {
    "skin": (181,131,100), "shirt": (62,103,86), "pants": (71,82,91), "boots": (52,47,42),
    "belt": (71,54,44), "hat": (111,86,54), "eyes": (223,220,207), "iris": (46,49,41),
    "seam": (101,134,107)
}
for name in palette:
    geometry.materials.append(bpy.data.materials.new(name))
material_index = {name:i for i,name in enumerate(palette)}
for face in geometry.polygons:
    center = sum((geometry.vertices[i].co for i in face.vertices), Vector()) / len(face.vertices)
    x,y,z = abs(center.x), center.y, center.z
    if surfaces[face.index] != "body":
        key = "iris" if z>.147 else "eyes"
    elif y < .132:
        key = "boots"
    elif y < .975:
        key = "belt" if y > .943 else "pants"
    elif (y < 1.51 and .965 <= y and x < .26) or (x < .405 and y > 1.18 and x >= .20):
        key = "seam" if .026 < x < .041 and y > 1 and z > .125 else "shirt"
    else:
        key = "skin"
    face.material_index = material_index[key]

tri = body.modifiers.new("Triangulate", "TRIANGULATE")
reduce = body.modifiers.new("Realtime mesh", "DECIMATE")
reduce.ratio = float(args[4]) if len(args)>4 else .29
bpy.ops.object.modifier_apply(modifier=tri.name)
bpy.ops.object.modifier_apply(modifier=reduce.name)
geometry = body.data
geometry.calc_loop_triangles()

def linear(channel):
    value = channel / 255
    return value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4

vertices, normals, colors, joints, influences, triangles = [], [], [], [], [], []
unique = {}
def add_vertex(co, normal, paint, vertex_weights):
    index = len(vertices)
    vertices.append(tuple(co))
    normals.append(tuple(normal))
    colors.append(tuple(linear(c) for c in paint))
    top = sorted(vertex_weights, key=lambda item: -item[1])[:4]
    total = sum(w for _, w in top) or 1
    top.extend([(0,0)] * (4-len(top)))
    joints.append(tuple(i for i,_ in top))
    influences.append(tuple(w/total for _,w in top))
    return index

swatches = list(palette.values())
for triangle in geometry.loop_triangles:
    for i in triangle.vertices:
        key = (i, triangle.material_index)
        if key not in unique:
            v = geometry.vertices[i]
            color = swatches[triangle.material_index]
            d = .965 + .035 * math.sin(i * 1.324)
            co = v.co.copy()
            if triangle.material_index in (1,2,3) and v.co.y < 1.50:
                gap = {1:.008,2:.013,3:.013}[triangle.material_index]
                co += v.normal * gap
                co.y = max(0,co.y)
            unique[key] = add_vertex(co, v.normal, tuple(min(255,c*d) for c in color),
                                     [(g.group,g.weight) for g in v.groups] or [(0,1)])
        triangles.append(unique[key])

# Fabric work cap. The brim follows the head, including on the motorcycle.
def cap_ring(rx, rz, y, z, material, normal_y):
    result=[]
    for i in range(24):
        a = i * math.tau / 24
        normal = Vector((math.cos(a), normal_y, math.sin(a))).normalized()
        result.append(add_vertex((rx*math.cos(a),y,z+rz*math.sin(a)),normal,palette[material],[(2,1)]))
    return result

rings=[
    cap_ring(.092,.112,1.691,.019,"hat",.12),
    cap_ring(.096,.116,1.729,.019,"hat",.38),
    cap_ring(.076,.084,1.784,.012,"hat",1.3),
    cap_ring(.012,.014,1.800,.014,"hat",4),
]
for lower, upper in zip(rings,rings[1:]):
    for i in range(24):
        j=(i+1)%24
        triangles.extend([lower[i],upper[i],upper[j],lower[i],upper[j],lower[j]])
center=add_vertex((0,1.801,.014),(0,1,0),palette["hat"],[(2,1)])
for i in range(24):
    triangles.extend([rings[-1][i],center,rings[-1][(i+1)%24]])
base = cap_ring(.093,.105,1.699,.019,"hat",2)
brim = cap_ring(.113,.149,1.683,.059,"hat",3)
for i in range(13):
    triangles.extend([base[i],base[i+1],brim[i+1],base[i],brim[i+1],brim[i]])

# Skeleton has translation-only bind matrices. Runtime IK can work directly
# with the anatomically placed shoulder, elbow, wrist, hip, knee and ankle.
binds = [head(src) for _,_,src in schema]
nodes = [{"name":"resident-mesh","mesh":0,"skin":0}]
for i,(name,parent,_) in enumerate(schema):
    relative = binds[i] - (binds[bone_index[parent]] if parent else Vector())
    bone = {"name":name,"translation":list(relative)}
    children = [j+1 for j,(_,p,_) in enumerate(schema) if p == name]
    if children:
        bone["children"] = children
    nodes.append(bone)

blob = bytearray()
views, accessors = [], []
def accessor(values, fmt, component, kind, bounds=False):
    start = len(blob)
    flat = [n for seq in values for n in seq]
    blob.extend(struct.pack("<"+fmt*len(flat), *flat))
    views.append({"buffer":0,"byteOffset":start,"byteLength":len(blob)-start})
    blob.extend(b"\x00" * (-len(blob)%4))
    entry = {"bufferView":len(views)-1,"componentType":component,"count":len(values),"type":kind}
    if bounds:
        entry["min"]=[min(v[i] for v in values) for i in range(3)]
        entry["max"]=[max(v[i] for v in values) for i in range(3)]
    accessors.append(entry)
    return len(accessors)-1

attrs = {
    "POSITION":accessor(vertices,"f",5126,"VEC3",True),
    "NORMAL":accessor(normals,"f",5126,"VEC3"),
    "COLOR_0":accessor(colors,"f",5126,"VEC3"),
    "JOINTS_0":accessor(joints,"B",5121,"VEC4"),
    "WEIGHTS_0":accessor(influences,"f",5126,"VEC4"),
}
indices = accessor([(i,) for i in triangles],"H",5123,"SCALAR")
matrices = accessor([(1,0,0,0,0,1,0,0,0,0,1,0,-v.x,-v.y,-v.z,1) for v in binds],"f",5126,"MAT4")
manifest = {
    "asset":{"version":"2.0","generator":"Terra Zero resident asset builder","copyright":"MakeHuman CC0 base mesh and weights; clothing derivative by Terra Zero"},
    "scene":0,"scenes":[{"nodes":[0,1]}],"nodes":nodes,
    "meshes":[{"primitives":[{"attributes":attrs,"indices":indices,"material":0}]}],
    "skins":[{"joints":list(range(1,len(nodes))),"skeleton":1,"inverseBindMatrices":matrices}],
    "materials":[{"name":"Field clothing","pbrMetallicRoughness":{"metallicFactor":0,"roughnessFactor":.91}}],
    "buffers":[{"byteLength":len(blob)}],"bufferViews":views,"accessors":accessors
}
meta = json.dumps(manifest,separators=(",",":")).encode()
meta += b" " * (-len(meta)%4)
output.write_bytes(struct.pack("<4sII",b"glTF",2,28+len(meta)+len(blob))
                   +struct.pack("<I4s",len(meta),b"JSON")+meta
                   +struct.pack("<I4s",len(blob),b"BIN\x00")+blob)
print(f"Resident GLB: {len(vertices):,} vertices, {len(triangles)//3:,} triangles")
