"""Orthographic projection of a Blender foliage mesh to three packed textures."""
import bpy
import numpy as np
from math import sin, cos


def project(mesh, faces, data, N, out, names):
    # Orthographic Z-buffer bake from the evaluated Blender mesh. Interpolate
    # smooth split-leaf normals in the tangent space of the receiving XY plane.
    xyz = np.array([v.co[:] for v in mesh.vertices])*N/2
    norm = np.array([v.normal[:] for v in mesh.vertices])
    norm[norm[:,2]<0] *= -1
    attrs = np.column_stack((data,norm))
    buf = np.zeros((N,N,9),'f')
    depth = np.full((N,N),-1e6)
    layers = np.zeros((N,N),'i')
    for tri in np.asarray(faces):
        p,q,r = xyz[tri]
        x0,y0 = np.floor(np.minimum(np.minimum(p,q),r)[:2]).astype(int)
        x1,y1 = np.ceil(np.maximum(np.maximum(p,q),r)[:2]).astype(int)
        a,b = q-p,r-p
        det = a[0]*b[1]-b[0]*a[1]
        if abs(det)<.001:
            continue
        y,x = np.ogrid[y0:y1,x0:x1]
        x,y = x+.5-p[0],y+.5-p[1]
        s,t = (x*b[1]-y*b[0])/det,(y*a[0]-x*a[1])/det
        inside = (s>=0)&(t>=0)&(s+t<=1)
        z = p[2]+a[2]*s+b[2]*t
        box = np.s_[y0:y1,x0:x1]
        layers[box] += inside
        keep = inside & (z>depth[box])
        if keep.any():
            depth[box][keep] = z[keep]
            u,v,w = attrs[tri]
            buf[box][keep] = u+(v-u)*s[keep,None]+(w-u)*t[keep,None]
    alpha = layers>0
    # A local hemisphere visibility estimate from the projected high-poly surface.
    ao = np.zeros_like(depth)
    for i in range(16):
        d = 4+i%4*4
        delta = np.roll(depth,(round(d*sin(i*2.4)),round(d*cos(i*2.4))),(0,1))-depth
        ao += np.clip(delta/d,0,1)*np.exp(-np.maximum(0,delta)/64)
    buf[:,:,5] *= (1-.55*ao/16)
    buf[:,:,4] /= np.maximum(1,layers)**.26
    valid = alpha.copy()
    for i in range(9):
        for axis in (0,1):
            for step in (-1,1):
                border = np.roll(valid,step,axis)&~valid
                buf[border] = np.roll(buf,step,axis)[border]
                valid |= border

    def bake(name, rgb, mask):
        img = bpy.data.images.new(name,width=N,height=N,alpha=True,float_buffer=False)
        img.colorspace_settings.name = 'Non-Color'
        img.alpha_mode = 'CHANNEL_PACKED'
        img.pixels.foreach_set(np.dstack((rgb,mask)).astype('f').ravel())
        img.filepath_raw = str(out/(name+'.png'))
        img.file_format = 'PNG'
        img.save()

    bake(names[0],buf[:,:,:3],alpha)
    bake(names[1],.5+.5*buf[:,:,6:9],np.ones_like(depth))
    bake(names[2],buf[:,:,[5,3,4]],np.ones_like(depth))
    print('BAKED',len(faces),'triangles, coverage',alpha.mean())
