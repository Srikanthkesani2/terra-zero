"""Generate the locally bundled, tileable countryside PBR surfaces."""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2] / "src" / "assets" / "surfaces"
ROOT.mkdir(exist_ok=True)
N = 256
rng = np.random.default_rng(48192)

def gradient(grid):
    points = rng.normal(0,1,(grid,grid))
    ry, rx = np.indices((N,N)) * grid/N
    ix,iy=np.floor(rx).astype(int),np.floor(ry).astype(int)
    qx,qy=rx-ix,ry-iy
    qx=qx*qx*(3-2*qx)
    qy=qy*qy*(3-2*qy)
    low=points[iy,ix]*(1-qx)+points[iy,(ix+1)%grid]*qx
    high=points[(iy+1)%grid,ix]*(1-qx)+points[(iy+1)%grid,(ix+1)%grid]*qx
    return low*(1-qy)+high*qy

def image(name,values,fmt):
    data = np.clip(values,0,255).astype(np.uint8)
    Image.fromarray(data).save(ROOT / f"{name}.{fmt}",quality=87,optimize=True)

for name,base,strength in [("meadow",[117,133,83],17),("asphalt",[94,99,102],11),("loam",[114,92,66],28),
                           ("clay",[161,142,112],11),("roof",[101,87,70],13)]:
    rough = gradient(5)*.46+gradient(16)*.33+gradient(47)*.20+gradient(113)*.31
    grain = rng.normal(0,1,(N,N))
    signal = rough * strength + grain * (7 if name=="asphalt" else 4)
    if name=='roof':
        y,x=np.indices((N,N))
        tile=((y%32)<2)*-28+((x+(y//32)%2*16)%32<2)*-14
        signal+=tile
    albedo=np.asarray(base)+signal[:,:,None]
    image(name+'-albedo',albedo,'jpg')
    depth=rough*.35+grain*.055
    dx=np.roll(depth,-1,axis=1)-np.roll(depth,1,axis=1)
    dy=np.roll(depth,-1,axis=0)-np.roll(depth,1,axis=0)
    normal=np.stack((-dx,dy,np.ones_like(depth)),axis=-1)
    normal /= np.linalg.norm(normal,axis=-1,keepdims=True)
    image(name+'-normal',(normal*.5+.5)*255,'jpg')
