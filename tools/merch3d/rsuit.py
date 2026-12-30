from look import *; from mat import *; import sys,time
bpy.ops.wm.open_mainfile(filepath='suit.blend'); D=bpy.data.objects
W,Z0,H=.80,.80,.76; A='/tmp/w3/art/'
fr=lambda e:(e['m']('ADD',e['m']('DIVIDE',e['X'],W),.5),e['m']('DIVIDE',e['m']('SUBTRACT',e['Z'],Z0),H),e['m']('MULTIPLY',e['m']('LESS_THAN',e['NY'],-.12),e['m']('LESS_THAN',e['m']('ABSOLUTE',e['X']),.215)))
bk=lambda e:(e['m']('SUBTRACT',.5,e['m']('DIVIDE',e['X'],W)),e['m']('DIVIDE',e['m']('SUBTRACT',e['Z'],Z0),H),e['m']('MULTIPLY',e['m']('GREATER_THAN',e['NY'],.12),e['m']('LESS_THAN',e['m']('ABSOLUTE',e['X']),.215)))
S=.22
def sleeve(sg):
    def f(e):
        m=e['m']; u=m('ADD',m('DIVIDE',m('ADD',e['Y'],.012),S*sg),.5); v=m('DIVIDE',m('SUBTRACT',e['Z'],1.40-S),S)
        ax=m('ADD',.192,m('MULTIPLY',m('SUBTRACT',1.425,e['Z']),.27))
        return u,v,m('MULTIPLY',m('GREATER_THAN',m('SUBTRACT',m('MULTIPLY',e['X'],sg),ax),.0),m('GREATER_THAN',m('MULTIPLY',e['NX'],sg),.2))
    return f
def seams(e):
    m=e['m']; ax=m('ABSOLUTE',e['X']); rg=m('MULTIPLY',m('SUBTRACT',m('ADD',ax,m('MULTIPLY',m('SUBTRACT',1.50,e['Z']),-.36)),.112),.9); up=m('MULTIPLY',m('GREATER_THAN',e['Z'],1.21),m('LESS_THAN',e['Z'],1.49))
    hd=m('GREATER_THAN',e['Z'],1.50); nk=m('SUBTRACT',e['Z'],m('ADD',1.482,m('MULTIPLY',e['Y'],-.15)))
    return [(rg,up),(m('SUBTRACT',ax,.046),m('MULTIPLY',hd,m('GREATER_THAN',e['Y'],-.05))),(nk,m('LESS_THAN',ax,.13))]
_p=D['pants'].data
for v in _p.vertices:   # пояс штанів ховаємо глибше під резинку худі
    k=min(1,max(0,(v.co.z-.775)/.05)); v.co.x*=1-.085*k; v.co.y=.006+(v.co.y-.006)*(1-.115*k)
base=(.017,.017,.0185); rb=(.015,.015,.0165)
D['hoodie'].data.materials.clear(); D['hoodie'].data.materials.append(cloth_mat('hd',seams=seams,base=base,sheen=.5,bump=.5,layers=[(A+'hd_f.png',fr),(A+'hd_b.png',bk),(A+'hs_r.png',sleeve(-1)),(A+'hs_l.png',sleeve(1))]))
def side(e):
    m=e['m']; k=m('MULTIPLY',m('LESS_THAN',m('ABSOLUTE',m('SUBTRACT',e['Y'],m('MULTIPLY',m('SINE',m('MULTIPLY',m('SUBTRACT',e['Z'],.09),4.4)),-.002))),.0026),m('GREATER_THAN',m('MULTIPLY',e['NX'],m('SIGN',e['X'])),.3)); return m('ADD',.5,0.),m('ADD',.5,0.),k
def ps(e):
    m=e['m']; ax=m('ABSOLUTE',e['X']); kn=m('SUBTRACT',e['Z'],m('ADD',.40,m('MULTIPLY',ax,.45))); return [(kn,m('LESS_THAN',e['NY'],0.)),(m('SUBTRACT',m('SUBTRACT',ax,m('MULTIPLY',m('SUBTRACT',.86,e['Z']),.42)),.125),m('MULTIPLY',m('LESS_THAN',e['NY'],-.1),m('GREATER_THAN',e['Z'],.70)))]
D['pants'].data.materials.clear(); D['pants'].data.materials.append(cloth_mat('pt',seams=ps,base=base,sheen=.5,bump=.5,layers=[(A+'red.png',side)]))
rib=cloth_mat('rib',base=rb,rib=.0052,sheen=.4)
def solid(n,c,r,met=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(*c,1); p.inputs['Roughness'].default_value=r; p.inputs['Metallic'].default_value=met; return m
teeth=solid('teeth',(.16,.16,.17),.32,1.); N=teeth.node_tree; g=N.nodes.new('ShaderNodeAttribute'); g.attribute_name='uvb'; w=N.nodes.new('ShaderNodeTexWave'); w.bands_direction='Y'; w.inputs['Scale'].default_value=95; N.links.new(g.outputs['Vector'],w.inputs['Vector']); b=N.nodes.new('ShaderNodeBump'); b.inputs['Distance'].default_value=.0012; N.links.new(w.outputs[1],b.inputs['Height']); N.links.new(b.outputs[0],N.nodes['Principled BSDF'].inputs['Normal'])
tape=solid('tape',(.008,.008,.009),.7); red=solid('redm',(.55,.012,.018),.35); cordm=solid('cord',(.020,.020,.022),.75); objs=[]
for o in list(D):
    if o.type not in('MESH','CURVE'): continue
    objs.append(o); n=o.name
    if n in('hoodie','pants'): finish(o,2,.0032); [setattr(p,'use_smooth',True) for p in o.data.polygons]; continue
    o.data.materials.clear(); o.data.materials.append(rib if n.startswith('rib') else D['hoodie'].data.materials[0] if False else teeth if n=='zip_teeth' else tape if n=='zip_tape' else red if n.startswith(('pull','tip')) else cordm if n.startswith('cord') else cloth_mat('edge',base=base,sheen=.5))
    if n.startswith(('rib','hood_edge')): finish(o,1,0)
if __name__=='__main__':
    full=len(sys.argv)>1
    sc=stage((600,1050),28,h=1.70,cz=.855); t=time.time(); sc.camera.data.lens=106
    l=bpy.data.lights.new('in','POINT'); l.energy=1.1; l.shadow_soft_size=.05; q=bpy.data.objects.new('in',l); bpy.context.collection.objects.link(q); q.location=(0,-.01,1.60); objs.append(q); q.parent=None
    if not full:
        for a in (0,40,180): shot(sc,objs,a,f'/tmp/w3/s{a}.png')
        print('t',time.time()-t)
        from PIL import Image
        Wg=Image.new('RGB',(1800,1050),(24,25,28))
        for i,a in enumerate((0,40,180)): x=Image.open(f'/tmp/w3/s{a}.png'); Wg.paste(x,(i*600,0),x)
        Wg.save('/tmp/w3/s.jpg')
    else:
        import os; os.makedirs('/tmp/w3/fs',exist_ok=True); sc.render.resolution_x,sc.render.resolution_y=660,1155; sc.cycles.samples=11
        for i in range(48):
            f=f'/tmp/w3/fs/{i:03d}.png'
            if not os.path.exists(f): shot(sc,objs,i*7.5,f)
