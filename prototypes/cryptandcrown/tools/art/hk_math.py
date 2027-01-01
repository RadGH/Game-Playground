"""Small vector helpers shared by the shape kit and the rigs."""
import math
import numpy as np

def V(*a): return np.array(a if len(a) > 1 else a[0], float)
def norm(v):
    v = np.asarray(v, float); n = np.linalg.norm(v); return v / n if n > 1e-9 else v
def rx(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], float)
def ry(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], float)
def rz(d): c, s = math.cos(math.radians(d)), math.sin(math.radians(d)); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], float)
def aim(d, up=(0, 0, 1)):
    """Turns a shape built along +Z so that it points along d; its -Y side turns away from `up`."""
    z = norm(d); u = V(*up)
    if abs(z @ norm(u)) > .98: u = V(0, 1, 0) if abs(z[1]) < .9 else V(0, 0, 1)
    x = norm(np.cross(u, z)); y = np.cross(z, x)
    return np.stack([x, y, z], 1)
