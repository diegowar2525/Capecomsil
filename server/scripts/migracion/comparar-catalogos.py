"""Sugiere correspondencias exactas para revisión; nunca confirma ni crea catálogos."""
import argparse
import json
from pathlib import Path


def comparar(transporte, catalogos):
    normal = lambda s: ' '.join(str(s).strip().upper().split())
    tipos = {'placa': ('vehiculo', 'placa'), 'chofer': ('chofer', 'nombre'),
        'gasolinera': ('gasolinera', 'nombre'), 'terminal': ('terminal', 'nombre'), 'producto': ('producto_transportado', 'nombre')}
    reporte = {}
    for campo, (tabla, atributo) in tipos.items():
        reporte[campo] = []
        for ref in transporte['referencias_pendientes'][campo]:
            candidatos = [r for r in catalogos['referencias'] if r['tabla'] == tabla and normal(r['identidad'][atributo]) == normal(ref['origen'])]
            reporte[campo].append({**ref, 'candidatos': candidatos, 'estado': 'COINCIDENCIA_UNICA_PENDIENTE_CONFIRMACION' if len(candidatos) == 1 else 'FALTA_EN_CATALOGO' if not candidatos else 'AMBIGUO'})
    return {'base': catalogos['base'], 'referencias': reporte}


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('transporte', type=Path)
    p.add_argument('catalogos', type=Path)
    p.add_argument('salida', type=Path)
    args = p.parse_args()
    resultado = comparar(json.loads(args.transporte.read_text(encoding='utf-8')), json.loads(args.catalogos.read_text(encoding='utf-8')))
    with args.salida.open('x', encoding='utf-8') as f:
        json.dump(resultado, f, ensure_ascii=False, indent=2)
