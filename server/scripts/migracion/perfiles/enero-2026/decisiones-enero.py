"""Correcciones históricas autorizadas el 02/12/2026; conserva evidencia original."""
from copy import deepcopy
from decimal import Decimal


def aplicar(datos):
    assert 'decisiones_aplicadas' not in datos, 'No aplicar dos veces las correcciones'
    assert datos['fuente']['sha256'] == '9a9169396cd4f390a69cc5b7e69113cd03235cdfec65020e224d4735ed8bab3f'
    evidencia = []
    viajes = {v['fila']: v for v in datos['viajes']}
    for v in datos['viajes']:
        v['conservar_costos'] = True
        v['kilometraje_efectivo'] = None
    gastos = {e['comprobante']: e for e in datos['gastos']}

    def registrar(origen, anterior, motivo):
        evidencia.append(dict(origen=origen, anterior=deepcopy(anterior), motivo=motivo))

    for comp, fila, importe in [('1626', '4', 54), ('1630', '12', 24)]:
        e = gastos[comp]
        assert e['fila'] == fila and Decimal(e['monto']) == importe
        motivo = 'Exclusión completa autorizada: posible viaje de diciembre; conservar comprobante original'
        registrar('GASTO MECHITA!' + fila, e, motivo)
        datos['exclusiones_confirmadas'].append(dict(origen='GASTO MECHITA!' + fila, concepto=e['tipo'], importe=e['monto'], motivo=motivo))
        datos['gastos'].remove(e)
    for c in datos['cobertura_viaticos']:
        if c['comprobante'] in {'1626', '1630'}:
            registrar(c['origen'], c, 'Cobertura retirada por exclusión completa del comprobante')
    datos['cobertura_viaticos'] = [c for c in datos['cobertura_viaticos'] if c['comprobante'] not in {'1626', '1630'}]
    assert any(v['placa'] == 'PCO0466' for v in datos['vehiculos'])
    for fila in ['72', '73', '114', '115', '136', '137']:
        v = viajes[fila]
        assert v['placa'] == 'RAB3947'
        registrar('TRANS!' + fila, v, 'Sustitución por PCO0466 confirmada por usuario; no cambio de ruta')
        v['placa'] = 'PCO0466'

    for fila in ['29', '30', '45', '46', '47', '48', '81', '82', '83']:
        v = viajes[fila]
        assert v['estado'] == 'ANULADO' and v['gasolinera'] == 'SANTA MARTHA'
        registrar('TRANS!' + fila, v, 'Usuario confirma viaje ANULADO con costos incurridos; combustible pendiente, sin distancia efectiva conocida')
        v.update(conservar_costos=True, kilometraje_efectivo=None)
    for fila in ['188', '189']:
        v = viajes[fila]
        assert v['chofer'] == 'AREVALO' and v['placa'] == 'RAB3947'
        registrar('TRANS!' + fila, v, 'Reemplazo por VICUÑA confirmado por usuario; conservar placa')
        v['chofer'] = 'VICUÑA'

    asociaciones = {
        '1629': ['29', '30'], '1632': ['45', '46'], '1636': ['47', '48'],
        '1642': ['81', '82', '83'], '1645': ['111'], '1637': ['31', '32'],
        '1660': ['188', '189'], '1651': ['124', '125'], '1666': ['209', '210'],
        '1673': ['256', '257'], '1681': ['275', '276'],
        '1640': ['72', '73'], '1644': ['114', '115'], '1650': ['136', '137'],
    }
    sin_asociacion = set()
    for c in datos['cobertura_viaticos']:
        comp = c['comprobante']
        if comp in asociaciones or comp in sin_asociacion or comp == '1627':
            registrar(c['origen'], c, 'Conciliación autorizada; conservar fecha y monto del desembolso')
        if comp in asociaciones:
            filas = asociaciones[comp]
            c.update(filas_trans=';'.join(filas), dia_cubierto=viajes[filas[0]]['fecha_inicio'],
                     estado='ASOCIACION_CONFIRMADA_USUARIO')
        elif comp in sin_asociacion:
            c.update(filas_trans='', estado='SIN_ASOCIACION_ACEPTADA')
        # La alimentación no se convierte en peaje por exceder $12 diarios.
        # Solo aplicar a recorridos identificados y con estimación explícita cero.
        filas = asociaciones.get(comp, [f for x in datos['cobertura_viaticos']
                                       if x['comprobante'] == comp for f in x['filas_trans'].split(';') if f])
        if comp in sin_asociacion:
            filas = []
        tarifas = [next(p for p in datos['peajes_propuestos']
                        if p['terminal'] == viajes[f]['terminal'] and p['gasolinera'] == viajes[f]['gasolinera']) for f in filas]
        if comp == '1627' or (tarifas and all(Decimal(p['peaje_ida']) + Decimal(p['peaje_vuelta']) == 0 for p in tarifas)):
            if Decimal(c['peaje_desembolso']):
                registrar(c['origen'], c, 'VIATICO con peaje estimado cero: conservar todo como alimentación/viático')
            c['viatico'] = str(Decimal(c['viatico']) + Decimal(c['peaje_desembolso']))
            c['peaje_desembolso'] = '0.00'
    # 1627 cubre dos días: conservar la división diaria uniforme del importe real.
    for c in datos['cobertura_viaticos']:
        if c['comprobante'] == '1627':
            c['viatico'] = '27.00'
    for comp, concepto in [('1665', 'Gestión ARCH'), ('1684', 'Compra de repuesto VERIPET')]:
        e = gastos[comp]
        registrar('GASTO MECHITA!' + e['fila'], e, concepto + ': gasto adicional autorizado')
        e['tipo'] = 'COMPRA'
    flete = gastos['1661']
    assert flete['fila'] == '56' and Decimal(flete['monto']) == 120
    motivo = 'Costo FLETE excluido por usuario; posible arreglo/descuento salarial de Guerrero no confirmado. No generar descuento ni otro desembolso.'
    registrar('GASTO MECHITA!56', flete, motivo)
    datos['exclusiones_confirmadas'].append(dict(origen='GASTO MECHITA!56', concepto='FLETE', importe='120.00', motivo=motivo))
    datos['gastos'].remove(flete)
    datos['decisiones_aplicadas'] = evidencia
    datos['arquitectura_anulacion_costos'] = 57
    for e in datos['gastos']:
        coberturas = [c for c in datos['cobertura_viaticos'] if c['comprobante'] == e['comprobante']]
        if coberturas:
            assert sum(Decimal(c['viatico']) + Decimal(c['peaje_desembolso']) for c in coberturas) == Decimal(e['monto'])
            registrar('GASTO MECHITA!' + e['fila'], e, 'Desglose final calculado desde coberturas; original conservado')
            e['viatico_real'] = str(sum(Decimal(c['viatico']) for c in coberturas))
            e['peaje_real'] = str(sum(Decimal(c['peaje_desembolso']) for c in coberturas))
