from look import *; from mat import *; import sys,time
bpy.ops.wm.open_mainfile(filepath='tee.blend'); o=bpy.data.objects['tee']; col=bpy.data.objects['collar']
W,H,Z0=.72,.88,-.10
fr=lambda e:(e['m']('ADD',e['m']('DIVIDE',e['X'],W),.5),e['m']('DIVIDE',e['m']('SUBTRACT',e['Z'],Z0),H),e['m']('DIVIDE',e['m']('SUBTRACT',e['m']('MULTIPLY',e['NY'],-1.),.02),.42,None,True))
bk=lambda e:(e['m']('SUBTRACT',.5,e['m']('DIVIDE',e['X'],W)),e['m']('DIVIDE',e['m']('SUBTRACT',e['Z'],Z0),H),e['m']('DIVIDE',e['m']('SUBTRACT',e['NY'],.02),.42,None,True))
S=.20; d=(.544,-.839); e0=(.178,.598)
def sleeve(sg):
    def f(e):
        m=e['m']; u=m('ADD',m('DIVIDE',m('ADD',e['Y'],.030),S*sg),.5)
        along=m('ADD',m('MULTIPLY',m('SUBTRACT',m('MULTIPLY',e['X'],sg),e0[0]),d[0]),m('MULTIPLY',m('SUBTRACT',e['Z'],e0[1]),d[1]))
        return u,m('SUBTRACT',1.,m('DIVIDE',along,S)),m('MULTIPLY',m('GREATER_THAN',m('ADD',m('MULTIPLY',e['X'],sg),m('MULTIPLY',m('SUBTRACT',e['Z'],.598),.648)),.166),m('GREATER_THAN',m('MULTIPLY',e['NX'],sg),.15))
    return f
A='/tmp/w3/art/'
def seams(e):
    m=e['m']; ax=m('ABSOLUTE',e['X']); al=m('ADD',m('MULTIPLY',m('SUBTRACT',ax,e0[0]),d[0]),m('MULTIPLY',m('SUBTRACT',e['Z'],e0[1]),d[1])); arm=m('GREATER_THAN',ax,.19); bodyk=m('LESS_THAN',e['Z'],.1)
    rg=m('MULTIPLY',m('SUBTRACT',m('ADD',ax,m('MULTIPLY',m('SUBTRACT',.69,e['Z']),-.36)),.100),.9); up=m('GREATER_THAN',e['Z'],.44)   # реглан
    return [(m('SUBTRACT',e['Z'],.020),bodyk),(m('SUBTRACT',e['Z'],.026),bodyk),(m('SUBTRACT',al,.175),arm),(m('SUBTRACT',al,.169),arm),(rg,up)]
o.data.materials.clear(); o.data.materials.append(cloth_mat('tee',seams=seams,layers=[(A+'tee_f.png',fr),(A+'tee_b.png',bk),(A+'sl_r.png',sleeve(-1)),(A+'sl_l.png',sleeve(1))]))
col.data.materials.clear(); col.data.materials.append(cloth_mat('col',base=(.014,.014,.015),rib=.0032)); finish(o); finish(col,1,0)
for x in o.data.polygons: x.use_smooth=True
if __name__=='__main__':
    sc=stage((600,800),32,h=.80,cz=.33); t=time.time(); A_=(0,35) if len(sys.argv)<2 else []
    for a in A_: shot(sc,[o,col],a,f'/tmp/w3/p{a}.png')
    print('t',time.time()-t)
    from PIL import Image
    Wg=Image.new('RGB',(600*3,1600),(24,25,28))
    for i,a in enumerate(A_): x=Image.open(f'/tmp/w3/p{a}.png'); Wg.paste(x,((i%3)*600,(i//3)*800),x)
    Wg.save('/tmp/w3/p.jpg')

    if len(sys.argv)>1:
        import os; os.makedirs('/tmp/w3/ft',exist_ok=True); sc.render.resolution_x,sc.render.resolution_y=780,1040; sc.cycles.samples=11
        for i in range(60):
            f=f'/tmp/w3/ft/{i:03d}.png'
            if not os.path.exists(f): shot(sc,[o,col],i*6,f)
