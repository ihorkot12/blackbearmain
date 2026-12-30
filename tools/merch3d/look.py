import sys; sys.path.insert(0,'/tmp/w3'); import bpy,math
from mathutils import Vector
def stage(res=(900,1200),samples=48,h=.72,cz=None,dist=3.4,lens=85,flat=False):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=samples; sc.cycles.use_denoising=True
    sc.cycles.max_bounces=5; sc.cycles.use_adaptive_sampling=True; sc.cycles.adaptive_threshold=.03; sc.render.resolution_x,sc.render.resolution_y=res; sc.render.resolution_percentage=100
    sc.render.film_transparent=True; sc.view_settings.view_transform='Khronos PBR Neutral'; sc.view_settings.look='None'; sc.view_settings.exposure=.15; sc.render.use_persistent_data=True
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.55,.62,1); w.node_tree.nodes['Background'].inputs[1].default_value=.16
    cz=h/2 if cz is None else cz
    def area(loc,to,sx,sy,p,c=(1,1,1)):
        l=bpy.data.lights.new('a','AREA'); l.shape='RECTANGLE'; l.size=sx; l.size_y=sy; l.energy=p; l.color=c
        o=bpy.data.objects.new('a',l); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
    T=(0,0,cz); k=(h/.72)**2; q=h/.72
    area((-1.1*q,-1.5*q,cz+1.0*q),T,.9*q,1.2*q,62*k,(1,.98,.95))      # ключ
    area((1.5*q,-.9*q,cz+.2*q),T,.4*q,1.6*q,24*k,(.86,.93,1))      # заповнення
    area((-1.2*q,1.2*q,cz+.4*q),T,.3*q,1.8*q,46*k)                 # контур
    area((1.2*q,1.2*q,cz+.4*q),T,.3*q,1.8*q,46*k,(1,.96,.94))
    area((0,.5*q,cz+1.6*q),T,1.2*q,.4*q,16*k)
    c=bpy.data.cameras.new('c'); c.lens=lens; c.sensor_fit='VERTICAL'; co=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(co); co.location=(0,-dist*q,cz+.12*q); co.rotation_euler=(Vector(T)-co.location).to_track_quat('-Z','Y').to_euler(); sc.camera=co
    return sc
def shot(sc,o,deg,f):
    for x in (o if isinstance(o,list) else [o]): x.rotation_euler=(0,0,math.radians(deg))
    sc.render.filepath=f; bpy.ops.render.render(write_still=True)
