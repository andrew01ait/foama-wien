#!/usr/bin/env python3
"""Rasterize the repo-native SVG mark into matching PWA installation icons."""
from pathlib import Path
import fitz
from sync_branding import source_id

pwa = Path(__file__).resolve().parents[1] / 'pwa'
digest = source_id()
icons = [
    (180, 'apple-touch-icon.png', f'icons/foama-apple-180-{digest}.png'),
    (192, 'icons/icon-192.png', f'icons/foama-192-{digest}.png'),
    (512, 'icons/icon-512.png', f'icons/foama-512-{digest}.png'),
]
with fitz.open(pwa / 'icons/foama-mark.svg') as document:
    page = document[0]
    for size, fallback, versioned in icons:
        pix = page.get_pixmap(matrix=fitz.Matrix(size / page.rect.width, size / page.rect.height), alpha=False)
        assert pix.width == pix.height == size
        pix.save(pwa / fallback)
        pix.save(pwa / versioned)
print(f'Rendered 180px Apple and 192px/512px manifest icons from foama-mark.svg ({digest})')
