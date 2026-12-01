"""Blender authoring of two separate fully three-dimensional xianxia characters.
Head topology is derived from the CC0 MakeHuman hm08 mesh and age morphs.
Cloth, embroidery, hands, hair, jewelry, props and lighting are authored here.
"""
import bpy, math, random, sys, json
from mathutils import Vector, Matrix
from pathlib import Path
from math import sin, cos, pi
from collections import defaultdict
ROOT=Path(__file__).resolve().parent
TAU=2*pi
C=None

def coll(name):
    global C
    C=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(C);return C

def mat(name,color,metal=0,rough=.4,emit=0,cloth=False):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color,1)
    n=m.node_tree.nodes;p=n.get('Principled BSDF');l=m.node_tree.links
    p.inputs['Base Color'].default_value=(*color,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=rough
    if emit:p.inputs['Emission Color'].default_value=(*color,1);p.inputs['Emission Strength'].default_value=emit
    if cloth:
        p.inputs['Sheen Weight'].default_value=.35;p.inputs['Sheen Roughness'].default_value=.45
        noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=180;noise.inputs['Detail'].default_value=2
        bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.18;bump.inputs['Distance'].default_value=.012
        l.new(noise.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs[0],p.inputs['Normal'])
        ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].color=tuple(c*.73 for c in color)+(1,);ramp.color_ramp.elements[1].color=tuple(min(1,c*1.15) for c in color)+(1,)
        l.new(noise.outputs['Fac'],ramp.inputs[0]);l.new(ramp.outputs[0],p.inputs['Base Color'])
    return m

class Batch:
    def __init__(self,name,material):self.name=name;self.mat=material;self.v=[];self.f=[]
    def mesh(self,v,f):
        n=len(self.v);self.v.extend(v);self.f.extend([tuple(n+i for i in x) for x in f])
    def tube(self,pts,r=.01,sides=8,radii=None,flat=1):
        pts=[Vector(p) for p in pts];v=[];f=[]
        last=None
        for i,p in enumerate(pts):
            d=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
            ref=Vector((0,1,0)) if abs(d.y)<.95 else Vector((1,0,0))
            u=d.cross(ref).normalized();w=d.cross(u).normalized();rr=radii[i] if radii else r
            v.extend([p+rr*(cos(TAU*j/sides)*u+flat*sin(TAU*j/sides)*w) for j in range(sides)])
            if i:f.extend([((i-1)*sides+j,(i-1)*sides+(j+1)%sides,i*sides+(j+1)%sides,i*sides+j) for j in range(sides)])
        f.extend([tuple(range(sides-1,-1,-1)),tuple((len(pts)-1)*sides+j for j in range(sides))]);self.mesh(v,f)
    def sphere(self,pos,r,scale=(1,1,1),seg=24,rings=16):
        x,y,z=pos
        v=[(x+r*scale[0]*sin(pi*j/rings)*cos(TAU*i/seg),y+r*scale[1]*sin(pi*j/rings)*sin(TAU*i/seg),z+r*scale[2]*cos(pi*j/rings)) for j in range(rings+1) for i in range(seg)]
        self.mesh(v,[(j*seg+i,j*seg+(i+1)%seg,(j+1)*seg+(i+1)%seg,(j+1)*seg+i) for j in range(rings) for i in range(seg)])
    def box(self,pos,size):
        x,y,z=pos;a,b,c=[s/2 for s in size]
        self.mesh([(x+u*a,y+v*b,z+w*c) for w in [-1,1] for v in [-1,1] for u in [-1,1]],[(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)])
    def lathe(self,profile,center=(0,0,0),seg=48):
        x,y,z=center;v=[(x+r*cos(i*TAU/seg),y+r*sin(i*TAU/seg),z+h) for r,h in profile for i in range(seg)]
        self.mesh(v,[(k*seg+i,k*seg+(i+1)%seg,(k+1)*seg+(i+1)%seg,(k+1)*seg+i) for k in range(len(profile)-1) for i in range(seg)])
    def finish(self,sub=0,solid=0,bevel=0):
        if not self.v:return None
        me=bpy.data.meshes.new(self.name);me.from_pydata(self.v,[],self.f);me.materials.append(self.mat);me.update()
        ob=bpy.data.objects.new(self.name,me);C.objects.link(ob)
        for p in me.polygons:p.use_smooth=True
        if sub:m=ob.modifiers.new('Smooth sculpted surface','SUBSURF');m.levels=sub;m.render_levels=sub
        if solid:m=ob.modifiers.new('Real fabric thickness','SOLIDIFY');m.thickness=solid
        if bevel:m=ob.modifiers.new('Rounded crafted edges','BEVEL');m.width=bevel;m.segments=3
        return ob

def bezier(p0,p1,p2,p3,n=32):
    p0,p1,p2,p3=map(Vector,[p0,p1,p2,p3]);return [(1-t)**3*p0+3*t*(1-t)**2*p1+3*t*t*(1-t)*p2+t**3*p3 for t in [i/n for i in range(n+1)]]

def gridmesh(b,fn,nu=64,nv=24):
    v=[fn(i/nu,j/nv) for j in range(nv+1) for i in range(nu+1)]
    b.mesh(v,[(j*(nu+1)+i,j*(nu+1)+i+1,(j+1)*(nu+1)+i+1,(j+1)*(nu+1)+i) for j in range(nv) for i in range(nu)])

def ring(b,pos,r,thick=.008,normal='Y'):
    x,y,z=pos
    b.tube([(x+r*cos(t),y,z+r*sin(t)) if normal=='Y' else (x+r*cos(t),y+r*sin(t),z) for t in [i*TAU/48 for i in range(49)]],thick)

def motif(b,fn,u,v,su,sv):
    """Cloud-scroll embroidery mapped onto a true curved garment surface."""
    for off in [-.65,0,.65]:
        pts=[]
        for k in range(45):
            t=k/44;angle=t*TAU*1.1;rad=(1-t)*.43
            pts.append(fn(u+(off+rad*cos(angle))*su,v+rad*sin(angle)*sv))
        b.tube(pts,.0032,5)
    b.tube([fn(u+su*(-1.0+2*i/50),v+sv*(-.32-.18*sin(pi*i/50))) for i in range(51)],.004,6)

def vine(b,fn,u0,v0,u1,v1,width=.025):
    b.tube([fn(u0+(u1-u0)*t+width*.3*sin(t*TAU*3),v0+(v1-v0)*t) for t in [i/90 for i in range(91)]],.003,5)
    for i in range(13):
        t=(i+.5)/13;u=u0+(u1-u0)*t;v=v0+(v1-v0)*t
        for side in [-1,1]:
            b.tube([fn(u+side*width*sin(pi*q),v+.025*q) for q in [j/15 for j in range(16)]],.0025,5)

def load_base(old):
    verts=[];faces=defaultdict(list);group='body'
    for line in (ROOT/'assets'/'makehuman_base.obj').read_text().splitlines():
        if line.startswith('v '):verts.append(Vector(tuple(map(float,line.split()[1:4]))))
        elif line.startswith('g '):group=line[2:]
        elif line.startswith('f '):faces[group].append(tuple(int(s.split('/')[0])-1 for s in line.split()[1:]))
    target='asian-male-old.target' if old else 'asian-male-young.target'
    for line in (ROOT/'assets'/target).read_text().splitlines():
        if line and not line.startswith('#'):
            s=line.split();verts[int(s[0])]+=Vector(tuple(map(float,s[1:4])))
    return verts,faces

def build(old=False):
    random.seed(620 if old else 320);bpy.ops.wm.read_factory_settings(use_empty=True)
    slug='elder_jade_sage' if old else 'young_jade_scholar'
    ivory=mat('Silk | warm ivory',(.72,.67,.54),.08,.40,cloth=True)
    teal=mat('Silk | jade green',(.065,.22,.19),.12,.40,cloth=True)
    purple=mat('Silk | imperial midnight violet',(.055,.038,.11),.08,.43,cloth=True)
    lining=mat('Silk | champagne lining',(.40,.33,.24),.05,.48,cloth=True)
    outer=purple if old else ivory;accent=purple if old else teal
    gold=mat('Metal | aged champagne gold',(.67,.43,.15),.82,.28)
    thread=mat('Embroidery | fine spun gold',(.67,.49,.24),.58,.38)
    jade=mat('Gem | carved translucent jade',(.19,.43,.32),.15,.25)
    jp=jade.node_tree.nodes.get('Principled BSDF');jp.inputs['Subsurface Weight'].default_value=.12
    n=jade.node_tree.nodes;l=jade.node_tree.links;noise=n.new('ShaderNodeTexNoise');noise.inputs['Scale'].default_value=14
    ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].color=(.05,.16,.12,1);ramp.color_ramp.elements[1].color=(.40,.65,.46,1);l.new(noise.outputs['Fac'],ramp.inputs[0]);l.new(ramp.outputs[0],jp.inputs['Base Color'])
    skin=mat('Skin | elder' if old else 'Skin | young',(.49,.28,.17) if old else (.66,.43,.31),0,.46)
    sp=skin.node_tree.nodes.get('Principled BSDF');sp.inputs['Subsurface Weight'].default_value=.12;sp.inputs['Subsurface Radius'].default_value=(1,.45,.25)
    n=skin.node_tree.nodes;l=skin.node_tree.links;no=n.new('ShaderNodeTexNoise');no.inputs['Scale'].default_value=210;no.inputs['Detail'].default_value=3
    bu=n.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.13 if old else .07;bu.inputs['Distance'].default_value=.006;l.new(no.outputs['Fac'],bu.inputs['Height']);l.new(bu.outputs[0],sp.inputs['Normal'])
    lips=mat('Skin | lips',(.38,.15,.10) if old else (.48,.22,.17),0,.42)
    hair=mat('Hair | silver white' if old else 'Hair | ink black',(.62,.63,.61) if old else (.018,.014,.012),.12,.34)
    hairfine=mat('Hair | strand highlights',(.82,.82,.76) if old else (.055,.038,.025),.10,.38)
    pupil=mat('Eyes | pupil',(.002,.001,.001),.05,.12);iris=mat('Eyes | brown iris',(.15,.063,.017),.15,.20);white=mat('Eyes | warm sclera',(.60,.56,.48),0,.18)
    nail=mat('Skin | fingernails',(.58,.36,.27),0,.32)
    glow=mat('Magic | gold light',(1,.57,.12),.05,.28,5)
    paper=mat('Magic | talisman enamel',(.38,.18,.025),.40,.32,.35)
    sole=mat('Boot | dark leather sole',(.028,.022,.018),.04,.64)

    # Head: actual anatomical topology with distinct age morphs.
    coll('01 | Anatomical head eyes and expression')
    raw,groups=load_base(old)
    yaw=.14 if old else -.24;rot=Matrix.Rotation(yaw,3,'Z')
    def H(p):
        p=Vector(p);q=Vector((p.x*.30,-p.z*.30+.05,(p.y-5.65)*.30+4.15));return rot@Vector((q.x,q.y,q.z-4.15))+Vector((0,0,4.15))
    head=Batch('Head | anatomical CC0 sculpt with neck',skin)
    ff=[f for f in groups['body'] if min(raw[i].y for i in f)>5.30]
    ids=sorted({i for f in ff for i in f});remap={i:k for k,i in enumerate(ids)}
    head.mesh([H(raw[i]) for i in ids],[tuple(remap[i] for i in f) for f in ff]);ho=head.finish(sub=2)
    # Mouth coloring uses the existing topology, not a painted face plane.
    ho.data.materials.append(lips)
    for poly,orig in zip(ho.data.polygons,ff):
        p=sum((raw[i] for i in orig),Vector())/len(orig)
        if abs(p.x)<.22 and 6.32<p.y<6.43 and p.z>1.43:poly.material_index=1
    def center(group):
        ids={i for f in groups[group] for i in f};return sum((raw[i] for i in ids),Vector())/len(ids)
    for side in ['l','r']:
        cc=center('joint-'+side+'-eye');ec=H(cc)
        eyeb=Batch('Eye '+side+' | globe',white);eyeb.sphere(ec,.0455,seg=40,rings=24);eyeb.finish()
        front=rot@Vector((0,-1,0));ir=Batch('Eye '+side+' | iris',iris);ir.sphere(ec+front*.043,.018,scale=(1,.20,1),seg=32,rings=20);ir.finish()
        pu=Batch('Eye '+side+' | pupil',pupil);pu.sphere(ec+front*.047,.008,scale=(1,.20,1),seg=24,rings=16);pu.finish()
        brow=Batch('Brow '+side+' | individual hairs',hair)
        sx=1 if side=='l' else -1
        for k in range(30):
            t=k/29;xx=sx*(.12+.48*t);yy=cc.y+.18+.065*sin(pi*t);zz=1.47-.17*t
            path=[H((xx,yy,zz)),H((xx+sx*.04,yy+.035,zz+.012)),H((xx+sx*.08,yy+.025,zz-.01))]
            brow.tube(path,.003 if old else .0023,5)
        brow.finish()

    # Core fitted clothing; all exposed areas remain covered by true cloth surfaces.
    coll('02 | Inner robe and sculpted torso')
    torso=Batch('Torso | overlapping silk wrap',ivory)
    def chest(u,t):
        z=2.90+t*1.23;a=u*TAU;r=.38+.18*sin(pi*t*.82)
        if t>.82:r*=1-.53*(t-.82)/.18
        return (r*sin(a),-(.29+.018*sin(t*23+a*4))*cos(a),z)
    gridmesh(torso,chest,72,35);torso.finish(sub=1,solid=.015)
    # Long flowing layers with pleated surfaces and asymmetrical hems.
    coll('03 | Layered pleated lower robes')
    skirt_fns=[]
    for layer in range(3):
        material=ivory if layer<2 else outer
        b=Batch(f'Robe layer {layer+1} | tailored pleats',material)
        opening=0 if layer==0 else (.10 if layer==1 else .34)
        def dress(u,t,layer=layer,opening=opening):
            a=opening+(TAU-2*opening)*u
            radius=.395+(.68+.12*layer)*t**.84
            fold=(.021+.082*t)*sin(a*(16+layer*3)+.7*sin(t*4))+(.01+.025*t)*sin(a*37-t*2)
            x=(radius+fold)*sin(a)+.14*t*t*sin(a+1)
            y=-(radius*.64+fold*.68)*cos(a)+.045*sin(t*7+a)*t
            z=2.92-(2.40-.10*layer)*t+(.06+.10*layer)*sin(a*3+layer)*t**5+.055*sin(a*13)*t**7
            return Vector((x,y,z))
        gridmesh(b,dress,150,60);b.finish(sub=1,solid=.012)
        skirt_fns.append(dress)
        hem=Batch(f'Robe layer {layer+1} | rolled hem',thread)
        hem.tube([dress(i/240,1)+Vector((0,-.005,.005)) for i in range(241)],.006,6)
        for u in [0,1]:hem.tube([dress(u,i/80) for i in range(81)],.007,6)
        hem.finish()
    # Embroidery follows each deformed surface, including the back.
    emb=Batch('Robe | cloud and botanical gold embroidery',thread)
    def outermap(u,t):
        p=skirt_fns[2](u,t);a=.34+(TAU-.68)*u;return p+Vector((.032*sin(a),-.032*cos(a),0))
    for u in [.055,.18,.31,.45,.58,.72,.85,.95]:
        motif(emb,outermap,u,.86,.042,.050)
        motif(emb,outermap,u+.015,.73,.026,.034)
    for u in [.015,.985]:vine(emb,outermap,u,.12,u,.95,.012)
    if old:
        # Mountain-and-pagoda brocade repeated on the front quarters.
        for baseu in [.10,.90]:
            for off in [0,.14]:
                pts=[]
                for k in range(61):
                    t=k/60;uu=baseu-.065+.13*t;zz=.68+off-.12*(1-abs(2*t-1))-.025*sin(t*31)
                    pts.append(outermap(uu,zz))
                emb.tube(pts,.0045,6)
            for k in range(4):
                v=.47-k*.033;w=.022*(1-k*.14)
                emb.tube([outermap(baseu-w,v),outermap(baseu-w*.8,v+.008),outermap(baseu,v-.012),outermap(baseu+w*.8,v+.008),outermap(baseu+w,v)],.0045,6)
                emb.tube([outermap(baseu-w*.65,v),outermap(baseu-w*.65,v+.025),outermap(baseu+w*.65,v+.025),outermap(baseu+w*.65,v)],.003,5)
    emb.finish()

    # Crossed collar and long embroidered lapels.
    coll('04 | Cross collar lapels and floating sashes')
    def ribbon(name,fn,material,nu=16,nv=80):
        b=Batch(name,material);gridmesh(b,fn,nu,nv);b.finish(sub=1,solid=.012)
        edge=Batch(name+' | gold piping',thread)
        for u in [0,1]:edge.tube([fn(u,i/120)+Vector((0,-.006,0)) for i in range(121)],.005,6)
        edge.finish()
    def crosswrap(u,t):
        return Vector((-.19+.58*t+(u-.5)*.19,-.32-.09*sin(pi*t)-.025,4.18-.97*t))
    ribbon('Collar | diagonal overlapping inner wrap',crosswrap,ivory if old else lining)
    for side in [-1,1]:
        def lapel(u,t,side=side):
            width=.13 if old else .14
            x=side*(.17+.30*t)+(u-.5)*width
            if side==1:x=.17-.54*t+(u-.5)*width
            y=-.31-.16*sin(pi*t*.8)-.03
            z=4.16-1.18*t
            return Vector((x,y,z))
        ribbon('Collar '+str(side)+' | embroidered silk',lapel,accent)
        e=Batch('Collar '+str(side)+' | brocade vines',thread);vine(e,lambda u,t:lapel(u,t)+Vector((0,-.012,0)),.5,.05,.5,.95,.30);e.finish()
        def sash(u,t,side=side):
            x=side*(.27+.30*t+.12*sin(t*5))+(u-.5)*(.18+.15*t)
            y=-.41-.30*t+.10*sin(t*6+side)
            z=3.04-2.39*t+.10*sin(u*pi)*t
            return Vector((x,y,z))
        ribbon('Long hanging lapel '+str(side),sash,accent)
        e=Batch('Long lapel '+str(side)+' | gold scrollwork',thread)
        for t in [.18,.35,.52,.69,.86]:motif(e,lambda u,t:sash(u,t)+Vector((0,-.014,0)),.5,t,.30,.035)
        vine(e,lambda u,t:sash(u,t)+Vector((0,-.014,0)),.18,.06,.18,.94,.10);e.finish()

    # Pose-specific flowing sleeves and independent finger anatomy.
    coll('05 | Wide sleeves cuffs and shoulder armor')
    wrists={-1:Vector((-1.24,-.23,3.37 if old else 4.03)),1:Vector((1.30,-.34,3.83) if old else (.77,-.47,3.26))}
    for side in [-1,1]:
        start=Vector((side*.48,0,3.99));end=wrists[side]
        def sleeve(u,t,side=side,start=start,end=end):
            a=u*TAU;cen=start.lerp(end,t);h=.22+.78*t**1.1
            cen.z-=(h+.015)*t
            x=cen.x+side*.26*(1-sin(a))*t*t+.035*sin(a*9+t*8)*t
            y=cen.y+(.23+.12*t)*cos(a)+.025*sin(a*12+t*13)*t
            z=cen.z+h*sin(a)+.035*sin(t*19+a*3)*(1-t)*t
            return Vector((x,y,z))
        s=Batch('Sleeve '+str(side)+' | outer draped silk',outer);gridmesh(s,sleeve,90,55);s.finish(sub=1,solid=.018)
        si=Batch('Sleeve '+str(side)+' | visible inner lining',lining if old else teal)
        gridmesh(si,lambda u,t:sleeve(u,.72+.28*t)+Vector((0,0,.012)),90,18);si.finish(sub=1,solid=.008)
        ed=Batch('Sleeve '+str(side)+' | sewn gold edge',thread);ed.tube([sleeve(i/150,1) for i in range(151)],.008,8);ed.finish()
        em=Batch('Sleeve '+str(side)+' | cloud embroidery',thread)
        def sm(u,t):return sleeve(u,t)+Vector((0,-.035,0))
        for t in [.55,.72,.88]:motif(em,sm,.49,t,.07,.045)
        vine(em,sm,.49,.22,.49,.93,.06);em.finish()
        # Shoulder mantles with curved solid silhouettes and gold edge.
        sh=Batch('Shoulder '+str(side)+' | shaped mantle',accent if old else ivory)
        def shoulder(u,t):
            a=-pi*.75+u*pi*1.5
            return Vector((side*(.30+t*.40),.20*sin(a)*(1+.4*t),4.02+.08*sin(pi*t)-.15*(abs(sin(a)))+.08*t))
        gridmesh(sh,shoulder,32,20);sh.finish(sub=1,solid=.025)
        shg=Batch('Shoulder '+str(side)+' | filigree edging',gold)
        shg.tube([shoulder(i/60,1) for i in range(61)],.013,8)
        for t in [.25,.45,.65,.85]:shg.tube([shoulder(i/40,t)+Vector((0,0,.018)) for i in range(41)],.004,5)
        shg.finish()

    coll('06 | Posed hands fingers nails')
    def hand(side,wrist,direction,spread=.6,grip=False):
        forward=Vector(direction).normalized();normal=Vector((0,-1,0));wide=forward.cross(normal).normalized();normal=wide.cross(forward).normalized()
        def hp(x,y,z):return wrist+wide*x+normal*y+forward*z
        b=Batch('Hand '+str(side)+' | palm and five digits',skin)
        # Anatomical palm mesh with a narrow wrist and padded metacarpals.
        vv=[]
        for j in range(15):
            t=j/14;ww=.052+.040*sin(pi*t*.82);th=.029+.014*sin(pi*t)
            for k in range(24):
                a=k*TAU/24;vv.append(hp(ww*cos(a),th*sin(a),t*.20))
        b.mesh(vv,[(j*24+i,j*24+(i+1)%24,(j+1)*24+(i+1)%24,(j+1)*24+i) for j in range(14) for i in range(24)])
        nails=Batch('Hand '+str(side)+' | natural nails',nail)
        for finger in range(4):
            x=(finger-1.5)*.043;length=[.18,.205,.19,.145][finger];pts=[];rr=[]
            for k in range(25):
                t=k/24;xx=x+(finger-1.5)*spread*.036*t
                zz=.18+length*(sin(t*pi*.65)/sin(pi*.65) if grip else t)
                yy=-.10*sin(t*pi*.8) if grip else -.014*sin(t*pi)
                pts.append(hp(xx,yy,zz));rr.append(.021*(1-.48*t)+.004*sin(pi*t*3)**2)
            b.tube(pts,sides=10,radii=rr);b.sphere(pts[-1],rr[-1],seg=12,rings=8)
            nails.sphere(Vector(pts[-3])+normal*.010,.017,scale=(.65,.22,1.0),seg=12,rings=8)
        pts=[hp(-.055-.11*t,.018-.025*t,.075+.12*t) for t in [k/22 for k in range(23)]]
        b.tube(pts,sides=12,radii=[.028*(1-.4*k/22) for k in range(23)]);b.sphere(pts[-1],.016,seg=12,rings=8)
        nails.sphere(Vector(pts[-2])+normal*.012,.018,scale=(.7,.2,1),seg=12,rings=8)
        ob=b.finish(sub=1);nails.finish();ob['digits']=5
    hand(-1,wrists[-1],(-.12,-.08,1) if not old else (-.12,0,.75),.6,old)
    hand(1,wrists[1],(.66,-.05,.65) if old else (-.78,-.10,.62),.65)

    # Sash, jeweled buckle, jade discs and silk thread tassels.
    coll('07 | Belt jade jewelry chains and tassels')
    belt=Batch('Belt | layered woven sash',accent)
    gridmesh(belt,lambda u,t:Vector(((.43+.02*sin(t*12))*sin(u*TAU),-(.32+.025*sin(t*12))*cos(u*TAU),2.93+t*.26)),100,16);belt.finish(sub=1,solid=.02)
    metal=Batch('Jewelry | chased gold settings and chains',gold);gems=Batch('Jewelry | jade stones and pierced medallion',jade)
    for j in range(3):
        metal.tube([(.46*sin(t),-.35*cos(t),2.98+j*.075+.025*sin(t*2+j)) for t in [i*TAU/100 for i in range(101)]],.012,8)
    buckle=(0,-.385,3.065)
    for rr in [.12,.16]:
        metal.tube([(rr*cos(t)*(1+.2*cos(4*t)),-.39,3.065+rr*.73*sin(t)*(1+.2*cos(4*t))) for t in [i*TAU/100 for i in range(101)]],.010,7)
    gems.sphere((0,-.415,3.065),.064,scale=(1,.45,1),seg=32,rings=20)
    for s in [-1,1]:
        for k in range(3):
            metal.tube(bezier((s*.08,-.4,3.06),(s*.20,-.43,3.18+k*.025),(s*.30,-.4,3.13),(s*(.34+k*.035),-.36,3.08)),.008,6)
    # Open jade bi disc, rather than a solid green cylinder.
    disc=(.09,-.50,2.68);gems.tube([(disc[0]+.10*cos(t),disc[1],disc[2]+.10*sin(t)) for t in [i*TAU/72 for i in range(73)]],.032,12)
    for k in range(8):
        a=k*TAU/8;metal.tube([(disc[0]+r*cos(a),disc[1]-.033,disc[2]+r*sin(a)) for r in [.075,.09,.11]],.004,5)
    for k in range(8):ring(metal,(.09,-.49,2.99-k*.035),.017,.004)
    for k in range(6):ring(metal,(.09,-.51,2.54-k*.035),.015,.004)
    gems.sphere((.09,-.51,2.31),.035,seg=24,rings=14)
    metal.lathe([(.015,0),(.035,.025),(.035,.06),(.02,.09)],(.09,-.51,2.18),24)
    tass=Batch('Tassels | hundreds of separate silk threads',thread if old else teal)
    for k in range(170):
        a=random.random()*TAU;r=.028*random.random();length=random.uniform(.43,.54)
        pts=[(.09+r*cos(a)*(1+3*t)+.13*t*t,-.51+r*sin(a)*(1+2*t)-.06*t*t,2.20-length*t) for t in [i/14 for i in range(15)]]
        tass.tube(pts,.0023,4)
    # Shoulder chains and hanging jade drops.
    for s in [-1,1]:
        for k in range(14):
            t=k/13;ring(metal,(s*(.36+.25*t),-.25+.03*sin(pi*t),4.01-.25*t),.023,.004)
        gems.sphere((s*.61,-.25,3.66),.045,scale=(.5,.5,1.8),seg=16,rings=10)
    metal.finish();gems.finish();tass.finish()

    # Boots: shaped soles, uppers and ankle cuffs with embroidery.
    coll('08 | Boots leather soles and embroidery')
    for s in [-1,1]:
        x=s*.29;y=-.10 if s<0 else .04
        bb=Batch('Boot '+str(s)+' | sculpted upper',purple if old else ivory)
        bb.sphere((x,y-.12,.17),.17,scale=(.73,1.62,.60),seg=32,rings=20)
        bb.lathe([(.11,.18),(.105,.30),(.095,.58),(.13,.75)],(x,y,0),40);bb.finish(sub=1)
        so=Batch('Boot '+str(s)+' | leather sole',sole);so.sphere((x,y-.13,.085),.17,scale=(.78,1.65,.19),seg=32,rings=14);so.finish()
        be=Batch('Boot '+str(s)+' | gold vine embroidery',thread)
        for sign in [-1,1]:be.tube([(x+sign*(.035+.03*sin(t*12)),y-.103-.05*(1-t),.18+.48*t) for t in [i/50 for i in range(51)]],.006,6)
        be.tube([(x+.12*cos(t),y-.13+.25*sin(t),.11) for t in [i*TAU/80 for i in range(81)]],.006,6);be.finish()

    # Hair cap, swept locks, long flowing strands and half-up topknot.
    coll('09 | Flowing hair topknot and beard')
    hc=Vector((0,.005,4.59));hairrot=rot
    def HT(p):return rot@(Vector(p)-Vector((0,0,4.15)))+Vector((0,0,4.15))
    cap=Batch('Hair | sculpted scalp cap',hair)
    def scalp(u,t):
        a=u*TAU;limit=1.42 if cos(a)>.5 else 2.18
        phi=.025+(limit-.025)*t
        return HT((.270*sin(phi)*sin(a),-.055-.405*sin(phi)*cos(a),4.60+.315*cos(phi)))
    gridmesh(cap,scalp,100,35);cap.finish(sub=1,solid=.012)
    locks=Batch('Hair | swept sculpted locks',hair);strands=Batch('Hair | fine continuous strands',hairfine)
    for k in range(100):
        a=TAU*k/100
        pts=[scalp((k/100+.055*sin(pi*t))%1,t) for t in [.08+i*.92/45 for i in range(46)]]
        strands.tube(pts,.0018 if old else .0013,4)
    for side in [-1,1]:
        for k in range(23):
            q=k/22;start=HT((side*(.015+.12*q),-.17,4.91-.025*q))
            end=HT((side*(.23+.015*q),-.27,4.44-.19*q))
            pts=bezier(start,HT((side*.27,-.52,4.89-.09*q)),HT((side*.32,-.47,4.64)),end,44)
            locks.tube(pts,sides=8,radii=[.018*(sin(pi*i/44)**.5)+.001 for i in range(45)],flat=.5)
            strands.tube([p+Vector((0,-.008,.002)) for p in pts],.0015,4)
    for k in range(100):
        a=pi*.45+(pi*1.10)*k/99
        start=HT((.23*sin(a),-.25*cos(a),4.68+.13*sin(a*2)))
        shift=.50 if old else .36
        end=Vector((start.x+shift+.25*sin(k*.23),.46+.10*sin(k*.71),3.12+.34*sin(k*.31)))
        pts=bezier(start,start+Vector((.05,.23,-.34)),end+Vector((.40,.13,.45)),end,60)
        locks.tube(pts,sides=7,radii=[(.018+.008*sin(k))*(sin(pi*(.02+.98*i/60))**.45)+.001 for i in range(61)],flat=.42)
        for f in range(3):strands.tube([p+Vector(((f-1)*.005,-.006,.003)) for p in pts],.0013,4)
    bun=Batch('Hair | half-up topknot',hair);bun.sphere(HT((0,.12,5.00)),.17,scale=(1,.8,1.3),seg=40,rings=28);bun.finish()
    for k in range(55):
        a=k*TAU/55;strands.tube([HT((.17*cos(a)*sin(t),.12+.14*sin(a)*sin(t),5.0+.22*cos(t))) for t in [.07+j*(pi-.14)/40 for j in range(41)]],.0015,4)
    if old:
        beard=Batch('Beard | layered silver strands and moustache',hairfine)
        for k in range(180):
            q=(k/179-.5)*2;start=HT((q*.14,-.34+.05*abs(q),4.37+.025*abs(q)))
            end=HT((q*.045+.10,-.34,3.66+.18*abs(q)))
            pts=bezier(start,start+Vector((q*.07,-.08,-.21)),end+Vector((.12,-.02,.22)),end,50)
            beard.tube(pts,sides=5,radii=[.0048*(1-i/50)**.5+.00035 for i in range(51)])
        for s in [-1,1]:
            for k in range(30):
                pts=bezier(HT((s*.015,-.405,4.40+k*.0007)),HT((s*.075,-.44,4.43)),HT((s*.14,-.41,4.32)),HT((s*.15,-.35,4.23-k*.002)),35)
                beard.tube(pts,sides=5,radii=[.0035*(1-i/35)+.0004 for i in range(36)])
        beard.finish()
    locks.finish();strands.finish()

    coll('10 | Ornate hair crown and silk ribbons')
    cr=Batch('Crown | gold filigree',gold);cg=Batch('Crown | jade cabochon',jade)
    for rr in [.155,.19]:cr.tube([HT((rr*cos(t),.10+rr*.75*sin(t),4.99)) for t in [i*TAU/80 for i in range(81)]],.012,8)
    cg.sphere(HT((0,-.095,5.03)),.075,scale=(1,.5,1.1),seg=32,rings=20)
    for s in [-1,1]:
        for k in range(4):
            pts=bezier(HT((s*.025,-.08,4.98)),HT((s*(.15+k*.03),-.08,5.03)),HT((s*(.15+k*.015),.02,5.22+k*.018)),HT((s*.04,.06,5.25)),32)
            cr.tube(pts,.009,7)
    cr.finish();cg.finish()
    for s in [-1,1]:
        def hairribbon(u,t,s=s):
            return HT((s*.13+.58*t+.22*sin(t*5+s)+(u-.5)*.085,.21+.18*t+.12*sin(t*6),4.95-1.23*t+.20*sin(t*7+s)))
        ribbon('Hair ribbon '+str(s),hairribbon,thread if old else teal,12,70)

    # A real jade staff for the elder, floating oracle card for the young scholar.
    coll('11 | Jade staff and luminous talismans')
    if old:
        st=Batch('Staff | marbled jade shaft',jade);sg=Batch('Staff | gold dragon filigree',gold)
        sx,sy=-1.28,-.22
        st.tube([(sx+.022*sin(t*12),sy+.015*sin(t*9),.12+4.33*t) for t in [i/140 for i in range(141)]],.055,14)
        for z in [.14,.33,1.15,2.10,3.05,4.17]:
            sg.lathe([(.057,0),(.075,.02),(.078,.055),(.060,.08)],(sx,sy,z),32)
            for s in [-1,1]:sg.tube([(sx+.067*cos(t),sy+.067*sin(t),z+.05+s*.12*(t/TAU)) for t in [i*TAU/60 for i in range(61)]],.008,6)
        # Sweeping jade ruyi/dragon crest around a floating jade pearl.
        pts=[]
        for k in range(121):
            t=k/120;a=-pi/2+TAU*1.28*t;r=.09+.27*sin(pi*t*.82)
            pts.append((sx+r*cos(a),sy,4.43+.49*t+.26*sin(a)))
        st.tube(pts,sides=14,radii=[.072+.025*sin(pi*i/120) for i in range(121)])
        st.sphere((sx-.01,sy,4.70),.13,seg=40,rings=28)
        for k in range(20):
            t=k/19;p=Vector(pts[int(t*120)])
            sg.tube([p+Vector((.08*cos(a),-.075,.08*sin(a))) for a in [j*pi*1.7/25 for j in range(26)]],.007,5)
        sg.tube(bezier((sx-.16,sy,4.94),(sx-.06,sy-.03,5.18),(sx+.26,sy,5.10),(sx+.27,sy,4.92)),.021,9)
        st.finish();sg.finish()
        beads=Batch('Staff | jade beads and gold tassel',gold)
        for k in range(5):beads.sphere((sx-.28,sy,4.42-k*.07),.025,seg=16,rings=10)
        for k in range(110):
            a=k*TAU/110;rr=.021*random.random()
            beads.tube([(sx-.28+rr*cos(a)*(1+2*t)-.05*t*t,sy+rr*sin(a)*(1+2*t),4.10-.48*t) for t in [i/18 for i in range(19)]],.002,4)
        beads.finish()
    tal=Batch('Talismans | solid floating plates',paper);tg=Batch('Talismans | emissive borders and glyphs',glow)
    positions=[(-1.30,-.28,4.72)] if not old else [(1.29,-.26,4.35),(1.62,-.11,4.64),(1.48,.03,4.92)]
    for idx,(x,y,z) in enumerate(positions):
        w=.26;h=.43;tal.box((x,y,z),(w,.018,h))
        tg.tube([(x+dx,y-.015,z+dz) for dx,dz in [(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2),(-w/2,-h/2)]],.006,6)
        if not old:
            cu=bpy.data.curves.new('Oracle question mark','FONT');cu.body='?';cu.size=.29;cu.align_x='CENTER';cu.align_y='CENTER';cu.extrude=.002;cu.materials.append(glow)
            ob=bpy.data.objects.new('Oracle | question glyph',cu);C.objects.link(ob);ob.location=(x,y-.025,z);ob.rotation_euler=(pi/2,0,0)
        else:
            tg.tube([(x+.025*sin(t*TAU*2),y-.025,z-.15+.3*t) for t in [i/45 for i in range(46)]],.010,7)
            for j in range(4):tg.tube([(x-.055,y-.025,z-.10+j*.065),(x+.055,y-.025,z-.06+j*.065)],.007,6)
        tg.tube([(x+(.28+.035*sin(t*3))*cos(t),y+.14*sin(t),z-.34+.11*t) for t in [i*TAU/100 for i in range(101)]],.004,5)
    tal.finish(bevel=.008);tg.finish()

    # Dedicated character studio, cameras and render settings.
    coll('12 | Studio lighting and inspection cameras')
    scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=True
    pref=bpy.context.preferences.addons['cycles'].preferences;pref.compute_device_type='OPTIX';pref.get_devices()
    for d in pref.devices:d.use=d.type=='OPTIX'
    scene.cycles.device='GPU'
    world=bpy.data.worlds.new('Warm charcoal studio');scene.world=world;world.use_nodes=True;world.node_tree.nodes.get('Background').inputs[0].default_value=(.055,.07,.065,1);world.node_tree.nodes.get('Background').inputs[1].default_value=.45
    def aim(ob,target):ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler()
    for name,pos,power,color,size in [('Key',(-4,-6,8),900,(1,.84,.67),5),('Fill',(4,-4,5),650,(.64,.81,1),4),('Hair rim',(1,4,6),1100,(1,.75,.43),3),('Back fill',(-3,3,3),400,(.6,.83,1),4)]:
        d=bpy.data.lights.new(name,'AREA');d.energy=power;d.color=color;d.shape='DISK';d.size=size;o=bpy.data.objects.new(name,d);C.objects.link(o);o.location=pos;aim(o,(0,0,2.7))
    for idx,(name,pos,target,scale) in enumerate([('Hero',(5,-23,5.2),(0,0,2.65),5.95),('Back',(-6,23,6),(0,0,2.65),5.95),('Portrait',(2,-12,5.0),(0,-.1,4.5),1.5)]):
        d=bpy.data.cameras.new(name);o=bpy.data.objects.new('CAM | '+name,d);C.objects.link(o);o.location=pos;aim(o,target);d.type='ORTHO';d.ortho_scale=scale
        if idx==0:scene.camera=o
    scene.render.resolution_x=1000;scene.render.resolution_y=1500;scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGBA';scene.view_settings.view_transform='AgX'
    ng=bpy.data.node_groups.new('Restrained talisman glow','CompositorNodeTree');ng.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
    rl=ng.nodes.new('CompositorNodeRLayers');gl=ng.nodes.new('CompositorNodeGlare');gl.inputs['Type'].default_value='Fog Glow';gl.inputs['Quality'].default_value='High';gl.inputs['Strength'].default_value=.55;gl.inputs['Size'].default_value=.32
    out=ng.nodes.new('NodeGroupOutput');ng.links.new(rl.outputs['Image'],gl.inputs['Image']);ng.links.new(gl.outputs['Image'],out.inputs[0]);scene.compositing_node_group=ng
    scene['character_id']=slug;scene['reference']='User supplied single view; hidden surfaces reconstructed.';scene['source_head']='MakeHuman hm08 CC0 with Asian male age morph; see assets/LICENSE.ASSETS.md'
    for screen in bpy.data.screens:
        for ar in screen.areas:
            if ar.type=='VIEW_3D':ar.spaces.active.region_3d.view_perspective='CAMERA';ar.spaces.active.region_3d.view_camera_zoom=18;ar.spaces.active.overlay.show_overlays=False;ar.spaces.active.shading.type='MATERIAL'
    scene.render.filepath=str(ROOT/'renders'/f'{slug}_hero.png')
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/f'{slug}.blend'),compress=True)
    print('SAVED CHARACTER',slug,len(scene.objects),'objects',flush=True)
    if '--render' in sys.argv:bpy.ops.render.render(write_still=True)

if __name__=='__main__':
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    build('--elder' in args)
