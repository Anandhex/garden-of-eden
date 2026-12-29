"""which points lie within r of any of the others, with what Blender has"""
import numpy as np
from mathutils.kdtree import KDTree
def near(a,b,r):
    t=KDTree(len(b));[t.insert(p,i) for i,p in enumerate(b)];t.balance();return np.array([t.find(p)[2]<r for p in a])
