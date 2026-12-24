"""Shapes that are cut and joined by the hundred thousand meet, now and then, in a way GEOS gives up at (TopologyException).
Importing this has each such operation done again with what differs by a hair: both shapes tidied, on a grid, then hardly wider.
"""
import numpy as np
import shapely
from shapely.geometry.base import BaseGeometry

HAIR = 1 / 1024

def _tidy(g, grid):
    each = lambda q: None if q is None else shapely.set_precision(shapely.make_valid(q), grid)
    return each(g) if g is None or isinstance(g, shapely.Geometry) else np.array([each(q) for q in np.asarray(g, object).ravel()], object)

def _wider(g):
    return shapely.buffer(g, HAIR, join_style='mitre')

def _sure(op):
    def done(*shapes, grid_size=None, **kw):
        try: return op(*shapes, grid_size=grid_size, **kw)
        except shapely.errors.GEOSException as e: failed = e
        # (Many at once: which of them it was is not told, so each is done by itself.)
        if len(shapes) == 2 and any(np.ndim(g) for g in shapes):
            a, b = np.broadcast_arrays(*(np.asarray(g, object) for g in shapes))
            return np.array([done(p, q, grid_size=grid_size, **kw) for p, q in zip(a.ravel(), b.ravel())], object).reshape(a.shape)
        grid = grid_size or HAIR
        snapped = lambda g: shapely.set_precision(g, grid) if grid_size else g
        for again in (
            lambda: op(*(_tidy(g, grid) for g in shapes), grid_size=grid_size, **kw),
            lambda: snapped(op(*(shapely.make_valid(g) for g in shapes), **kw)),
            lambda: snapped(op(*(_tidy(g, HAIR) for g in shapes), **kw)),
            lambda: snapped(op(*(_wider(_tidy(g, HAIR)) for g in shapes), **kw)),
        ):
            try: r = again()
            except shapely.errors.GEOSException: continue
            print('done again:', op.__name__, failed)
            return r
        raise failed
    return done

for name in ('difference', 'intersection', 'union', 'union_all'): setattr(shapely, name, _sure(getattr(shapely, name)))

def _sure_of_two(method):
    """The same of a shape's own (`a.difference(b)`), which has a way of its own for two shapes alone."""
    def done(self, other, grid_size=None):
        try: return method(self, other, grid_size=grid_size)
        except shapely.errors.GEOSException: return getattr(shapely, method.__name__)(self, other, grid_size=grid_size)
    return done

for name in ('difference', 'intersection', 'union'): setattr(BaseGeometry, name, _sure_of_two(getattr(BaseGeometry, name)))
