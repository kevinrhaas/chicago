#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""The legwear as it was cut before T-3553's pattern (tools/human_trouser_pattern.py).

The labourer, the merchant and the private wear trousers cut to a pattern now. The figures
that borrowed the labourer's trousers (the engage, the settler, the 1904 stable helper) and the
private's waistband (the officers) are published as they were built, on the shared workwear
shell, so their generators read that cut here until each is recut and exported again.
"""
from __future__ import annotations

from human_period_wardrobe import finish_edges
from human_workwear_fit import garment_shell
import human_gentleman_1904 as G

TAILORING = dict(
    trousers=dict(ease=.013, waist_height_fraction=.585, cuff_radius_ratio=.92, added_section_ease=.014,
                  thigh_transition_fraction=.65, hem_front_y=.068, hem_back_y=.036),
    overalls=dict(ease=.012, waist_height_fraction=.585, band_ease=.013, band_below_waist=.03, band_above_coat_seam=.016, cuff_radius_ratio=.92, added_section_ease=.012,
                  thigh_transition_fraction=.65, hem_front_y=.064, hem_back_y=.032),
)


def trousers(body, bones, height):
    """Full trousers on the shared workwear shell, lengthened to the instep (the merchant's cut)."""
    t = TAILORING['trousers']
    recipe = dict(waist_height_fraction=t['waist_height_fraction'], shirt_hem_fraction=.565,
                  workwear_tailoring_v5=dict(waistcoat_closed_front_torso_fraction=.4,
                                             trouser_cuff_radius_ratio=t['cuff_radius_ratio'],
                                             trouser_added_section_ease_m=t['added_section_ease'],
                                             trouser_thigh_transition_fraction=t['thigh_transition_fraction']))
    out = garment_shell(body['meshes'][0], 'trousers', t['ease'], recipe, bones, height)
    out = G._lengthen_hems(out, bones, t)
    out = finish_edges(out, .0015)
    out['name'] = 'full_trousers'; out['material'] = 'garment_lower__trousers_brown_1835'
    for k in ('source_basis', 'source_triangle_indices'):
        out.pop(k, None)
    return out


def overalls_waistband(body, bones, height, coat_seam):
    """The overalls rise high to the waist, under the short-fronted coat: the shared trouser
    shell stops where the legs' skin ends, so a band of the body's own surface, offset just
    beyond it, carries them up under the coat's waist seam."""
    t = TAILORING['overalls']
    neck = bones['neck_01']['head_m'][1]
    lo = t['waist_height_fraction']*height-t['band_below_waist']; hi = coat_seam+t['band_above_coat_seam']
    fields = [lambda v: v['p'][1]-lo, lambda v: hi-v['p'][1], lambda v: .35-G._arm_mass(v),
              lambda v: .235-v['p'][0], lambda v: .235+v['p'][0]]
    out = G._poly_shell(body, bones, 'overalls_waistband', 'garment_lower__overalls_linen_1812', fields, t['band_ease'],
                        [(lo, hi)], neck, None)
    out = finish_edges(out, .0015)
    out['receipt'] = dict(garment='overalls, waist band', bottom_y_m=lo, top_y_m=hi, ease_m=t['band_ease'])
    return out
