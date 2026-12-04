"""Aplica únicamente decisiones explícitas sobre el staging, conservando el original."""
import argparse
import collections
import json
from decimal import Decimal
from pathlib import Path


def aplicar(carpeta, archivo):
    revision = json.loads((carpeta / 'REVISION.json').read_text(encoding='utf-8'))
    decisiones = json.loads(archivo.read_text(encoding='utf-8'))
    if decisiones['fuente_sha256'] != revision['fuente']['sha256'] or decisiones['periodo'] != revision['periodo']:
        raise ValueError('Las decisiones pertenecen a otra fuente o período')
    if not decisiones.get('confirmado_por'):
        raise ValueError('Decisiones sin confirmar')
    originales = json.loads((carpeta / 'TRANSPORTE_FUENTE.json').read_text(encoding='utf-8'))
    por_fila = {r['fila']: r for r in originales}
    exclusiones = decisiones.get('exclusiones_transporte', [])
    if len({e['fila'] for e in exclusiones}) != len(exclusiones):
        raise ValueError('Exclusión repetida')
    for e in exclusiones:
        if not e.get('motivo') or e['fila'] not in por_fila or not e.get('esperado'):
            raise ValueError('Exclusión sin evidencia o motivo')
        if any(por_fila[e['fila']].get(k) != v for k, v in e['esperado'].items()):
            raise ValueError('Cambió la fila que se pretendía excluir')
    excluidas = {e['fila'] for e in exclusiones}
    correcciones = decisiones.get('correcciones_transporte', [])
    if len({c['fila'] for c in correcciones}) != len(correcciones):
        raise ValueError('Corrección repetida')
    for c in correcciones:
        if c['fila'] not in por_fila or c['fila'] in excluidas or not c.get('motivo') or not c.get('esperado'):
            raise ValueError('Corrección sin evidencia o sobre fila excluida')
        if any(por_fila[c['fila']].get(k) != v for k, v in c['esperado'].items()):
            raise ValueError('Cambió la fila que se pretendía corregir')
        if not c.get('valores') or not set(c['valores']).issubset({'tarifa', 'transporte'}):
            raise ValueError('Campo de corrección no admitido')
        if any(not Decimal(str(v)).is_finite() or Decimal(str(v)) < 0 for v in c['valores'].values()):
            raise ValueError('Importe de corrección inválido')
    por_correccion = {c['fila']: c for c in correcciones}
    alias = decisiones.get('equivalencias', {})
    if not set(alias).issubset({'gasolinera', 'terminal', 'producto', 'chofer', 'placa'}):
        raise ValueError('Campo de equivalencia no admitido')
    incluidas = []
    for row in originales:
        if row['fila'] in excluidas:
            continue
        normalizada = dict(row)
        for campo, equivalencias in alias.items():
            normalizada[campo] = equivalencias.get(row[campo], row[campo])
        normalizada['original'] = row
        if row['fila'] in por_correccion:
            normalizada.update(por_correccion[row['fila']]['valores'])
            normalizada['correccion'] = por_correccion[row['fila']]
        incluidas.append(normalizada)
    sumar = lambda rows, campo: str(sum((Decimal(str(r[campo])) for r in rows), Decimal(0)))
    excluidos = [r for r in originales if r['fila'] in excluidas]
    totales = {nombre: {'registros': len(rows), 'galones': sumar(rows, 'galones'), 'transporte': sumar(rows, 'transporte')}
        for nombre, rows in [('fuente', originales), ('incluidos', incluidas), ('excluidos', excluidos)]}
    requeridas = {}
    for campo in ['placa', 'chofer', 'gasolinera', 'terminal', 'producto']:
        grupos = collections.defaultdict(list)
        for r in incluidas:
            grupos[r[campo]].append(r['fila'])
        requeridas[campo] = [{'origen': k, 'filas': v, 'id_destino': None, 'confirmado_por': None} for k, v in sorted(grupos.items())]
    result = {'estado': 'PENDIENTE_CATALOGOS_Y_CONCILIACION', 'periodo': revision['periodo'], 'fuente': revision['fuente'],
        'decisiones': decisiones, 'totales': totales, 'excluidos': excluidos, 'referencias_pendientes': requeridas, 'registros': incluidas}
    with (carpeta / 'TRANSPORTE_REVISADO.json').open('x', encoding='utf-8') as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print(json.dumps(totales, ensure_ascii=False))
    return result


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('extraccion', type=Path)
    p.add_argument('decisiones', type=Path)
    args = p.parse_args()
    aplicar(args.extraccion, args.decisiones)
