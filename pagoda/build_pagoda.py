"""Seven-storey celestial pagoda. Run with Blender --background --python this_file."""
import bpy, math, random, json, sys
from pathlib import Path
from mathutils import Vector
from math import sin, cos, pi

ROOT = Path(__file__).resolve().parent
random.seed(2718)
bpy.ops.wm.read_factory_settings(use_empty=True)
TAU = 2*pi
N = 8
TAN = math.tan(pi/8)
COLLECTION = None

def collection(name):
    global COLLECTION
    COLLECTION = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(COLLECTION)
    return COLLECTION

def material(name, color, metallic=0, rough=.3, emission=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Metallic'].default_value=metallic
    p.inputs['Roughness'].default_value=rough
    if emission:
        p.inputs['Emission Color'].default_value=(*color,1)
        p.inputs['Emission Strength'].default_value=emission
    return m

gold=material('01 | Polished imperial gold',(.84,.47,.075),.78,.31)
lightgold=material('02 | Pale gold edge highlights',(.94,.61,.16),.76,.29)
darkgold=material('03 | Antique bronze in recesses',(.30,.135,.024),.71,.38)
tilegold=material('04 | Glazed honey gold roof tiles',(.88,.46,.055),.68,.29)
jade=material('05 | Cloud-veined celadon marble',(.66,.73,.65),.06,.34)
p=jade.node_tree.nodes.get('Principled BSDF'); p.inputs['Subsurface Weight'].default_value=.055
nodes=jade.node_tree.nodes; links=jade.node_tree.links
tex=nodes.new('ShaderNodeTexNoise'); tex.inputs['Scale'].default_value=3.7; tex.inputs['Detail'].default_value=4
ramp=nodes.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].position=.28; ramp.color_ramp.elements[0].color=(.29,.41,.36,1); ramp.color_ramp.elements[1].position=.73; ramp.color_ramp.elements[1].color=(.79,.85,.74,1)
links.new(tex.outputs['Fac'],ramp.inputs[0]); links.new(ramp.outputs[0],p.inputs['Base Color'])
bump=nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=.13; bump.inputs['Distance'].default_value=.055; links.new(tex.outputs['Fac'],bump.inputs['Height']); links.new(bump.outputs[0],p.inputs['Normal'])
wood=material('06 | Deep teal lacquer',(.015,.066,.060),.24,.28)
glass=material('07 | Recessed turquoise enamel',(.12,.45,.40),.08,.12)
gp=glass.node_tree.nodes.get('Principled BSDF');gp.inputs['Transmission Weight'].default_value=.78;gp.inputs['IOR'].default_value=1.12
gp.inputs['Emission Color'].default_value=(.01,.32,.27,1);gp.inputs['Emission Strength'].default_value=.15
gt=glass.node_tree.nodes.new('ShaderNodeBsdfTransparent');gm=glass.node_tree.nodes.new('ShaderNodeMixShader');gm.inputs[0].default_value=.30
glass.node_tree.links.new(gt.outputs[0],gm.inputs[1]);glass.node_tree.links.new(gp.outputs[0],gm.inputs[2]);glass.node_tree.links.new(gm.outputs[0],glass.node_tree.nodes.get('Material Output').inputs[0])
amber=material('08 | Lantern amber', (1,.40,.025),.1,.24,5)
cyan=material('09 | Azure spirit light',(.035,.88,1),.15,.2,7)
magic=material('10 | Golden aura core',(1,.66,.22),.05,.3,6)
mist=material('12 | Soft golden aura veil',(1,.57,.13),0,.5,1.2)
mn=mist.node_tree.nodes; ml=mist.node_tree.links; mp=mn.get('Principled BSDF')
tr=mn.new('ShaderNodeBsdfTransparent'); mix=mn.new('ShaderNodeMixShader');mix.inputs[0].default_value=.035
ml.new(tr.outputs[0],mix.inputs[1]);ml.new(mp.outputs[0],mix.inputs[2]);ml.new(mix.outputs[0],mn.get('Material Output').inputs['Surface'])
for metal in [gold,lightgold,tilegold]:
    nn=metal.node_tree.nodes;ll=metal.node_tree.links;pp=nn.get('Principled BSDF')
    noise=nn.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=145;noise.inputs['Detail'].default_value=2
    micro=nn.new('ShaderNodeBump');micro.inputs['Strength'].default_value=.085;micro.inputs['Distance'].default_value=.018
    ll.new(noise.outputs['Fac'],micro.inputs['Height']);ll.new(micro.outputs[0],pp.inputs['Normal'])
pearl=material('11 | Jade finial pearl',(.30,.70,.60),.36,.19)
bookmats=[material('Book | '+str(i),c,.12,.55) for i,c in enumerate([(.23,.36,.28),(.37,.16,.055),(.52,.35,.14),(.08,.18,.17)])]

class Batch:
    def __init__(self,name,mat): self.name=name; self.mat=mat; self.v=[]; self.f=[]
    def mesh(self,v,f):
        o=len(self.v); self.v.extend(v); self.f.extend([tuple(o+i for i in face) for face in f])
    def box(self,center,size,angle=0):
        x,y,z=center; a,b,c=[s/2 for s in size]
        v=[(x+u*cos(angle)-w*sin(angle),y+u*sin(angle)+w*cos(angle),z+h) for u,w,h in [(-a,-b,-c),(a,-b,-c),(a,b,-c),(-a,b,-c),(-a,-b,c),(a,-b,c),(a,b,c),(-a,b,c)]]
        self.mesh(v,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
    def tube(self,pts,r=.03,sides=7,radii=None):
        pts=[Vector(p) for p in pts]; v=[]; f=[]
        for i,p in enumerate(pts):
            d=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
            axis=Vector((0,0,1)) if abs(d.z)<.9 else Vector((1,0,0))
            u=d.cross(axis).normalized(); w=d.cross(u).normalized(); rr=radii[i] if radii else r
            v.extend([p+rr*(cos(TAU*j/sides)*u+sin(TAU*j/sides)*w) for j in range(sides)])
            if i:
                f.extend([((i-1)*sides+j,(i-1)*sides+(j+1)%sides,i*sides+(j+1)%sides,i*sides+j) for j in range(sides)])
        f.extend([tuple(range(sides-1,-1,-1)),tuple((len(pts)-1)*sides+j for j in range(sides))]); self.mesh(v,f)
    def lathe(self,profile,center=(0,0,0),segments=48):
        x,y,z=center; phase=pi/8 if segments==8 else 0
        v=[(x+r*cos(TAU*i/segments+phase),y+r*sin(TAU*i/segments+phase),z+h) for r,h in profile for i in range(segments)]
        f=[(j*segments+i,j*segments+(i+1)%segments,(j+1)*segments+(i+1)%segments,(j+1)*segments+i) for j in range(len(profile)-1) for i in range(segments)]
        self.mesh(v,f)
    def sphere(self,center,r,scale=(1,1,1),segments=12,rings=8):
        x,y,z=center
        v=[(x+r*sin(pi*j/rings)*cos(TAU*i/segments)*scale[0],y+r*sin(pi*j/rings)*sin(TAU*i/segments)*scale[1],z+r*cos(pi*j/rings)*scale[2]) for j in range(rings+1) for i in range(segments)]
        self.mesh(v,[(j*segments+i,j*segments+(i+1)%segments,(j+1)*segments+(i+1)%segments,(j+1)*segments+i) for j in range(rings) for i in range(segments)])
    def finish(self,bevel=0):
        if not self.v: return
        me=bpy.data.meshes.new(self.name); me.from_pydata(self.v,[],self.f); me.materials.append(self.mat); me.update()
        ob=bpy.data.objects.new(self.name,me); COLLECTION.objects.link(ob)
        for p in me.polygons:p.use_smooth=True
        if bevel:
            m=ob.modifiers.new('Soft crafted edges','BEVEL'); m.width=bevel; m.segments=2
            m=ob.modifiers.new('Weighted corner normals','WEIGHTED_NORMAL')
        return ob

def facepoint(x,depth,z,a): return (depth*cos(a)-x*sin(a),depth*sin(a)+x*cos(a),z)
def facebox(b,x,d,z,size,a): b.box(facepoint(x,d,z,a),size,a+pi/2)
def ring(b,r,z,thick=.035,segments=128): b.tube([(r*cos(TAU*i/segments),r*sin(TAU*i/segments),z) for i in range(segments+1)],thick)
def octband(b,r,z,h): b.lathe([(r,z),(r,z+h)],segments=8)
def frame(b,d,z,w,h,a,thick=.04):
    pts=[facepoint(x,d,z+y,a) for x,y in [(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2),(-w/2,-h/2)]]; b.tube(pts,thick)

def carved_dragon(body,edge,x,d,z,w,h,a):
    """Coiled relief with chased scales, mane, horns, whiskers and cloud leaves."""
    def P(u,v,depth=0):return facepoint(x+u*w,d+depth,z+v*h,a)
    path=[]
    for k in range(101):
        t=k/100; ang=t*TAU*1.35
        path.append(P(.30*sin(ang)*(.95-.43*t),-.40+.77*t,.025))
    body.tube(path,sides=9,radii=[.039+.021*sin(pi*k/100) for k in range(101)])
    for k in range(5,94,3):
        t=k/100;ang=t*TAU*1.35;u=.30*sin(ang)*(.95-.43*t);v=-.40+.77*t
        edge.tube([P(u+.033*cos(q),v+.028*sin(q),.065) for q in [pi*j/10 for j in range(11)]],.007,5)
    hx=.30*sin(TAU*1.35)*.52;hz=.37
    body.sphere(P(hx,hz,.04),.065,scale=(1.3,.65,.9),segments=16,rings=10)
    for s in [-1,1]:
        edge.tube([P(hx+s*.02,hz+.025,.07),P(hx+s*.09,hz+.12,.06),P(hx+s*.06,hz+.16,.035)],.012)
        edge.tube([P(hx+s*.02,hz-.02,.08),P(hx+s*.16,hz-.05,.07),P(hx+s*.19,hz+.03,.04)],.008)
        for k in range(8):
            yy=-.33+k*.085;xx=s*(.31+.045*sin(k*1.9))
            pts=[P(xx+s*.07*sin(pi*t),yy+.10*t,.02+.025*sin(pi*t)) for t in [j/14 for j in range(15)]]
            edge.tube(pts,.012)
            leaf=[P(xx+s*(.09*sin(pi*t)),yy+.105*t,.015) for t in [j/20 for j in range(21)]]
            leaf += [P(xx+s*(.025*sin(pi*t)),yy+.105*t,.015) for t in [1-j/20 for j in range(21)]]
            edge.tube(leaf,.009,5)
    for k in range(4):
        yy=-.28+k*.16;xx=.30*sin((yy+.4)/.77*TAU*1.35)*.8
        for s in [-1,1]:
            edge.tube([P(xx,yy,.04),P(xx+s*.12,yy-.055,.045),P(xx+s*.17,yy-.01,.03)],.013)
            for q in range(3):edge.tube([P(xx+s*.17,yy-.01,.03),P(xx+s*(.19+.02*q),yy+.025-q*.035,.025)],.008)
    # Dense cloud-and-foliage relief surrounding the coiled figure.
    for side in [-1,1]:
        for k in range(5):
            cx=side*(.27+.075*sin(k*2.3));cy=-.32+k*.15
            edge.tube([P(cx+.065*(1-t)*cos(t*TAU*1.3),cy+.07*(1-t)*sin(t*TAU*1.3),.045) for t in [q/40 for q in range(41)]],.012)
            for leaf in range(3):
                ang=side*(.4+leaf*.8);vv=[]
                for row in range(11):
                    t=row/10
                    for col in range(5):
                        s=-1+col/2;rad=.11*t;wid=.035*sin(pi*t)*s
                        vv.append(P(cx+rad*cos(ang)-wid*sin(ang),cy+rad*sin(ang)+wid*cos(ang),.035+.035*sin(pi*t)*(1-s*s)))
                body.mesh(vv,[(row*5+q,row*5+q+1,(row+1)*5+q+1,(row+1)*5+q) for row in range(10) for q in range(4)])

collection('00 | Floating lotus foundation')
b=Batch('Celadon octagonal plinth',jade)
b.lathe([(0,-.4),(1.3,-.35),(2.55,-.1),(3.1,.25),(3.35,.45),(3.35,.68),(3.12,.82),(0,.82)],segments=8); b.finish(.035)
b=Batch('Foundation gold mouldings',gold)
for r,z in [(1.38,-.34),(2.58,-.06),(3.12,.26),(3.36,.48),(3.36,.66),(3.13,.83)]:
    b.lathe([(r-.035,z-.025),(r+.035,z),(r+.035,z+.045),(r-.035,z+.065)],segments=8)
for k in range(32):
    a=k*TAU/32; pts=[]
    for j in range(25):
        t=j/24; rr=1.2+1.95*t; th=a+.09*sin(pi*t)
        pts.append((rr*cos(th),rr*sin(th),-.36+.65*t*t))
    b.tube(pts,.032)
b.finish()
b=Batch('Underside radiant mandala',magic)
for r in [.35,.66,1.0,1.35]: ring(b,r,-.37,.025)
for k in range(16):
    a=k*TAU/16; b.tube([(r*cos(a+.15*sin(r*3)),r*sin(a+.15*sin(r*3)),-.4) for r in [.08+i*.052 for i in range(25)]],.018)
b.finish()

# Broad stone foot with engraved cloud scrolls, sized to the wider ground floor.
foundation=bpy.data.collections['00 | Floating lotus foundation']
for ob in foundation.objects:ob.scale.x=ob.scale.y=1.10
b=Batch('Plinth cloud relief',gold)
for k in range(8):
    a=k*TAU/8
    for n in range(5):
        xx=(n-2)*.42
        b.tube([facepoint(xx+.17*cos(t),3.27,.32+.10*sin(t),a) for t in [j*TAU/30 for j in range(31)]],.025)
b.finish()

for level in range(7):
    collection(f'{level+1:02d} | Storey {level+1} - eight complete facades')
    r=3.15-level*.183
    z=.83+level*1.63
    roof=z+1.37
    stone=Batch(f'L{level+1} jade piers',jade); g=Batch(f'L{level+1} gold joinery',gold); pale=Batch(f'L{level+1} fine gold engraving',lightgold)
    dark=Batch(f'L{level+1} bronze shadows and brackets',darkgold); lacquer=Batch(f'L{level+1} recessed interior',wood); en=Batch(f'L{level+1} teal panels',glass)
    light=Batch(f'L{level+1} lanterns',amber); spirit=Batch(f'L{level+1} interior spirit trails',cyan)
    books=[Batch(f'L{level+1} book spines {i}',m) for i,m in enumerate(bookmats)]
    w=2*r*TAN
    # Solid floor and cornice are octagonal; all eight wall faces remain detailed.
    stone.lathe([(0,z),(r/math.cos(pi/8),z),(r/math.cos(pi/8),z+.12),(0,z+.12)],segments=8)
    for side in range(8):
        a=side*TAU/8
        for x in [-w/2+.085,w/2-.085]:
            facebox(stone,x,r,z+.73,(.17,.22,1.40),a)
            facebox(g,x,r+.12,z+.21,(.20,.045,.065),a)
            facebox(g,x,r+.12,z+1.25,(.20,.045,.065),a)
        for h in [.13,1.31]: facebox(stone,0,r,z+h,(w,.21,.18),a)
        for h in [.22,1.21]: facebox(g,0,r+.125,z+h,(w-.18,.04,.046),a)
        # True deep inset interior with shelving, no flat reference image planes.
        facebox(lacquer,0,r-.29,z+.72,(w-.20,.07,1.07),a)
        ww=w-.42
        frame(g,r+.14,z+.72,ww,1.00,a,.045)
        frame(pale,r+.155,z+.72,ww-.12,.88,a,.018)
        if side%2==1:
            facebox(stone,0,r-.015,z+.72,(ww-.12,.16,.94),a)
            facebox(stone,0,r+.075,z+.72,(ww-.28,.025,.74),a)
            frame(pale,r+.11,z+.72,ww-.30,.72,a,.022)
            carved_dragon(g,pale,0,r+.12,z+.72,(ww-.34)*.98,.77,a)
            for row in [-1,1]:
                for q in range(18):
                    xx=(q/17-.5)*(ww-.36)
                    pale.sphere(facepoint(xx,r+.14,z+.72+row*.33,a),.012,segments=6,rings=4)
        elif level==0:
            facebox(dark,0,r+.01,z+.72,(ww-.17,.10,.91),a)
            for x in [-ww*.19,ww*.19]:
                frame(g,r+.09,z+.72,ww*.32,.84,a,.025)
                carved_dragon(g,pale,x,r+.12,z+.73,ww*.29,.79,a)
                # Door knockers, oriented in facade plane.
                cx=x*.44
                g.tube([facepoint(cx+.065*cos(t),r+.15,z+.57+.08*sin(t),a) for t in [j*TAU/28 for j in range(29)]],.018)
            facebox(g,0,r+.10,z+.72,(.035,.045,1.0),a)
            for sidewing in [-1,1]:
                xx=sidewing*ww*.425
                facebox(light,xx,r+.095,z+.79,(ww*.12,.025,.59),a)
                for dy in [-.32,.32]:facebox(g,xx,r+.14,z+.79+dy,(ww*.16,.07,.045),a)
                for dx in [-.07,0,.07]:
                    facebox(g,xx+dx,r+.14,z+.79,(.018,.055,.58),a)
                for step in range(7):
                    zz=z+.54+step*.075
                    pale.tube([facepoint(xx-.065,r+.175,zz,a),facepoint(xx+.03,r+.175,zz,a),facepoint(xx+.03,r+.175,zz+.04,a)],.009)
        else:
            facebox(en,0,r+.075,z+.72,(ww-.14,.008,.86),a)
            # Shelves visible through open lattice windows.
            for shelf in range(3):
                zz=z+.32+shelf*.26
                facebox(g,0,r-.18,zz,(ww-.15,.20,.035),a)
                for j in range(13):
                    xx=-ww*.43+j*ww*.066
                    hh=random.uniform(.13,.21)
                    facebox(books[(j+shelf+side)%4],xx,r-.12,zz+.03+hh/2,(ww*.045,.09,hh),a)
                    facebox(pale,xx,r-.065,zz+.075,(ww*.043,.008,.012),a)
            # Meander border corners and side lattice.
            for sign in [-1,1]:
                for j in range(4):
                    xx=sign*(ww/2-.07-j*.055)
                    pts=[facepoint(xx,r+.17,z+.28,a),facepoint(xx,r+.17,z+.40+j*.04,a),facepoint(xx-sign*.045,r+.17,z+.40+j*.04,a)]
                    pale.tube(pts,.011)
                for j in range(4):
                    xx=sign*(ww/2-.12)
                    zz=z+.46+j*.15
                    pale.tube([facepoint(xx+dx,r+.17,zz+dz,a) for dx,dz in [(-.06,-.06),(.06,-.06),(.06,.06),(-.06,.06),(-.06,-.06)]],.009)
            for strand in range(3):
                pts=[]
                for j in range(70):
                    t=j/69; xx=-ww*.39+ww*.78*t
                    pts.append(facepoint(xx,r+.03+.045*sin(t*TAU+strand),z+.39+.48*t+.06*sin(t*TAU*1.4+strand),a))
                spirit.tube(pts,.006+strand*.002)
            for j in range(9):
                xx=random.uniform(-ww*.39,ww*.39); zz=random.uniform(z+.36,z+1.05)
                spirit.sphere(facepoint(xx,r+.09,zz,a),.012,segments=6,rings=4)
            # Hanging rectangular lantern behind upper right window.
            xx=ww*.27
            facebox(light,xx,r-.015,z+.97,(.12,.10,.18),a)
            for dx in [-.065,0,.065]: facebox(g,xx+dx,r+.046,z+.97,(.014,.016,.20),a)
            for zz in [z+.87,z+1.07]: facebox(g,xx,r+.01,zz,(.16,.14,.027),a)
        # Upper carved frieze, alternating gold studs and wooden support blocks.
        facebox(dark,0,r+.07,roof-.04,(w,.20,.20),a)
        for j in range(13):
            xx=(j/12-.5)*(w-.12)
            pale.sphere(facepoint(xx,r+.19,roof-.04,a),.028,segments=8,rings=4)
        for xx in [-w*.36,-w*.18,0,w*.18,w*.36]:
            for j in range(3):
                facebox(g,xx,r+.16+j*.13,roof-.16+j*.085,(.17+j*.11,.18,.07),a)
            dark.tube([facepoint(xx-.20,r+.10,roof-.24,a),facepoint(xx,r+.36,roof-.10,a),facepoint(xx+.20,r+.10,roof-.24,a)],.045)
    for b in [stone,g,dark,lacquer,en,light,spirit,pale]+books:b.finish(.012 if b in [stone,g,lacquer] else 0)
    # Eight curved roof patches, individually raised cylindrical tile courses.
    collection(f'{level+1:02d}R | Roof {level+1} - tiles scrolls bells')
    surf=Batch(f'Roof {level+1} curved gold deck',darkgold); tiles=Batch(f'Roof {level+1} individual tile ridges',tilegold)
    trim=Batch(f'Roof {level+1} eaves and spiral hips',lightgold); lines=Batch(f'Roof {level+1} transverse tile joints',gold)
    blades=Batch(f'Roof {level+1} solid carved scrolls',gold)
    bell=Batch(f'Roof {level+1} hanging bells',gold); pend=Batch(f'Roof {level+1} jade wind pendants',pearl)
    inner=r-.16; outer=r+1.10-level*.05
    if level==6:
        cap=Batch('Crown closed octagonal roof cap',tilegold)
        cap.lathe([(0,roof+.59),(inner/math.cos(pi/8),roof+.59),(inner/math.cos(pi/8),roof+.615),(0,roof+.615)],segments=8);cap.finish()
    def roofpt(u,t,a,offset=0):
        d=inner+(outer-inner)*t
        return facepoint(u*d*TAN,d,roof+.61*(1-t)**2+.08*t**6+.44*abs(u)**5*t**3+offset,a)
    for side in range(8):
        a=side*TAU/8
        U,V=36,16
        v=[roofpt(-1+2*i/U,j/V,a) for j in range(V+1) for i in range(U+1)]
        f=[(j*(U+1)+i,j*(U+1)+i+1,(j+1)*(U+1)+i+1,(j+1)*(U+1)+i) for j in range(V) for i in range(U)]
        surf.mesh(v,f)
        count=28
        for k in range(count+1):
            u=-1+2*k/count
            tiles.tube([roofpt(u,j/24,a,.035) for j in range(25)],.047,8)
            pt=Vector(roofpt(u,1,a,.035))
            # Decorative circular tile end bosses.
            cap=[]
            for q in range(17):
                phi=q*TAU/16
                cap.append((pt.x-.048*cos(phi)*sin(a)+.022*cos(a),pt.y+.048*cos(phi)*cos(a)+.022*sin(a),pt.z+.048*sin(phi)))
            trim.tube(cap,.012,6)
            for j in range(1,8):
                t=j/8
                lines.tube([roofpt(u+du,t,a,.06) for du in [-.025,0,.025]],.010,5)
        for t in [0,1]: trim.tube([roofpt(-1+2*j/80,t,a,.055) for j in range(81)],.065)
        trim.tube([roofpt(-1+2*j/80,1,a,-.06) for j in range(81)],.065)
        # Solid tapered, inward-coiling ornamental blades, not wire loops.
        theta=a+pi/8
        start=Vector(roofpt(1,1,a,.05)); rr=(start.x**2+start.y**2)**.5
        trim.tube([roofpt(1,j/30,a,.065) for j in range(31)],.075,10)
        path=[]
        for q in range(81):
            t=q/80; phi=-pi/2+t*TAU*1.08; radius=.23*(1-.86*t)
            path.append(Vector(((rr+radius*cos(phi))*cos(theta),(rr+radius*cos(phi))*sin(theta),start.z+.23+radius*sin(phi))))
        verts=[]; inn=[];out=[]; tangential=Vector((-sin(theta),cos(theta),0))
        for q,pt in enumerate(path):
            t=q/80; tangent=(path[min(q+1,80)]-path[max(0,q-1)]).normalized(); normal=tangential.cross(tangent).normalized()
            thick=.088*(1-t)**.75+.009
            for v in [-1,1]:
                for u in [-1,1]:verts.append(pt+normal*(u*thick)+tangential*(v*.062*(1-.7*t)))
            inn.append(pt-normal*thick+tangential*.065*(1-.7*t));out.append(pt+normal*thick+tangential*.065*(1-.7*t))
        faces=[]
        for q in range(80):
            for aa,bb in [(0,1),(1,3),(3,2),(2,0)]:faces.append((q*4+aa,q*4+bb,(q+1)*4+bb,(q+1)*4+aa))
        faces.extend([(0,2,3,1),(320,321,323,322)])
        blades.mesh(verts,faces);trim.tube(inn,.015,6);trim.tube(out,.015,6)
        # A small ridge guardian post behind each curl.
        pp=roofpt(1,.55,a,.1)
        lines.lathe([(.06,0),(.06,.27),(.09,.29),(.03,.35)],pp,12)
        # Bell: hollow flared skirt, lip, crown, clapper and jade diamond.
        bx=(rr-.07)*cos(theta); by=(rr-.07)*sin(theta); bz=start.z-.76
        bell.tube([(bx,by,start.z-.03),(bx,by,bz+.38)],.022)
        bell.lathe([(.02,.36),(.065,.33),(.09,.26),(.10,.13),(.155,.06),(.18,.04),(.18,0),(.15,0),(.12,.045),(.075,.14),(.06,.25)],(bx,by,bz),24)
        bell.sphere((bx,by,bz-.035),.045)
        pend.lathe([(0,-.33),(.075,-.18),(0,-.08)],(bx,by,bz),4)
    surf.finish(); tiles.finish(); trim.finish(); lines.finish();blades.finish(.009); bell.finish(); pend.finish()
    print('BUILT STOREY',level+1,flush=True)

collection('08 | Lotus crown and reliquary spire')
g=Batch('Crown pedestal gold',gold); p=Batch('Crown repoussee outlines',lightgold); j=Batch('Crown celadon inlay',pearl)
top=.83+6*1.63+1.37+.53
g.lathe([(0,top),(1.55,top),(1.6,top+.13),(1.35,top+.27),(1.2,top+.47),(1.12,top+.55),(0,top+.55)],segments=64)
for rr,zz in [(1.57,.12),(1.35,.28),(1.18,.49)]:ring(p,rr,top+zz,.045)
lotusz=top+.48
for k in range(16):
    a=k*TAU/16; h=.83 if k%2==0 else .68; base=.57
    verts=[]; left=[]; right=[]; mid=[]
    for row in range(19):
        t=row/18; r=.54+.69*t; wid=.25*sin(pi*t)**.8; z=lotusz+h*t
        for col in range(9):
            s=-1+col/4; ang=a+wid*s
            verts.append((r*cos(ang),r*sin(ang),z+.12*(1-s*s)*sin(pi*t)))
        left.append(verts[-9]);right.append(verts[-1]);mid.append(verts[-5])
    g.mesh(verts,[(row*9+i,row*9+i+1,(row+1)*9+i+1,(row+1)*9+i) for row in range(18) for i in range(8)])
    p.tube(left,.028);p.tube(right,.028);p.tube(mid,.016)
    for branch in range(5):
        t0=.18+branch*.12
        for side in [-1,1]:
            vein=[]
            for step in range(17):
                q=step/16;t=t0+.16*q;rad=.54+.69*t;ang=a+side*.18*sin(pi*t)*sin(pi*q/2)
                vein.append((rad*cos(ang),rad*sin(ang),lotusz+h*t+.12*(1-q*q)*sin(pi*t)+.009))
            p.tube(vein,.009,5)
spire=lotusz+.65
g.lathe([(0,spire),(.58,spire),(.52,spire+.20),(.35,spire+.28),(.14,spire+1.55),(.22,spire+1.68)],segments=64)
for k in range(6):
    zz=spire+.12+k*.23; rr=.55-k*.055
    g.lathe([(rr*.66,zz),(rr,zz+.04),(rr,zz+.09),(rr*.70,zz+.16)],segments=64)
    ring(p,rr,zz+.065,.024)
j.sphere((0,0,spire+1.93),.32,scale=(1,1,.83),segments=40,rings=24)
for zz,rr in [(1.66,.23),(2.20,.24),(2.33,.26),(2.49,.18)]:
    g.lathe([(rr*.65,spire+zz-.06),(rr,spire+zz),(rr*.8,spire+zz+.06)],segments=48)
g.sphere((0,0,spire+2.63),.18,scale=(1,1,.78),segments=32,rings=16)
pts=[(.10*sin(t*TAU)*sin(pi*t),0,spire+2.73+t*.76) for t in [i/50 for i in range(51)]]
p.tube(pts,sides=12,radii=[.12*(sin(pi*(i/50)*.95)**.7)+.008 if i<49 else .008 for i in range(51)])
g.finish();p.finish();j.finish()
for ob in COLLECTION.objects:
    for v in ob.data.vertices:
        v.co.x*=.84;v.co.y*=.84;v.co.z=top+(v.co.z-top)*.90

collection('09 | Three dimensional orbiting golden aura')
aura=Batch('Golden ascending helix',magic); flecks=Batch('Orbiting golden particles',magic); haze=Batch('Soft volumetric ribbon envelope',mist)
def orbit(t,offset=0):
    z=-.02+t*(spire+3.2);a=t*TAU*3.7+.35
    r=5.03-2.03*t
    if t>.76:r*=1-(t-.76)*3.0
    return ((r+offset)*cos(a),(r+offset)*sin(a),z)
for strand in range(4):
    pts=[]; radii=[]
    for i in range(1101):
        t=i/1100;x,y,z=orbit(t,.035*sin(t*70+strand*1.5))
        pts.append((x,y,z+.07*sin(t*90+strand)*sin(pi*t)))
        radii.append((.013 if strand==0 else .004)*max(.02,sin(pi*t))**.5)
    aura.tube(pts,sides=6,radii=radii)
for layer in range(3):
    pts=[orbit(i/800) for i in range(801)]
    haze.tube(pts,sides=12,radii=[(.09+layer*.09)*max(.01,sin(pi*i/800))**.4 for i in range(801)])
for i in range(850):
    t=random.random();x,y,z=orbit(t,random.gauss(0,.085))
    flecks.sphere((x,y,z+random.gauss(0,.08)),random.uniform(.003,.012),segments=5,rings=3)
aura.finish();flecks.finish();haze.finish()

# A taller entrance storey and shallow floating foot, as in the reference.
for c in bpy.data.collections:
    for ob in c.objects:
        if ob.type!='MESH':continue
        for v in ob.data.vertices:
            if c.name.startswith(('01 |','01R')):
                v.co.z=.83+(v.co.z-.83)*1.20
            elif not c.name.startswith('00'):
                v.co.z+=.4

collection('10 | Studio lights and orbit cameras')
scene=bpy.context.scene
world=bpy.data.worlds.new('Midnight teal studio'); scene.world=world; world.use_nodes=True
world.node_tree.nodes.get('Background').inputs[0].default_value=(.18,.22,.20,1); world.node_tree.nodes.get('Background').inputs[1].default_value=.55
wn=world.node_tree.nodes;wl=world.node_tree.links
back=wn.new('ShaderNodeBackground');back.inputs[0].default_value=(.92,.90,.83,1);back.inputs[1].default_value=.8
lp=wn.new('ShaderNodeLightPath');wm=wn.new('ShaderNodeMixShader')
wl.new(lp.outputs['Is Camera Ray'],wm.inputs[0]);wl.new(wn.get('Background').outputs[0],wm.inputs[1]);wl.new(back.outputs[0],wm.inputs[2]);wl.new(wm.outputs[0],wn.get('World Output').inputs[0])
def aim(ob,target): ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
def area(name,loc,power,color,size,target):
    d=bpy.data.lights.new(name,'AREA'); d.energy=power; d.color=color; d.shape='DISK';d.size=size
    o=bpy.data.objects.new(name,d); COLLECTION.objects.link(o);o.location=loc;aim(o,target)
area('Key - warm silkbox',(7,-9,15),2400,(1,.83,.64),8,(0,0,7))
area('Fill - cool jade',(-7,-4,9),1800,(.73,.88,1),8,(0,0,7))
area('Rim - gold halo',(2,7,14),3300,(1,.65,.28),7,(0,0,9))
area('Lower softbox',(0,-6,1),850,(1,.8,.48),5,(0,0,4))
area('Crown softbox',(-2,1,20),1600,(1,.87,.65),5,(0,0,13))
area('Rear lower fill',(-5,7,5),1900,(1,.80,.51),8,(0,0,6))
height=spire+3.75
def camera(name,angle,elevation=9.7,scale=18.8):
    d=bpy.data.cameras.new(name);o=bpy.data.objects.new(name,d);COLLECTION.objects.link(o)
    o.location=(27*cos(angle),27*sin(angle),elevation);aim(o,(0,0,height*.48));d.type='ORTHO';d.ortho_scale=scale;d.lens=55
    return o
hero=camera('CAM 01 - Reference three quarter',-pi/2+.035,5.5,18.7)
camera('CAM 02 - Rear three quarter',pi/2+.35,10.5,18.5)
camera('CAM 03 - Opposite side',pi+.18,10,18.5)
camera('CAM 04 - Elevated detail',-pi/3,18,19.5)
scene.camera=hero
scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=True
try:
    pref=bpy.context.preferences.addons['cycles'].preferences;pref.compute_device_type='OPTIX';pref.get_devices()
    for d in pref.devices:d.use=d.type=='OPTIX'
    scene.cycles.device='GPU'
except Exception:scene.cycles.device='CPU'
scene.render.resolution_x=1000;scene.render.resolution_y=1500;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA'
scene.render.film_transparent=False
scene.view_settings.view_transform='AgX'
scene.view_settings.exposure=-.30
try:scene.view_settings.look='AgX - Medium High Contrast'
except Exception:pass
# Blender 5 compositor uses a dedicated node group.
ng=bpy.data.node_groups.new('Subtle cinematic gold bloom','CompositorNodeTree')
ng.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
rl=ng.nodes.new('CompositorNodeRLayers'); gl=ng.nodes.new('CompositorNodeGlare')
gl.inputs['Type'].default_value='Fog Glow';gl.inputs['Quality'].default_value='High'
gl.inputs['Strength'].default_value=.90;gl.inputs['Size'].default_value=.48
out=ng.nodes.new('NodeGroupOutput');ng.links.new(rl.outputs['Image'],gl.inputs['Image']);ng.links.new(gl.outputs['Image'],out.inputs[0]);scene.compositing_node_group=ng
scene['asset_title']='Celestial Jade Pagoda | 七重琉璃玲珑宝塔'
scene['reference_notes']='Full 360-degree interpretation of a single front reference. Hidden sides are reconstructed symmetrically, not observed.'
scene['storeys']=7;scene['facades_per_storey']=8;scene['seed']=2718
scene['revision']=2
scene.render.filepath=str(ROOT/'renders'/'hero.png')
# Make opening the blend immediately useful.
for screen in bpy.data.screens:
    for ar in screen.areas:
        if ar.type=='VIEW_3D':
            ar.spaces.active.region_3d.view_perspective='CAMERA'
            ar.spaces.active.region_3d.view_camera_zoom=10
            ar.spaces.active.overlay.show_overlays=False
            ar.spaces.active.clip_end=200
            ar.spaces.active.shading.type='MATERIAL'
scene.render.fps=24;scene.frame_end=144
root=bpy.data.objects.new('Turntable - rotate this empty',None);scene.collection.objects.link(root)
for c in bpy.data.collections:
    if not c.name.startswith('10'):
        for ob in c.objects:ob.parent=root
root.rotation_euler.z=0;root.keyframe_insert(data_path='rotation_euler',frame=1,index=2)
root.rotation_euler.z=TAU;root.keyframe_insert(data_path='rotation_euler',frame=145,index=2)
if root.animation_data:
    try:
        for fc in root.animation_data.action.fcurves:
            for kp in fc.keyframe_points:kp.interpolation='LINEAR'
    except Exception:pass
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'celestial_pagoda.blend'),compress=True)
print('SAVED',len(bpy.data.objects),'objects',sum(len(m.vertices) for m in bpy.data.meshes),'vertices',flush=True)
if '--render' in sys.argv:
    bpy.ops.render.render(write_still=True)
