"""Extrae evidencia tipada y referencias pendientes. No ejecuta macros ni importa a PostgreSQL.

Requiere openpyxl (lectura); no modifica ni recalcula el libro original.
"""
import argparse
import collections
import datetime as dt
import hashlib
import json
from pathlib import Path
from decimal import Decimal
import openpyxl
from openpyxl.worksheet.formula import ArrayFormula, DataTableFormula


def serializar(value):
    if isinstance(value, (dt.datetime, dt.date, dt.time)):
        return value.isoformat()
    if isinstance(value, ArrayFormula):
        return {'tipo_formula': 'matricial', 'ref': value.ref, 'texto': value.text}
    if isinstance(value, DataTableFormula):
        return {'tipo_formula': 'tabla_datos', 'atributos': dict(value)}
    raise TypeError(type(value).__name__)


def guardar(path, value):
    contenido = json.dumps(value, ensure_ascii=False, indent=2, default=serializar)
    with path.open('x', encoding='utf-8') as f:
        f.write(contenido)


def extraer(archivo, mes, salida, referencia=None):
    dt.date.fromisoformat(mes + '-01')
    raw = archivo.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    destino = salida / 'fuentes' / archivo.name
    destino.parent.mkdir(parents=True, exist_ok=True)
    if destino.exists():
        if hashlib.sha256(destino.read_bytes()).hexdigest() != digest:
            raise ValueError('La fuente archivada tiene otro contenido; cree una revisión separada')
    else:
        destino.write_bytes(raw)
    staging = salida / 'paquetes' / ('extraccion-' + digest[:12])
    staging.mkdir(parents=True, exist_ok=True)
    if (staging / 'REVISION.json').exists():
        raise ValueError('Extracción ya existente; no se sobrescribe')
    valores = openpyxl.load_workbook(archivo, read_only=True, data_only=True)
    formulas = openpyxl.load_workbook(archivo, read_only=True, data_only=False)
    evidencia, inventario, errores, sin_cache = {}, [], [], []
    try:
        for hoja in valores:
            contenido = []
            for row, frow in zip(hoja.iter_rows(), formulas[hoja.title].iter_rows()):
                celdas = []
                for cell, formula in zip(row, frow):
                    if cell.value is None and formula.value is None:
                        continue
                    item = {'celda': formula.coordinate, 'valor': cell.value, 'tipo': cell.data_type}
                    if formula.data_type == 'f':
                        item['formula'] = formula.value
                        if cell.value is None:
                            sin_cache.append(hoja.title + '!' + formula.coordinate)
                    if cell.data_type == 'e':
                        errores.append({'celda': hoja.title + '!' + cell.coordinate, 'error': cell.value})
                    celdas.append(item)
                if celdas:
                    contenido.append(celdas)
            evidencia[hoja.title] = contenido
            inventario.append({'hoja': hoja.title, 'filas_con_contenido': len(contenido), 'filas_declaradas': hoja.max_row, 'columnas_declaradas': hoja.max_column})
        # Layout detectado por encabezados, no por el nombre del mes ni decisiones de enero.
        candidatas = [s for s in valores if s.title in ['TRANS', 'TRANSP']]
        if len(candidatas) != 1:
            raise ValueError('No se identificó una única hoja TRANS/TRANSP; revisar formato')
        hoja = candidatas[0]
        encabezados = [str(hoja.cell(3, c).value or '').strip().upper() for c in range(2, 11)]
        if encabezados[:7] != ['FECHA', 'GASOLINERA', 'PLACA', 'CHOFER', 'PRODUCTO', 'GALONES', 'TERMINAL']:
            raise ValueError('Encabezados de transporte distintos; no interpretar por posición')
        campos = ['fecha', 'gasolinera', 'placa', 'chofer', 'producto', 'galones', 'terminal', 'tarifa', 'transporte']
        transporte, fuera = [], []
        for fila, row in enumerate(hoja.iter_rows(min_row=4, max_col=21, values_only=True), 4):
            if not row[2] or not row[3]:
                continue
            item = dict(zip(campos, row[1:10]))
            item.update(hoja=hoja.title, fila=fila)
            fecha = item['fecha']
            if not isinstance(fecha, (dt.date, dt.datetime)) or fecha.strftime('%Y-%m') != mes:
                fuera.append(item)
            else:
                transporte.append(item)
        requeridas = {}
        for campo in ['placa', 'chofer', 'gasolinera', 'terminal', 'producto']:
            grupos = collections.defaultdict(list)
            for row in transporte:
                grupos[str(row[campo])].append(row['fila'])
            requeridas[campo] = [{'origen': k, 'filas': v, 'id_destino': None, 'confirmado_por': None} for k, v in sorted(grupos.items())]
        requeridas['recorridos'] = [{'terminal': t, 'gasolinera': g, 'trayecto_ida': None, 'trayecto_vuelta': None, 'confirmado_por': None}
            for t, g in sorted({(str(r['terminal']), str(r['gasolinera'])) for r in transporte})]
        comparacion = None
        if referencia:
            enero = json.loads(referencia.read_text(encoding='utf-8'))
            previas = {'placa': {r['placa'] for r in enero['vehiculos']}, 'chofer': {r['nombre'] for r in enero['choferes']},
                'gasolinera': {r['gasolinera'] for r in enero['empresas_propuestas']},
                'terminal': {r['terminal'] for r in enero['viajes']}, 'producto': {r['producto'] for r in enero['viajes']}}
            normal = lambda x: ' '.join(str(x).strip().upper().split())
            comparacion = {k: {'presentes_en_paquete_enero': [r['origen'] for r in requeridas[k] if normal(r['origen']) in {normal(x) for x in v}],
                'no_presentes_en_paquete_enero': [r['origen'] for r in requeridas[k] if normal(r['origen']) not in {normal(x) for x in v}]} for k, v in previas.items()}
        suma = lambda campo: str(sum((Decimal(str(r[campo])) for r in transporte if isinstance(r[campo], (int, float))), Decimal(0)))
        revision = {'periodo': mes, 'estado': 'PENDIENTE_CONCILIACION', 'fuente': {'archivo': '../../fuentes/' + archivo.name, 'sha256': digest},
            'hojas': inventario, 'hoja_transporte': hoja.title, 'registros_transporte_del_mes': len(transporte),
            'galones_fuente': suma('galones'), 'transporte_fuente': suma('transporte'),
            'filas_transporte_fuera_periodo': fuera, 'errores_excel': errores, 'formulas_sin_valor_guardado': sin_cache,
            'comparacion_con_enero': comparacion,
            'pendientes': ['Confirmar identidades contra la base destino; coincidencia con enero no equivale a aprobación.',
                'Conciliar filas de transporte y su agrupación en viajes, estados, recorridos y vigencias.',
                'Clasificar desembolsos y asociar comprobantes, liquidaciones, facturas y pagos por fecha real.',
                'Revisar hojas financieras acumuladas: no importar todos sus años como si fueran movimientos del mes.',
                'Resolver errores Excel relevantes y fórmulas sin resultado guardado; esta extracción no recalcula.']}
        guardar(staging / 'CELDAS.json', evidencia)
        guardar(staging / 'TRANSPORTE_FUENTE.json', transporte)
        guardar(staging / 'REFERENCIAS_PENDIENTES.json', requeridas)
        guardar(staging / 'REVISION.json', revision)
        print(json.dumps({k: revision[k] for k in ['periodo', 'registros_transporte_del_mes', 'galones_fuente', 'transporte_fuente', 'comparacion_con_enero']}, ensure_ascii=False))
        print(staging)
    finally:
        valores.close()
        formulas.close()


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('archivo', type=Path)
    p.add_argument('--periodo', required=True)
    p.add_argument('--salida', type=Path, required=True)
    p.add_argument('--referencia-enero', type=Path)
    args = p.parse_args()
    extraer(args.archivo, args.periodo, args.salida, args.referencia_enero)
