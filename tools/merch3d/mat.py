import bpy
def cloth_mat(name,seams=None,base=(.014,.014,.0155),layers=(),sheen=.35,rough=.82,bump=.42,scale=620,rib=None,inside=None):
    """layers: (файл, вузол uv(vec)->(u,v,маска))"""
    sheen*=.15; base=tuple(v*.62 for v in base)   # справжній чорний: без сивого ворсу
    m=bpy.data.materials.new(name); m.use_nodes=True; N=m.node_tree; n=N.nodes; L=N.links; P=n['Principled BSDF']
    P.inputs['Roughness'].default_value=rough; P.inputs['Sheen Weight'].default_value=sheen; P.inputs['Sheen Roughness'].default_value=.45; P.inputs['Specular IOR Level'].default_value=.35
    def at(a): x=n.new('ShaderNodeAttribute'); x.attribute_name=a; return x
    def math_(op,a,b=None,c=None,cl=False):
        x=n.new('ShaderNodeMath'); x.operation=op; x.use_clamp=cl
        for i,v in enumerate((a,b,c)):
            if v is None: continue
            if hasattr(v,'links') or hasattr(v,'is_output'): L.new(v,x.inputs[i])
            else: x.inputs[i].default_value=v
        return x.outputs[0]
    p0=at('P0'); s=n.new('ShaderNodeSeparateXYZ'); L.new(p0.outputs['Vector'],s.inputs[0]); n0=at('N0'); sn=n.new('ShaderNodeSeparateXYZ'); L.new(n0.outputs['Vector'],sn.inputs[0])
    X,Y,Z=s.outputs; NX,NY,NZ=sn.outputs
    col=n.new('ShaderNodeRGB'); col.outputs[0].default_value=(*base,1); C=col.outputs[0]; artA=None
    env=dict(m=math_,X=X,Y=Y,Z=Z,NX=NX,NY=NY,NZ=NZ,at=at)
    for f,uv in layers:
        u,v,mask=uv(env); cb=n.new('ShaderNodeCombineXYZ'); L.new(u,cb.inputs[0]); L.new(v,cb.inputs[1])
        t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f); t.extension='CLIP'; t.interpolation='Cubic'; L.new(cb.outputs[0],t.inputs[0])
        a=math_('MULTIPLY',t.outputs['Alpha'],mask); x=n.new('ShaderNodeMix'); x.data_type='RGBA'; L.new(a,x.inputs['Factor']); L.new(C,x.inputs[6]); L.new(t.outputs['Color'],x.inputs[7]); C=x.outputs[2]
        artA=a if artA is None else math_('MAXIMUM',artA,a)
    if inside:
        g=n.new('ShaderNodeNewGeometry'); x=n.new('ShaderNodeMix'); x.data_type='RGBA'; L.new(g.outputs['Backfacing'],x.inputs['Factor']); L.new(C,x.inputs[6]); x.inputs[7].default_value=(*inside,1); C=x.outputs[2]
    L.new(C,P.inputs['Base Color'])
    ns=n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value=scale; ns.inputs['Detail'].default_value=2; L.new(p0.outputs['Vector'],ns.inputs['Vector'])
    h=ns.outputs[0]
    if rib:
        ub=at('uvb'); sb=n.new('ShaderNodeSeparateXYZ'); L.new(ub.outputs['Vector'],sb.inputs[0]); w=math_('SINE',math_('MULTIPLY',sb.outputs[0],6.2832/rib)); h=math_('ADD',math_('MULTIPLY',w,1.6),h)
    n2=n.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=34; n2.inputs['Detail'].default_value=7; n2.inputs['Roughness'].default_value=.62; n2.inputs['Distortion'].default_value=.6; L.new(p0.outputs['Vector'],n2.inputs['Vector'])
    vz=n.new('ShaderNodeTexWave'); vz.inputs['Scale'].default_value=170; vz.inputs['Distortion'].default_value=1.2; vz.bands_direction='X'; L.new(p0.outputs['Vector'],vz.inputs['Vector'])
    if not rib: h=math_('ADD',math_('ADD',h,math_('MULTIPLY',vz.outputs[1],.35)),math_('MULTIPLY',n2.outputs[0],5.))
    if seams:
        for w,k in seams(env):   # w: відстань до шва в метрах
            g_=math_('SUBTRACT',1.,math_('DIVIDE',math_('ABSOLUTE',w),.0016),None,True); h=math_('SUBTRACT',h,math_('MULTIPLY',math_('MULTIPLY',g_,k),4.))
    # меланж: нитки трохи різні
    mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs['Factor'].default_value=1.; cr=n.new('ShaderNodeCombineColor'); q_=math_('ADD',.72,math_('MULTIPLY',ns.outputs[0],.56))
    for i in range(3): L.new(q_,cr.inputs[i])
    old=P.inputs['Base Color'].links[0].from_socket; L.new(old,mx.inputs[6]); L.new(cr.outputs[0],mx.inputs[7]); L.new(mx.outputs[2],P.inputs['Base Color'])
    b=n.new('ShaderNodeBump'); b.inputs['Strength'].default_value=bump if not rib else .55; b.inputs['Distance'].default_value=.0012; L.new(h,b.inputs['Height']); L.new(b.outputs[0],P.inputs['Normal'])
    if artA is not None:
        r=math_('SUBTRACT',rough,math_('MULTIPLY',artA,.28)); L.new(r,P.inputs['Roughness']); sh=math_('MULTIPLY',math_('SUBTRACT',1.,artA),sheen); L.new(sh,P.inputs['Sheen Weight'])
    return m
def finish(o,sub=2,thick=.0022):
    if thick:
        s=o.modifiers.new('t','SOLIDIFY'); s.thickness=thick; s.offset=0
    m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=sub
