#!/usr/bin/env python3
"""Pone a cada script y estilo de las páginas una marca según su contenido,
para que el móvil no mezcle archivos nuevos con otros guardados de antes.
Ejecutar antes de subir cambios: python3 tools/version.py
(levels/levels.js queda sin marca: lo cambia el juego al publicar.)"""
import hashlib, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent

def stamp(match):
    attr, path = match.group(1), match.group(2)
    if path.startswith('levels/'):
        return f'{attr}="{path}"'
    digest = hashlib.sha1((root / path).read_bytes()).hexdigest()[:8]
    return f'{attr}="{path}?v={digest}"'

for page in root.glob('*.html'):
    text = page.read_text(encoding='utf-8')
    page.write_text(re.sub(r'(src|href)="((?:src|css|levels)/[^"?]+)(?:\?v=\w+)?"', stamp, text), encoding='utf-8')
