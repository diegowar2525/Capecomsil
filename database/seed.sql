CREATE OR REPLACE FUNCTION pg_temp.seed_resolucion(viaje integer,viatico integer,dia date,importe numeric,vehiculo integer,comprobante text,anulado boolean DEFAULT false) RETURNS void LANGUAGE plpgsql AS $$
DECLARE rid integer; estimacion numeric;
BEGIN
 IF viaje IS NOT NULL THEN SELECT sum(valor) INTO estimacion FROM costo_viaje WHERE id_viaje=viaje AND tipo_costo='PEAJE';
 ELSE SELECT total INTO estimacion FROM viatico_chofer WHERE id_viatico_chofer=viatico; END IF;
 INSERT INTO costo_resolucion(id_viaje,id_viatico_chofer,estimado,importe_real,historico,estado)
 VALUES(viaje,viatico,estimacion,importe,true,CASE WHEN anulado THEN 'ANULADA' ELSE 'VIGENTE' END) RETURNING id_resolucion INTO rid;
 INSERT INTO costo_resolucion_legado(id_resolucion,origen,fecha,monto,id_vehiculo,numero_comprobante,estado,fecha_anulacion,motivo_anulacion)
 VALUES(rid,comprobante,dia,importe,vehiculo,comprobante,CASE WHEN anulado THEN 'ANULADO' ELSE 'REGISTRADO' END,
 CASE WHEN anulado THEN dia::timestamp END,CASE WHEN anulado THEN 'SEED: comprobante duplicado' END);
END $$;
BEGIN;
SET LOCAL capecomsil.carga_historica = 'on';
-- CAPECOMSIL: seed de desarrollo para una base VACÍA con schema.sql actualizado.
-- Fuente: ENERO -2026-new.xlsm. No ejecuta macros ni importa viajes/entregas.
-- Al final incluye operaciones SINTÉTICAS de octubre de 2026 para probar informes.
-- Trayectos terminal/gasolinera: mitad de km ida/vuelta del Excel (pruebas).
-- Trayectos entre gasolineras: estimaciones OSRM; ver TRAYECTOS_GASOLINERAS.md.
-- Cédulas PENDIENTE-* son identificadores provisionales, no documentos reales.
-- Tarifas positivas del catálogo DATOS: período de prueba 01 enero–31 diciembre 2026.
-- Ese período NO acredita las fechas contractuales ni la vigencia actual.
-- Ver SEED_EXCEL.md para fuentes, omisiones y RUC compartidos.
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM terminal) OR EXISTS (SELECT 1 FROM gasolinera)
        OR EXISTS (SELECT 1 FROM vehiculo) OR EXISTS (SELECT 1 FROM chofer)
        OR EXISTS (SELECT 1 FROM proveedor) OR EXISTS (SELECT 1 FROM categoria_producto)
        OR EXISTS (SELECT 1 FROM producto_transportado)
        OR EXISTS (SELECT 1 FROM configuracion_remuneracion)
        OR EXISTS (SELECT 1 FROM configuracion_combustible)
        OR EXISTS (SELECT 1 FROM configuracion_viatico)
        OR EXISTS (SELECT 1 FROM configuracion_peaje_trayecto)
        OR EXISTS (SELECT 1 FROM plan_mantenimiento_vehiculo) THEN
        RAISE EXCEPTION 'El seed requiere catálogos vacíos; no mezclar con datos existentes';
    END IF;
END $$;

-- Terminales: DATOS!G3:AK3. TRONCAL - P INCA se omite por origen ambiguo.

INSERT INTO terminal (nombre) VALUES
    ('Terminal La Troncal'),
    ('Terminal Pascuales'),
    ('Terminal Santo Domingo'),
    ('Terminal La Libertad'),
    ('Terminal Manta');

-- DATOS!B5:F21 y estaciones identificadas en reportes.
-- Razones sociales de C no se confunden con representantes legales personales.
-- RUC compartidos quedan NULL en todos los establecimientos afectados.

INSERT INTO gasolinera (nombre, ruc, direccion, agente_retencion) VALUES
    ('CECILIA', '0919214171001', 'AV. 25 DE AGOSTO Y SAN GABRIEL', FALSE),
    ('MECHITA', '0101430700001', 'AV. ALFONSO ANDRADE Y HEROES DE PAQUIZHA ESQ. LATRONCAL', TRUE),
    ('SAN JACINTO', '0302252986001', 'VIA DURAN-TAMBO KM 78', FALSE),
    ('RIO VERDE', '0993400595001', 'VIA DURAN-TAMBO KM 51,5', FALSE),
    ('BBHY SILVAN 1', NULL, 'KM 1.5 VIA BABAHOYO-MONTALVO-GUARANDA', TRUE),
    ('BABA SILVAN 2', NULL, 'KM 0.5 VIA BABA- BABAHOYO', TRUE),
    ('ROCIO', '0992838030001', 'AV. 25 de AGOSTO Y HEROES DE CENEPA', FALSE),
    ('1PETRILLO', NULL, 'GUAYQUIL AV. DEL PERIOSITA', FALSE),
    ('2PETRILLO', NULL, 'GUAYQUIL AV. DEL PERIOSITA', FALSE),
    ('2JIPIJAPA', NULL, 'GUAYQUIL AV. DEL PERIOSITA', FALSE),
    ('3JIPIJAPA', NULL, 'GUAYQUIL AV. DEL PERIOSITA', FALSE),
    ('KM. 48', '0993388968001', 'KM 48 VIA DURAN - EL TAMBO', FALSE),
    ('CADME CORP', '0992395206001', 'AV LAS AMERICAS', TRUE),
    ('SANTA MARTHA', NULL, NULL, FALSE),
    ('COCHANCAY', NULL, NULL, FALSE),
    ('RIRCAY', NULL, NULL, FALSE),
    ('MA. DEL CISNE', NULL, NULL, FALSE);

-- DATOS!AS5:AT12; marca/modelo/año no constan en el catálogo.

INSERT INTO vehiculo (placa, capacidad_transporte) VALUES
    ('AAJ0810', 10000),
    ('GQL0920', 10000),
    ('GBN8495', 6000),
    ('JAA2001', 10000),
    ('GNE0711', 6000),
    ('RAB3947', 10000),
    ('GKT0802', 10000),
    ('PCO0466', 10000);

-- TRANS!E4:E330: se conservan los nombres tal como aparecen, sin deducir identidades.
-- SUELDO: remuneración fija diaria confirmada por el usuario; no POR_VIAJE.

INSERT INTO chofer (nombre, cedula, tipo_remuneracion) VALUES
    ('AREVALO', 'PENDIENTE-001', 'DIARIO_FIJO'),
    ('CASTRO', 'PENDIENTE-002', 'DIARIO_FIJO'),
    ('ESPINOZA', 'PENDIENTE-003', 'DIARIO_FIJO'),
    ('GUERRERO', 'PENDIENTE-004', 'DIARIO_FIJO'),
    ('ORTEGA', 'PENDIENTE-005', 'DIARIO_FIJO'),
    ('PEREZ', 'PENDIENTE-006', 'DIARIO_FIJO'),
    ('VICUÑA', 'PENDIENTE-007', 'DIARIO_FIJO');

-- CLIENTES!G3:G4; sin datos fiscales inventados.

INSERT INTO proveedor (nombre) VALUES
    ('TEDASA'),
    ('CEPSA');

-- Ejemplos de inventario y combustibles conservados del seed anterior; no extraídos del Excel.

INSERT INTO categoria_producto (
    nombre,
    descripcion,
    estado,
    es_llanta
)
VALUES
(
    'Llantas',
    'Llantas y neumáticos para los vehículos de la empresa',
    TRUE,
    TRUE
),
(
    'Lubricantes',
    'Aceites, grasas y otros lubricantes utilizados en los vehículos',
    TRUE,
    FALSE
),
(
    'Filtros',
    'Filtros de aceite, combustible, aire y otros filtros para vehículos',
    TRUE,
    FALSE
),
(
    'Repuestos',
    'Repuestos y componentes utilizados para reparación y mantenimiento de vehículos',
    TRUE,
    FALSE
);


-- ============================================================
-- 7. PRODUCTOS DEL INVENTARIO
-- ============================================================

-- Usamos SELECT para no depender de que las categorías
-- necesariamente tengan IDs 1, 2, 3 y 4.

INSERT INTO marca(ambito,nombre) VALUES ('PRODUCTO','Bridgestone'),('PRODUCTO','Mobil'),('PRODUCTO','Fleetguard'),('PRODUCTO','Bosch');
INSERT INTO modelo(id_marca,nombre) SELECT id_marca,'R268' FROM marca WHERE ambito='PRODUCTO' AND nombre='Bridgestone';
INSERT INTO modelo(id_marca,nombre) SELECT id_marca,'15W-40' FROM marca WHERE ambito='PRODUCTO' AND nombre='Mobil';
INSERT INTO modelo(id_marca,nombre) SELECT id_marca,'LF9009' FROM marca WHERE ambito='PRODUCTO' AND nombre='Fleetguard';
INSERT INTO modelo(id_marca,nombre) SELECT id_marca,'FF5488' FROM marca WHERE ambito='PRODUCTO' AND nombre='Fleetguard';
INSERT INTO modelo(id_marca,nombre) SELECT id_marca,'N150' FROM marca WHERE ambito='PRODUCTO' AND nombre='Bosch';

INSERT INTO producto (
    condicion_llanta,
    id_categoria,
    nombre,
    medida,
    id_modelo,
    id_marca,
    descripcion,
    unidad_medida,
    stock_minimo,
    estado
)
SELECT
    'NUEVA',
    id_categoria,
    'Llanta para tanquero',
    '11R22.5',
    (SELECT mo.id_modelo FROM modelo mo JOIN marca ma USING(id_marca) WHERE ma.ambito='PRODUCTO' AND ma.nombre='Bridgestone' AND mo.nombre='R268'),
    (SELECT id_marca FROM marca WHERE ambito='PRODUCTO' AND nombre='Bridgestone'),
    'Llanta para vehículo pesado',
    'unidad',
    2,
    TRUE
FROM categoria_producto
WHERE nombre = 'Llantas';


INSERT INTO producto (
    id_categoria,
    nombre,
    medida,
    id_modelo,
    id_marca,
    descripcion,
    unidad_medida,
    stock_minimo,
    estado
)
SELECT
    id_categoria,
    'Aceite de motor 15W-40',
    'Galón',
    (SELECT mo.id_modelo FROM modelo mo JOIN marca ma USING(id_marca) WHERE ma.ambito='PRODUCTO' AND ma.nombre='Mobil' AND mo.nombre='15W-40'),
    (SELECT id_marca FROM marca WHERE ambito='PRODUCTO' AND nombre='Mobil'),
    'Aceite para motores diésel',
    'galón',
    4,
    TRUE
FROM categoria_producto
WHERE nombre = 'Lubricantes';


INSERT INTO producto (
    id_categoria,
    nombre,
    medida,
    id_modelo,
    id_marca,
    descripcion,
    unidad_medida,
    stock_minimo,
    estado
)
SELECT
    id_categoria,
    'Filtro de aceite',
    NULL,
    (SELECT mo.id_modelo FROM modelo mo JOIN marca ma USING(id_marca) WHERE ma.ambito='PRODUCTO' AND ma.nombre='Fleetguard' AND mo.nombre='LF9009'),
    (SELECT id_marca FROM marca WHERE ambito='PRODUCTO' AND nombre='Fleetguard'),
    'Filtro de aceite para motor diésel',
    'unidad',
    2,
    TRUE
FROM categoria_producto
WHERE nombre = 'Filtros';


INSERT INTO producto (
    id_categoria,
    nombre,
    medida,
    id_modelo,
    id_marca,
    descripcion,
    unidad_medida,
    stock_minimo,
    estado
)
SELECT
    id_categoria,
    'Filtro de combustible',
    NULL,
    (SELECT mo.id_modelo FROM modelo mo JOIN marca ma USING(id_marca) WHERE ma.ambito='PRODUCTO' AND ma.nombre='Fleetguard' AND mo.nombre='FF5488'),
    (SELECT id_marca FROM marca WHERE ambito='PRODUCTO' AND nombre='Fleetguard'),
    'Filtro de combustible para vehículo pesado',
    'unidad',
    2,
    TRUE
FROM categoria_producto
WHERE nombre = 'Filtros';


INSERT INTO producto (
    id_categoria,
    nombre,
    medida,
    id_modelo,
    id_marca,
    descripcion,
    unidad_medida,
    stock_minimo,
    estado
)
SELECT
    id_categoria,
    'Batería para vehículo pesado',
    '12V',
    (SELECT mo.id_modelo FROM modelo mo JOIN marca ma USING(id_marca) WHERE ma.ambito='PRODUCTO' AND ma.nombre='Bosch' AND mo.nombre='N150'),
    (SELECT id_marca FROM marca WHERE ambito='PRODUCTO' AND nombre='Bosch'),
    'Batería para tanquero',
    'unidad',
    1,
    TRUE
FROM categoria_producto
WHERE nombre = 'Repuestos';


-- ============================================================
-- 8. PRODUCTOS TRANSPORTADOS
-- ============================================================

INSERT INTO producto_transportado (
    nombre,
    descripcion,
    unidad_medida,
    estado
)
VALUES
(
    'Gasolina Súper',
    'Gasolina de alto octanaje',
    'galón',
    TRUE
),
(
    'Gasolina Extra',
    'Gasolina de uso regular',
    'galón',
    TRUE
),
(
    'Diésel',
    'Combustible diésel para distribución',
    'galón',
    TRUE
),
(
    'Ecopaís',
    'Gasolina Ecopaís para distribución',
    'galón',
    TRUE
);


-- TARIFAS: referencias a celdas originales, sin precios cero ni fórmulas de TRANS.

-- DATOS!G5
-- Modalidad explícita para las operaciones históricas de este seed.
INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera,modalidad,fecha_inicio)
SELECT g.id_gasolinera,'POR_TERMINAL',DATE '2026-01-01' FROM gasolinera g
WHERE NOT EXISTS (SELECT 1 FROM modalidad_tarifa_gasolinera m WHERE m.id_gasolinera=g.id_gasolinera);

INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.016,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CECILIA' AND t.nombre='Terminal La Troncal';

-- DATOS!M5
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.0325,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CECILIA' AND t.nombre='Terminal Pascuales';

-- DATOS!S5
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.07,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CECILIA' AND t.nombre='Terminal Santo Domingo';

-- DATOS!Y5
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.052,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CECILIA' AND t.nombre='Terminal La Libertad';

-- DATOS!G6
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.016,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='MECHITA' AND t.nombre='Terminal La Troncal';

-- DATOS!M6
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.033,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='MECHITA' AND t.nombre='Terminal Pascuales';

-- DATOS!S6
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.07,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='MECHITA' AND t.nombre='Terminal Santo Domingo';

-- DATOS!Y6
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.052,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='MECHITA' AND t.nombre='Terminal La Libertad';

-- DATOS!G8
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.016,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='SAN JACINTO' AND t.nombre='Terminal La Troncal';

-- DATOS!M8
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.033,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='SAN JACINTO' AND t.nombre='Terminal Pascuales';

-- DATOS!S8
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.0725,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='SAN JACINTO' AND t.nombre='Terminal Santo Domingo';

-- DATOS!Y8
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.052,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='SAN JACINTO' AND t.nombre='Terminal La Libertad';

-- DATOS!G9
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.018,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='RIO VERDE' AND t.nombre='Terminal La Troncal';

-- DATOS!M9
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.033,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='RIO VERDE' AND t.nombre='Terminal Pascuales';

-- DATOS!S9
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.0725,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='RIO VERDE' AND t.nombre='Terminal Santo Domingo';

-- DATOS!Y9
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.055,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='RIO VERDE' AND t.nombre='Terminal La Libertad';

-- DATOS!G10
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.032,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BBHY SILVAN 1' AND t.nombre='Terminal La Troncal';

-- DATOS!M10
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.034,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BBHY SILVAN 1' AND t.nombre='Terminal Pascuales';

-- DATOS!S10
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.07,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BBHY SILVAN 1' AND t.nombre='Terminal Santo Domingo';

-- DATOS!Y10
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.052,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BBHY SILVAN 1' AND t.nombre='Terminal La Libertad';

-- DATOS!G11
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.0335,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BABA SILVAN 2' AND t.nombre='Terminal La Troncal';

-- DATOS!M11
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.035,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BABA SILVAN 2' AND t.nombre='Terminal Pascuales';

-- DATOS!S11
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.07,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BABA SILVAN 2' AND t.nombre='Terminal Santo Domingo';

-- DATOS!Y11
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.052,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BABA SILVAN 2' AND t.nombre='Terminal La Libertad';

-- DATOS!G12
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.016,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='ROCIO' AND t.nombre='Terminal La Troncal';

-- DATOS!M12
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.035,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='ROCIO' AND t.nombre='Terminal Pascuales';

-- DATOS!S12
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.07,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='ROCIO' AND t.nombre='Terminal Santo Domingo';

-- DATOS!Y12
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.052,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='ROCIO' AND t.nombre='Terminal La Libertad';

-- DATOS!G14
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.03,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='1PETRILLO' AND t.nombre='Terminal La Troncal';

-- DATOS!M14
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.018,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='1PETRILLO' AND t.nombre='Terminal Pascuales';

-- DATOS!S14
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.016,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='1PETRILLO' AND t.nombre='Terminal Santo Domingo';

-- DATOS!G15
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.03,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2PETRILLO' AND t.nombre='Terminal La Troncal';

-- DATOS!M15
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.018,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2PETRILLO' AND t.nombre='Terminal Pascuales';

-- DATOS!S15
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.016,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2PETRILLO' AND t.nombre='Terminal Santo Domingo';

-- DATOS!M18
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.045,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2JIPIJAPA' AND t.nombre='Terminal Pascuales';

-- DATOS!AK18
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.027,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2JIPIJAPA' AND t.nombre='Terminal Manta';

-- DATOS!M19
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.045,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='3JIPIJAPA' AND t.nombre='Terminal Pascuales';

-- DATOS!AK19
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.027,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='3JIPIJAPA' AND t.nombre='Terminal Manta';

-- DATOS!G20
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.018,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='KM. 48' AND t.nombre='Terminal La Troncal';

-- DATOS!M20
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.033,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='KM. 48' AND t.nombre='Terminal Pascuales';

-- DATOS!G21
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.02,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CADME CORP' AND t.nombre='Terminal La Troncal';

-- DATOS!M21
INSERT INTO tarifa (id_gasolinera,id_terminal,valor_por_galon,fecha_inicio,fecha_fin)
SELECT g.id_gasolinera,t.id_terminal,0.035,DATE '2026-01-01',DATE '2026-12-31'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CADME CORP' AND t.nombre='Terminal Pascuales';


-- TRAYECTOS: ambos sentidos, estimados como mitad de ida/vuelta.
-- No se deducen distancias entre gasolineras ni se crean TRAMO_VIAJE sin un viaje real.

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,11,'ESTIMACIÓN DE PRUEBA: DATOS!H5, 22 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CECILIA' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,11,'ESTIMACIÓN DE PRUEBA: DATOS!H5, 22 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CECILIA' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,105,'ESTIMACIÓN DE PRUEBA: DATOS!N5, 210 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CECILIA' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,105,'ESTIMACIÓN DE PRUEBA: DATOS!N5, 210 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CECILIA' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL5, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CECILIA' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL5, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CECILIA' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,11,'ESTIMACIÓN DE PRUEBA: DATOS!H6, 22 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='MECHITA' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,11,'ESTIMACIÓN DE PRUEBA: DATOS!H6, 22 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='MECHITA' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,105,'ESTIMACIÓN DE PRUEBA: DATOS!N6, 210 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='MECHITA' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,105,'ESTIMACIÓN DE PRUEBA: DATOS!N6, 210 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='MECHITA' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL6, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='MECHITA' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL6, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='MECHITA' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,16.5,'ESTIMACIÓN DE PRUEBA: DATOS!H8, 33 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='SAN JACINTO' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,16.5,'ESTIMACIÓN DE PRUEBA: DATOS!H8, 33 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='SAN JACINTO' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,112.5,'ESTIMACIÓN DE PRUEBA: DATOS!N8, 225 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='SAN JACINTO' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,112.5,'ESTIMACIÓN DE PRUEBA: DATOS!N8, 225 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='SAN JACINTO' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL8, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='SAN JACINTO' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL8, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='SAN JACINTO' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,28.25,'ESTIMACIÓN DE PRUEBA: DATOS!H9, 56.5 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='RIO VERDE' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,28.25,'ESTIMACIÓN DE PRUEBA: DATOS!H9, 56.5 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='RIO VERDE' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,105,'ESTIMACIÓN DE PRUEBA: DATOS!N9, 210 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='RIO VERDE' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,105,'ESTIMACIÓN DE PRUEBA: DATOS!N9, 210 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='RIO VERDE' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL9, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='RIO VERDE' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL9, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='RIO VERDE' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,110,'ESTIMACIÓN DE PRUEBA: DATOS!H10, 220 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BBHY SILVAN 1' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,110,'ESTIMACIÓN DE PRUEBA: DATOS!H10, 220 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BBHY SILVAN 1' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,105,'ESTIMACIÓN DE PRUEBA: DATOS!N10, 210 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BBHY SILVAN 1' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,105,'ESTIMACIÓN DE PRUEBA: DATOS!N10, 210 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BBHY SILVAN 1' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL10, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BBHY SILVAN 1' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL10, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BBHY SILVAN 1' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,140,'ESTIMACIÓN DE PRUEBA: DATOS!H11, 280 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BABA SILVAN 2' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,140,'ESTIMACIÓN DE PRUEBA: DATOS!H11, 280 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BABA SILVAN 2' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,130,'ESTIMACIÓN DE PRUEBA: DATOS!N11, 260 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BABA SILVAN 2' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,130,'ESTIMACIÓN DE PRUEBA: DATOS!N11, 260 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BABA SILVAN 2' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL11, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BABA SILVAN 2' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL11, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='BABA SILVAN 2' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,11,'ESTIMACIÓN DE PRUEBA: DATOS!H12, 22 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='ROCIO' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,11,'ESTIMACIÓN DE PRUEBA: DATOS!H12, 22 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='ROCIO' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,105,'ESTIMACIÓN DE PRUEBA: DATOS!N12, 210 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='ROCIO' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,105,'ESTIMACIÓN DE PRUEBA: DATOS!N12, 210 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='ROCIO' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL12, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='ROCIO' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL12, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='ROCIO' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!H14, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='1PETRILLO' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!H14, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='1PETRILLO' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,16,'ESTIMACIÓN DE PRUEBA: DATOS!N14, 32 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='1PETRILLO' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,16,'ESTIMACIÓN DE PRUEBA: DATOS!N14, 32 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='1PETRILLO' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL14, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='1PETRILLO' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL14, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='1PETRILLO' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,16,'ESTIMACIÓN DE PRUEBA: DATOS!N15, 32 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2PETRILLO' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,16,'ESTIMACIÓN DE PRUEBA: DATOS!N15, 32 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2PETRILLO' AND t.nombre='Terminal Pascuales';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL15, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2PETRILLO' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL15, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2PETRILLO' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL18, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2JIPIJAPA' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL18, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='2JIPIJAPA' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!T19, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='3JIPIJAPA' AND t.nombre='Terminal Santo Domingo';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!T19, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='3JIPIJAPA' AND t.nombre='Terminal Santo Domingo';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL19, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='3JIPIJAPA' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL19, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='3JIPIJAPA' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,37.5,'ESTIMACIÓN DE PRUEBA: DATOS!H20, 75 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='KM. 48' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,37.5,'ESTIMACIÓN DE PRUEBA: DATOS!H20, 75 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='KM. 48' AND t.nombre='Terminal La Troncal';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!T20, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='KM. 48' AND t.nombre='Terminal Santo Domingo';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!T20, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='KM. 48' AND t.nombre='Terminal Santo Domingo';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL20, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='KM. 48' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL20, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='KM. 48' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_terminal_origen,id_gasolinera_destino,kilometros,observacion)
SELECT t.id_terminal,g.id_gasolinera,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL21, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CADME CORP' AND t.nombre='Terminal Manta';

INSERT INTO trayecto (id_gasolinera_origen,id_terminal_destino,kilometros,observacion)
SELECT g.id_gasolinera,t.id_terminal,65,'ESTIMACIÓN DE PRUEBA: DATOS!AL21, 130 km ida/vuelta ÷ 2. Confirmar distancia por sentido antes de uso operativo.'
FROM gasolinera g CROSS JOIN terminal t
WHERE g.nombre='CADME CORP' AND t.nombre='Terminal Manta';


INSERT INTO configuracion_remuneracion(importe_diario,adicional_dia_especial,fecha_inicio,observacion)
VALUES (35,35,'2026-01-01','Importes diarios acordados; feriados deben configurarse antes de generar remuneraciones');
-- INICIO TRAYECTOS ENTRE GASOLINERAS (generado)
-- Fuente y coordenadas: data/ubicaciones_gasolineras.json.
-- Respuesta de rutas: data/distancias_gasolineras_osrm.json (2026-10-16).
-- OSRM driving / OpenStreetMap: distancia de ruta por carretera en cada sentido.
-- Aproximaciones de desarrollo; no validan restricciones de tanqueros ni mercancías peligrosas.
-- 14 estaciones ubicadas, 182 trayectos; 3 estaciones pendientes de ubicación.
INSERT INTO trayecto (id_gasolinera_origen,id_gasolinera_destino,kilometros,observacion)
SELECT origen.id_gasolinera,destino.id_gasolinera,r.kilometros,
    'ESTIMACIÓN DE PRUEBA: OSRM driving/OpenStreetMap 2026-10-16; carretera por sentido, redondeada a 0,1 km. No valida acceso de tanqueros. Fuentes: database/data/ubicaciones_gasolineras.json.'
FROM (VALUES
    ('CECILIA', 'MECHITA', 1.40),
    ('CECILIA', 'RIO VERDE', 33.40),
    ('CECILIA', 'BBHY SILVAN 1', 106.20),
    ('CECILIA', 'BABA SILVAN 2', 122.70),
    ('CECILIA', '1PETRILLO', 103.50),
    ('CECILIA', '2PETRILLO', 103.50),
    ('CECILIA', '2JIPIJAPA', 213.10),
    ('CECILIA', '3JIPIJAPA', 212.50),
    ('CECILIA', 'COCHANCAY', 8.70),
    ('CECILIA', 'RIRCAY', 1.30),
    ('CECILIA', 'MA. DEL CISNE', 29.90),
    ('CECILIA', 'SAN JACINTO', 10.30),
    ('CECILIA', 'ROCIO', 128.90),
    ('MECHITA', 'CECILIA', 1.00),
    ('MECHITA', 'RIO VERDE', 35.40),
    ('MECHITA', 'BBHY SILVAN 1', 108.10),
    ('MECHITA', 'BABA SILVAN 2', 124.70),
    ('MECHITA', '1PETRILLO', 105.50),
    ('MECHITA', '2PETRILLO', 105.50),
    ('MECHITA', '2JIPIJAPA', 215.10),
    ('MECHITA', '3JIPIJAPA', 214.40),
    ('MECHITA', 'COCHANCAY', 7.60),
    ('MECHITA', 'RIRCAY', 2.00),
    ('MECHITA', 'MA. DEL CISNE', 31.90),
    ('MECHITA', 'SAN JACINTO', 9.20),
    ('MECHITA', 'ROCIO', 127.80),
    ('RIO VERDE', 'CECILIA', 17.90),
    ('RIO VERDE', 'MECHITA', 19.80),
    ('RIO VERDE', 'BBHY SILVAN 1', 94.40),
    ('RIO VERDE', 'BABA SILVAN 2', 111.00),
    ('RIO VERDE', '1PETRILLO', 91.70),
    ('RIO VERDE', '2PETRILLO', 91.70),
    ('RIO VERDE', '2JIPIJAPA', 201.30),
    ('RIO VERDE', '3JIPIJAPA', 200.70),
    ('RIO VERDE', 'COCHANCAY', 25.50),
    ('RIO VERDE', 'RIRCAY', 16.70),
    ('RIO VERDE', 'MA. DEL CISNE', 18.20),
    ('RIO VERDE', 'SAN JACINTO', 27.10),
    ('RIO VERDE', 'ROCIO', 145.70),
    ('BBHY SILVAN 1', 'CECILIA', 106.40),
    ('BBHY SILVAN 1', 'MECHITA', 108.30),
    ('BBHY SILVAN 1', 'RIO VERDE', 88.60),
    ('BBHY SILVAN 1', 'BABA SILVAN 2', 25.10),
    ('BBHY SILVAN 1', '1PETRILLO', 93.70),
    ('BBHY SILVAN 1', '2PETRILLO', 93.70),
    ('BBHY SILVAN 1', '2JIPIJAPA', 192.70),
    ('BBHY SILVAN 1', '3JIPIJAPA', 192.00),
    ('BBHY SILVAN 1', 'COCHANCAY', 114.00),
    ('BBHY SILVAN 1', 'RIRCAY', 105.20),
    ('BBHY SILVAN 1', 'MA. DEL CISNE', 85.20),
    ('BBHY SILVAN 1', 'SAN JACINTO', 115.60),
    ('BBHY SILVAN 1', 'ROCIO', 234.20),
    ('BABA SILVAN 2', 'CECILIA', 122.70),
    ('BABA SILVAN 2', 'MECHITA', 124.60),
    ('BABA SILVAN 2', 'RIO VERDE', 104.90),
    ('BABA SILVAN 2', 'BBHY SILVAN 1', 25.20),
    ('BABA SILVAN 2', '1PETRILLO', 68.70),
    ('BABA SILVAN 2', '2PETRILLO', 68.70),
    ('BABA SILVAN 2', '2JIPIJAPA', 167.70),
    ('BABA SILVAN 2', '3JIPIJAPA', 167.00),
    ('BABA SILVAN 2', 'COCHANCAY', 130.30),
    ('BABA SILVAN 2', 'RIRCAY', 121.50),
    ('BABA SILVAN 2', 'MA. DEL CISNE', 101.40),
    ('BABA SILVAN 2', 'SAN JACINTO', 131.90),
    ('BABA SILVAN 2', 'ROCIO', 250.50),
    ('1PETRILLO', 'CECILIA', 104.90),
    ('1PETRILLO', 'MECHITA', 106.80),
    ('1PETRILLO', 'RIO VERDE', 87.10),
    ('1PETRILLO', 'BBHY SILVAN 1', 93.60),
    ('1PETRILLO', 'BABA SILVAN 2', 68.50),
    ('1PETRILLO', '2PETRILLO', 0.10),
    ('1PETRILLO', '2JIPIJAPA', 109.70),
    ('1PETRILLO', '3JIPIJAPA', 109.00),
    ('1PETRILLO', 'COCHANCAY', 112.50),
    ('1PETRILLO', 'RIRCAY', 103.70),
    ('1PETRILLO', 'MA. DEL CISNE', 83.60),
    ('1PETRILLO', 'SAN JACINTO', 114.10),
    ('1PETRILLO', 'ROCIO', 232.70),
    ('2PETRILLO', 'CECILIA', 104.80),
    ('2PETRILLO', 'MECHITA', 106.70),
    ('2PETRILLO', 'RIO VERDE', 87.00),
    ('2PETRILLO', 'BBHY SILVAN 1', 93.70),
    ('2PETRILLO', 'BABA SILVAN 2', 68.60),
    ('2PETRILLO', '1PETRILLO', 0.20),
    ('2PETRILLO', '2JIPIJAPA', 109.80),
    ('2PETRILLO', '3JIPIJAPA', 109.10),
    ('2PETRILLO', 'COCHANCAY', 112.40),
    ('2PETRILLO', 'RIRCAY', 103.60),
    ('2PETRILLO', 'MA. DEL CISNE', 83.60),
    ('2PETRILLO', 'SAN JACINTO', 114.00),
    ('2PETRILLO', 'ROCIO', 232.60),
    ('2JIPIJAPA', 'CECILIA', 214.10),
    ('2JIPIJAPA', 'MECHITA', 216.00),
    ('2JIPIJAPA', 'RIO VERDE', 196.40),
    ('2JIPIJAPA', 'BBHY SILVAN 1', 192.50),
    ('2JIPIJAPA', 'BABA SILVAN 2', 167.40),
    ('2JIPIJAPA', '1PETRILLO', 109.40),
    ('2JIPIJAPA', '2PETRILLO', 109.40),
    ('2JIPIJAPA', '3JIPIJAPA', 2.80),
    ('2JIPIJAPA', 'COCHANCAY', 221.70),
    ('2JIPIJAPA', 'RIRCAY', 212.90),
    ('2JIPIJAPA', 'MA. DEL CISNE', 192.90),
    ('2JIPIJAPA', 'SAN JACINTO', 223.40),
    ('2JIPIJAPA', 'ROCIO', 341.90),
    ('3JIPIJAPA', 'CECILIA', 211.30),
    ('3JIPIJAPA', 'MECHITA', 213.20),
    ('3JIPIJAPA', 'RIO VERDE', 193.60),
    ('3JIPIJAPA', 'BBHY SILVAN 1', 189.70),
    ('3JIPIJAPA', 'BABA SILVAN 2', 164.60),
    ('3JIPIJAPA', '1PETRILLO', 106.60),
    ('3JIPIJAPA', '2PETRILLO', 106.60),
    ('3JIPIJAPA', '2JIPIJAPA', 3.10),
    ('3JIPIJAPA', 'COCHANCAY', 218.90),
    ('3JIPIJAPA', 'RIRCAY', 210.10),
    ('3JIPIJAPA', 'MA. DEL CISNE', 190.10),
    ('3JIPIJAPA', 'SAN JACINTO', 220.50),
    ('3JIPIJAPA', 'ROCIO', 339.10),
    ('COCHANCAY', 'CECILIA', 8.90),
    ('COCHANCAY', 'MECHITA', 7.30),
    ('COCHANCAY', 'RIO VERDE', 41.00),
    ('COCHANCAY', 'BBHY SILVAN 1', 113.80),
    ('COCHANCAY', 'BABA SILVAN 2', 130.30),
    ('COCHANCAY', '1PETRILLO', 111.10),
    ('COCHANCAY', '2PETRILLO', 111.10),
    ('COCHANCAY', '2JIPIJAPA', 220.70),
    ('COCHANCAY', '3JIPIJAPA', 220.00),
    ('COCHANCAY', 'RIRCAY', 11.00),
    ('COCHANCAY', 'MA. DEL CISNE', 37.50),
    ('COCHANCAY', 'SAN JACINTO', 1.60),
    ('COCHANCAY', 'ROCIO', 120.20),
    ('RIRCAY', 'CECILIA', 1.20),
    ('RIRCAY', 'MECHITA', 2.60),
    ('RIRCAY', 'RIO VERDE', 32.10),
    ('RIRCAY', 'BBHY SILVAN 1', 104.80),
    ('RIRCAY', 'BABA SILVAN 2', 121.40),
    ('RIRCAY', '1PETRILLO', 102.20),
    ('RIRCAY', '2PETRILLO', 102.20),
    ('RIRCAY', '2JIPIJAPA', 211.80),
    ('RIRCAY', '3JIPIJAPA', 211.10),
    ('RIRCAY', 'COCHANCAY', 11.10),
    ('RIRCAY', 'MA. DEL CISNE', 28.60),
    ('RIRCAY', 'SAN JACINTO', 12.70),
    ('RIRCAY', 'ROCIO', 131.30),
    ('MA. DEL CISNE', 'CECILIA', 21.30),
    ('MA. DEL CISNE', 'MECHITA', 23.20),
    ('MA. DEL CISNE', 'RIO VERDE', 3.50),
    ('MA. DEL CISNE', 'BBHY SILVAN 1', 97.80),
    ('MA. DEL CISNE', 'BABA SILVAN 2', 114.30),
    ('MA. DEL CISNE', '1PETRILLO', 95.10),
    ('MA. DEL CISNE', '2PETRILLO', 95.10),
    ('MA. DEL CISNE', '2JIPIJAPA', 204.70),
    ('MA. DEL CISNE', '3JIPIJAPA', 204.10),
    ('MA. DEL CISNE', 'COCHANCAY', 28.90),
    ('MA. DEL CISNE', 'RIRCAY', 20.10),
    ('MA. DEL CISNE', 'SAN JACINTO', 30.50),
    ('MA. DEL CISNE', 'ROCIO', 149.10),
    ('SAN JACINTO', 'CECILIA', 11.00),
    ('SAN JACINTO', 'MECHITA', 9.50),
    ('SAN JACINTO', 'RIO VERDE', 43.20),
    ('SAN JACINTO', 'BBHY SILVAN 1', 115.90),
    ('SAN JACINTO', 'BABA SILVAN 2', 132.50),
    ('SAN JACINTO', '1PETRILLO', 113.30),
    ('SAN JACINTO', '2PETRILLO', 113.20),
    ('SAN JACINTO', '2JIPIJAPA', 222.90),
    ('SAN JACINTO', '3JIPIJAPA', 222.20),
    ('SAN JACINTO', 'COCHANCAY', 2.20),
    ('SAN JACINTO', 'RIRCAY', 13.20),
    ('SAN JACINTO', 'MA. DEL CISNE', 39.70),
    ('SAN JACINTO', 'ROCIO', 118.60),
    ('ROCIO', 'CECILIA', 129.00),
    ('ROCIO', 'MECHITA', 127.50),
    ('ROCIO', 'RIO VERDE', 161.10),
    ('ROCIO', 'BBHY SILVAN 1', 233.90),
    ('ROCIO', 'BABA SILVAN 2', 250.50),
    ('ROCIO', '1PETRILLO', 231.20),
    ('ROCIO', '2PETRILLO', 231.20),
    ('ROCIO', '2JIPIJAPA', 340.80),
    ('ROCIO', '3JIPIJAPA', 340.20),
    ('ROCIO', 'COCHANCAY', 120.20),
    ('ROCIO', 'RIRCAY', 131.20),
    ('ROCIO', 'MA. DEL CISNE', 157.60),
    ('ROCIO', 'SAN JACINTO', 119.10)
) AS r(origen,destino,kilometros)
JOIN gasolinera origen ON origen.nombre=r.origen
JOIN gasolinera destino ON destino.nombre=r.destino;
-- FIN TRAYECTOS ENTRE GASOLINERAS (generado)
-- Configuraciones para probar viajes en 2026; no son precios actuales verificados.
-- COSTO OPERATIVOS TRANSPORTE.xlsx, MECH-ROC-CECI-SJ!D15 y D17.
-- El archivo contiene otros valores por ruta; se adopta este ejemplo como factor común
-- de DESARROLLO. Confirmar consumo y precio reales antes de uso operativo.
INSERT INTO configuracion_combustible
    (consumo_galones_km,precio_por_galon,fecha_inicio,fecha_fin,observacion)
VALUES (0.153800,3.1030,'2026-01-01','2026-12-31',
    'PRUEBA: consumo y precio de MECH-ROC-CECI-SJ!D15/D17; vigencia 2026 ficticia. No acredita el precio actual del diésel.');

INSERT INTO configuracion_viatico(importe_diario,fecha_inicio,fecha_fin,observacion)
VALUES (12.00,'2026-01-01','2026-12-31',
    'Importe diario confirmado por el cliente; solo con viajes válidos. Vigencia 2026 de prueba.');

-- Una configuración por sentido, incluidos los trayectos generados anteriormente.
-- CERO PROVISIONAL: permite probar el flujo; NO confirma ausencia de peajes.
-- Completar los importes antes de crear viajes reales (luego se protege el histórico).
INSERT INTO configuracion_peaje_trayecto(id_trayecto,importe,fecha_inicio,fecha_fin,observacion)
SELECT id_trayecto,0.00,'2026-01-01','2026-12-31',
    'PRUEBA: peaje cero provisional, pendiente de confirmar para este sentido. No es una ruta verificada sin peaje.'
FROM trayecto ORDER BY id_trayecto;

-- Inicio del contador relativo de desarrollo; cero NO es una lectura real del odómetro.
UPDATE vehiculo SET kilometraje_base=0.00,fecha_inicio_control_km='2026-01-01 00:00:00';

-- Dos planes independientes por vehículo, sin inventar mantenimientos realizados.
-- Referencia cero provisional en la misma escala del contador de desarrollo.
INSERT INTO plan_mantenimiento_vehiculo
    (id_vehiculo,nombre,intervalo_km,kilometraje_referencia_inicial,anticipacion_aviso_km,estado,observacion)
SELECT v.id_vehiculo,p.nombre,p.intervalo_km,0.00,0.00,TRUE,
    'PRUEBA: referencia inicial cero; no acredita un servicio previo. Confirmar referencia y anticipación antes de operar.'
FROM vehiculo v CROSS JOIN (VALUES
    ('Mantenimiento de 8.000 km',8000.00),
    ('Mantenimiento de 80.000 km',80000.00)
) AS p(nombre,intervalo_km)
ORDER BY v.id_vehiculo,p.intervalo_km;

-- ESCENARIO SINTÉTICO DE INFORMES. No son operaciones importadas del cliente.
-- Vehículo AAJ0810, chofer AREVALO; La Troncal -> CECILIA -> La Troncal (22 km).
-- Se mantienen tarifas, distancias y configuraciones existentes del catálogo.
-- Tres viajes válidos (dos el mismo día) y uno anulado. Ver SEED_INFORMES.md.
DO $$
DECLARE
    vehiculo_id INTEGER;
    chofer_id INTEGER;
    producto_id INTEGER;
    tarifa_prueba tarifa%ROWTYPE;
    combustible configuracion_combustible%ROWTYPE;
    viatico configuracion_viatico%ROWTYPE;
    ida INTEGER;
    vuelta INTEGER;
    viaje_id INTEGER;
    viajes_ids INTEGER[] := ARRAY[]::INTEGER[];
    diario_id INTEGER;
    r RECORD;
BEGIN
    SELECT id_vehiculo INTO STRICT vehiculo_id FROM vehiculo WHERE placa='AAJ0810';
    SELECT id_chofer INTO STRICT chofer_id FROM chofer WHERE cedula='PENDIENTE-001';
    SELECT id_producto_transportado INTO STRICT producto_id FROM producto_transportado WHERE nombre='Diésel';
    SELECT ta.* INTO STRICT tarifa_prueba FROM tarifa ta
        JOIN terminal te USING(id_terminal) JOIN gasolinera g USING(id_gasolinera)
        WHERE te.nombre='Terminal La Troncal' AND g.nombre='CECILIA';
    SELECT id_trayecto INTO STRICT ida FROM trayecto
        WHERE id_terminal_origen=tarifa_prueba.id_terminal AND id_gasolinera_destino=tarifa_prueba.id_gasolinera;
    SELECT id_trayecto INTO STRICT vuelta FROM trayecto
        WHERE id_gasolinera_origen=tarifa_prueba.id_gasolinera AND id_terminal_destino=tarifa_prueba.id_terminal;
    SELECT * INTO STRICT combustible FROM configuracion_combustible WHERE DATE '2026-10-05' BETWEEN fecha_inicio AND fecha_fin;
    SELECT * INTO STRICT viatico FROM configuracion_viatico WHERE DATE '2026-10-05' BETWEEN fecha_inicio AND fecha_fin;

    FOR r IN SELECT * FROM (VALUES
        (DATE '2026-10-05',5000, FALSE),
        (DATE '2026-10-05',4000, FALSE),
        (DATE '2026-10-06',6000, FALSE),
        (DATE '2026-10-07',3000, TRUE)
    ) AS escenarios(inicio,galones,anulado)
    LOOP
        INSERT INTO viaje(id_vehiculo,id_chofer,fecha_inicio,estado,fecha_anulacion,motivo_anulacion)
        VALUES(vehiculo_id,chofer_id,r.inicio,CASE WHEN r.anulado THEN 'ANULADO' ELSE 'REGISTRADO' END,
            CASE WHEN r.anulado THEN TIMESTAMP '2026-10-07 12:00' END,
            CASE WHEN r.anulado THEN 'SEED: viaje de prueba anulado' END) RETURNING id_viaje INTO viaje_id;
        viajes_ids := array_append(viajes_ids,viaje_id);
        INSERT INTO tramo_viaje(id_viaje,id_trayecto,orden,id_configuracion_peaje_trayecto,peaje_aplicado,observacion)
        SELECT viaje_id,t.id_trayecto,CASE WHEN t.id_trayecto=ida THEN 1 ELSE 2 END,
            p.id_configuracion_peaje_trayecto,p.importe,'SEED: recorrido sintético para informes'
        FROM trayecto t JOIN configuracion_peaje_trayecto p USING(id_trayecto)
        WHERE t.id_trayecto IN (ida,vuelta) AND r.inicio::date BETWEEN p.fecha_inicio AND p.fecha_fin;
        INSERT INTO detalle_viaje(id_viaje,id_tarifa,id_producto_transportado,galones,tarifa_aplicada,valor_transporte)
        VALUES(viaje_id,tarifa_prueba.id_tarifa,producto_id,r.galones,tarifa_prueba.valor_por_galon,
            round(r.galones*tarifa_prueba.valor_por_galon,2));
        INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion,id_configuracion_combustible,
            kilometros_aplicados,consumo_galones_km_aplicado,precio_por_galon_aplicado,galones_estimados)
        SELECT viaje_id,'COMBUSTIBLE',round(round(sum(kilometros)*combustible.consumo_galones_km,6)*combustible.precio_por_galon,2),
            'SEED: combustible estimado',combustible.id_configuracion_combustible,sum(kilometros),
            combustible.consumo_galones_km,combustible.precio_por_galon,round(sum(kilometros)*combustible.consumo_galones_km,6)
        FROM tramo_viaje WHERE id_viaje=viaje_id;
        INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion)
        SELECT viaje_id,'PEAJE',sum(peaje_aplicado),'SEED: peajes estimados (cero provisional del catálogo)'
        FROM tramo_viaje WHERE id_viaje=viaje_id;
    END LOOP;

    -- En 057 el día 07 anulado conserva trabajo y costos; el 08 queda sin viaje.
    -- Distancia efectiva conocida SOLO en este escenario sintético, no en importaciones.
    IF EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='viaje' AND column_name='kilometraje_efectivo') THEN
        EXECUTE 'UPDATE viaje v SET kilometraje_efectivo=(SELECT sum(kilometros) FROM tramo_viaje t WHERE t.id_viaje=v.id_viaje) WHERE v.id_viaje=ANY($1) AND v.estado=''ANULADO''' USING viajes_ids;
    END IF;
    FOR r IN SELECT generate_series(DATE '2026-10-05',DATE '2026-10-08',INTERVAL '1 day')::date AS fecha LOOP
        PERFORM recalcular_remuneracion(chofer_id,r.fecha);
    END LOOP;
    FOR r IN SELECT fecha_inicio::date AS fecha,count(*)::int AS cantidad FROM viaje v
        WHERE id_viaje=ANY(viajes_ids) AND (estado='REGISTRADO' OR COALESCE((to_jsonb(v)->>'conservar_costos')::boolean,false)) GROUP BY fecha_inicio::date ORDER BY fecha
    LOOP
        INSERT INTO viatico_chofer(id_chofer,id_configuracion_viatico,fecha,importe_diario_aplicado,total)
        VALUES(chofer_id,viatico.id_configuracion_viatico,r.fecha,viatico.importe_diario,viatico.importe_diario)
        RETURNING id_viatico_chofer INTO diario_id;
        INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion,id_viatico_chofer)
        SELECT id_viaje,'VIATICO',
            (div(viatico.importe_diario*100,r.cantidad)+CASE WHEN posicion<=mod(viatico.importe_diario*100,r.cantidad) THEN 1 ELSE 0 END)/100,
            'SEED: asignación del viático diario',diario_id
        FROM (SELECT id_viaje,row_number() OVER(ORDER BY id_viaje) posicion FROM viaje v
            WHERE id_viaje=ANY(viajes_ids) AND fecha_inicio::date=r.fecha AND (estado='REGISTRADO' OR COALESCE((to_jsonb(v)->>'conservar_costos')::boolean,false))) seleccionados;
        IF r.fecha=DATE '2026-10-05' THEN
            PERFORM pg_temp.seed_resolucion(NULL,diario_id,r.fecha,14,NULL,'SEED-COMIDA-001');
        END IF;
    END LOOP;

    PERFORM pg_temp.seed_resolucion(viajes_ids[1],NULL,'2026-10-05',3,vehiculo_id,'SEED-PEAJE-001');
    PERFORM pg_temp.seed_resolucion(viajes_ids[3],NULL,'2026-10-06',5,vehiculo_id,'SEED-PEAJE-002');
    PERFORM pg_temp.seed_resolucion(viajes_ids[4],NULL,'2026-10-07',4,vehiculo_id,'SEED-PEAJE-003');
    PERFORM pg_temp.seed_resolucion(viajes_ids[1],NULL,'2026-10-05',99,vehiculo_id,'SEED-ANULADO-001',true);
    INSERT INTO gasto(fecha,monto,descripcion,numero_comprobante)
    VALUES('2026-10-06',25,'SEED: compra de mouse para oficina','SEED-GENERAL-001');

    -- Dos tanques completos con una carga parcial intermedia: 66 km y 12 galones.
    -- Totales finales ficticios con IVA incluido, conservados en el abastecimiento.
    -- Las cargas del mismo día se ordenan por odómetro.
    FOR r IN SELECT * FROM (VALUES
        (DATE '2026-10-05',1000,20,62.06,TRUE,'SEED-CARGA-001'),
        (DATE '2026-10-05',1044,4,12.41,FALSE,'SEED-CARGA-002'),
        (DATE '2026-10-06',1066,8,24.82,TRUE,'SEED-CARGA-003')
    ) AS cargas(fecha,odometro,galones,total,lleno,comprobante)
    LOOP
        INSERT INTO abastecimiento_combustible(id_vehiculo,monto,numero_comprobante,fecha_hora,kilometraje_odometro,galones,tanque_lleno,observacion)
        VALUES(vehiculo_id,r.total,r.comprobante,r.fecha,r.odometro,r.galones,r.lleno,'SEED: lectura ficticia para informes');
    END LOOP;
END $$;
-- Relaciones iniciales de empresas. Revisar la razón social antes de uso real.
INSERT INTO empresa(nombre,ruc)
SELECT min(nombre),btrim(ruc) FROM gasolinera WHERE NULLIF(btrim(ruc),'') IS NOT NULL GROUP BY btrim(ruc);
UPDATE gasolinera g SET id_empresa=e.id_empresa FROM empresa e WHERE btrim(g.ruc)=e.ruc;
-- El Excel aporta RUC de estaciones, no confirma el RUC de las empresas.
UPDATE empresa SET ruc=NULL;

-- Ejemplos del nuevo flujo: las cargas tienen factura y pago, sin duplicar su costo.
DO $$
DECLARE proveedor_id integer; factura_id integer; r record; trabajo_id integer;
BEGIN
 INSERT INTO proveedor(nombre) VALUES('SEED: combustible y taller') RETURNING id_proveedor INTO proveedor_id;
 FOR r IN SELECT a.id_abastecimiento_combustible,a.fecha_hora fecha,a.monto,a.numero_comprobante
   FROM abastecimiento_combustible a WHERE a.estado='REGISTRADO'
 LOOP
  INSERT INTO factura_proveedor(id_proveedor,numero_factura,fecha_emision,subtotal,descuento_total,impuestos,total)
   VALUES(proveedor_id,r.numero_comprobante,r.fecha,r.monto,0,0,r.monto) RETURNING id_factura_proveedor INTO factura_id;
  INSERT INTO detalle_factura_proveedor(id_factura_proveedor,tipo_concepto,descripcion,cantidad,precio_unitario,descuento,subtotal,porcentaje_impuesto,impuesto,total_linea)
   VALUES(factura_id,'SERVICIO','Combustible · total final',1,r.monto,0,r.monto,0,0,r.monto);
  UPDATE abastecimiento_combustible SET id_proveedor=proveedor_id WHERE id_abastecimiento_combustible=r.id_abastecimiento_combustible;
  INSERT INTO abastecimiento_factura VALUES(r.id_abastecimiento_combustible,factura_id);
  INSERT INTO pago_proveedor(id_factura_proveedor,fecha_pago,monto,forma_pago)
   VALUES(factura_id,r.fecha,r.monto,'EFECTIVO');
 END LOOP;
 INSERT INTO factura_proveedor(id_proveedor,numero_factura,fecha_emision,subtotal,descuento_total,impuestos,total)
  VALUES(proveedor_id,'SEED-TALLER-001','2026-10-07',200,0,0,200) RETURNING id_factura_proveedor INTO factura_id;
 INSERT INTO detalle_factura_proveedor(id_factura_proveedor,tipo_concepto,descripcion,cantidad,precio_unitario,descuento,subtotal,porcentaje_impuesto,impuesto,total_linea)
  VALUES(factura_id,'SERVICIO','Reparación de frenos',1,200,0,200,0,0,200);
 INSERT INTO mantenimiento(id_vehiculo,id_proveedor,fecha_inicio,tipo,clase,monto,id_factura_proveedor)
  SELECT id_vehiculo,proveedor_id,'2026-10-07','Reparación de frenos','CORRECTIVO',200,factura_id FROM vehiculo ORDER BY id_vehiculo LIMIT 1;
 INSERT INTO pago_proveedor(id_factura_proveedor,fecha_pago,monto,forma_pago)
  VALUES(factura_id,'2026-10-07',80,'EFECTIVO');
END $$;
-- Existencias de prueba: 100 galones al inicio; no representan una compra.
UPDATE vehiculo SET capacidad_combustible=100;
INSERT INTO combustible_control(id_vehiculo,fecha_inicio,saldo_inicial)
 SELECT id_vehiculo,'2026-10-01',100 FROM vehiculo;
-- Asignaciones de ejemplo tomadas de los viajes del propio seed.
UPDATE vehiculo v SET id_chofer_habitual=(SELECT x.id_chofer FROM viaje x JOIN chofer ch USING(id_chofer)
 WHERE x.id_vehiculo=v.id_vehiculo AND ch.estado ORDER BY x.id_viaje LIMIT 1);
COMMIT;
