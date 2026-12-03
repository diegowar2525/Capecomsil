-- CAPECOMSIL: esquema completo para una base vacía.
-- Todas las columnas y restricciones se definen en su CREATE TABLE.
-- El orden respeta las dependencias de las claves foráneas.

CREATE EXTENSION IF NOT EXISTS btree_gist;

-- =====================================================
-- TERMINAL
-- =====================================================

CREATE TABLE terminal (
    id_terminal INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    ubicacion VARCHAR(255),
    estado BOOLEAN NOT NULL DEFAULT TRUE
);

-- =====================================================
-- VEHICULO
-- =====================================================

CREATE TABLE vehiculo (
    imagen_url VARCHAR(2048),
    id_vehiculo INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kilometraje_base NUMERIC(12,2) CHECK (kilometraje_base >= 0),
    fecha_inicio_control_km TIMESTAMP,
    CONSTRAINT vehiculo_inicio_control CHECK (
        (kilometraje_base IS NULL) = (fecha_inicio_control_km IS NULL)
    ),
    placa VARCHAR(20) NOT NULL UNIQUE,
    marca VARCHAR(100),
    modelo VARCHAR(100),
    anio INTEGER,
    capacidad_galones NUMERIC(12, 2) NOT NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT chk_vehiculo_capacidad
        CHECK (capacidad_galones > 0),

    CONSTRAINT chk_vehiculo_anio
        CHECK (anio IS NULL OR anio > 0)
);

-- =====================================================
-- CHOFER
-- =====================================================

CREATE TABLE chofer (
    imagen_url VARCHAR(2048),
    id_chofer INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    cedula VARCHAR(20) UNIQUE,
    telefono VARCHAR(20),
    tipo_remuneracion VARCHAR(50) NOT NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT chk_chofer_tipo_remuneracion
        CHECK (tipo_remuneracion IN ('DIARIO_FIJO', 'DIA_TRABAJADO'))
);

-- =====================================================
-- GASOLINERA
-- =====================================================

CREATE TABLE gasolinera (
    id_gasolinera INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    ruc VARCHAR(20),
    direccion VARCHAR(255),
    telefono VARCHAR(20),
    correo VARCHAR(150),
    representante_legal VARCHAR(150),
    agente_retencion BOOLEAN NOT NULL DEFAULT FALSE,
    estado BOOLEAN NOT NULL DEFAULT TRUE
);

-- =====================================================
-- PROVEEDOR
-- =====================================================

CREATE TABLE proveedor (
    id_proveedor INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    ruc VARCHAR(20) UNIQUE,
    direccion VARCHAR(255),
    telefono VARCHAR(20),
    correo VARCHAR(150),
    estado BOOLEAN NOT NULL DEFAULT TRUE
);

-- =====================================================
-- CATEGORIA_PRODUCTO
-- =====================================================

CREATE TABLE categoria_producto (
    es_llanta BOOLEAN NOT NULL DEFAULT FALSE,
    id_categoria INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    descripcion TEXT,
    estado BOOLEAN NOT NULL DEFAULT TRUE
);

-- =====================================================
-- PRODUCTO_TRANSPORTADO
-- =====================================================

CREATE TABLE producto_transportado (
    id_producto_transportado INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    descripcion TEXT,
    unidad_medida VARCHAR(30) NOT NULL DEFAULT 'galón' CONSTRAINT producto_transportado_unidad_galon CHECK (unidad_medida = 'galón'),
    estado BOOLEAN NOT NULL DEFAULT TRUE
);

-- =====================================================
-- PRODUCTO
-- =====================================================

CREATE TABLE producto (
    condicion_llanta VARCHAR(20),
    CONSTRAINT chk_producto_condicion_llanta CHECK (condicion_llanta IN ('NUEVA', 'REENCAUCHADA')),
    imagen_url VARCHAR(2048),
    id_producto INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_categoria INTEGER NOT NULL,

    nombre VARCHAR(150) NOT NULL,
    medida VARCHAR(50),
    modelo VARCHAR(100),
    marca VARCHAR(100),
    descripcion TEXT,
    unidad_medida VARCHAR(30) NOT NULL,
    stock_minimo NUMERIC(12, 2) NOT NULL DEFAULT 0,
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_producto_categoria
        FOREIGN KEY (id_categoria)
        REFERENCES categoria_producto(id_categoria),

    CONSTRAINT chk_producto_stock_minimo
        CHECK (stock_minimo >= 0)
);

-- =====================================================
-- TARIFA
-- =====================================================

CREATE TABLE tarifa (
    id_tarifa INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_gasolinera INTEGER NOT NULL,
    id_terminal INTEGER NOT NULL,
    valor_por_galon NUMERIC(12, 4) NOT NULL,
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE,
    estado BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT fk_tarifa_gasolinera
        FOREIGN KEY (id_gasolinera)
        REFERENCES gasolinera(id_gasolinera),

    CONSTRAINT fk_tarifa_terminal
        FOREIGN KEY (id_terminal)
        REFERENCES terminal(id_terminal),

    CONSTRAINT chk_tarifa_valor
        CHECK (valor_por_galon >= 0),

    CONSTRAINT chk_tarifa_fechas
        CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio),

    CONSTRAINT tarifa_sin_solapamientos
    EXCLUDE USING gist (
        id_gasolinera WITH =,
        id_terminal WITH =,
        daterange(fecha_inicio, fecha_fin, '[]') WITH &&
    )
);

-- =====================================================
-- LIQUIDACION
-- =====================================================

CREATE TABLE liquidacion (
    id_liquidacion INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_gasolinera INTEGER NOT NULL,

    fecha_generacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_limite_confirmacion DATE,
    fecha_confirmacion TIMESTAMP,
    fecha_envio TIMESTAMP,
    fecha_anulacion TIMESTAMP,
    motivo_anulacion VARCHAR(150),

    periodo_inicio DATE NOT NULL,
    periodo_fin DATE NOT NULL,

    total_galones NUMERIC(14, 2) NOT NULL DEFAULT 0,
    valor_transporte NUMERIC(14, 2) NOT NULL DEFAULT 0,
    retencion NUMERIC(14, 2) NOT NULL DEFAULT 0,
    recargo NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_liquidacion NUMERIC(14, 2) NOT NULL DEFAULT 0,

    estado VARCHAR(30) NOT NULL DEFAULT 'BORRADOR',
    observacion TEXT,

    CONSTRAINT liquidacion_estado CHECK (estado IN ('BORRADOR','PREPARADA','CONFIRMADA','ANULADA')),
    CONSTRAINT liquidacion_fechas CHECK (
        (estado='BORRADOR' AND fecha_envio IS NULL AND fecha_confirmacion IS NULL AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
        OR (estado='PREPARADA' AND fecha_envio IS NOT NULL AND fecha_confirmacion IS NULL AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
        OR (estado='CONFIRMADA' AND fecha_envio IS NOT NULL AND fecha_confirmacion IS NOT NULL AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
        OR (estado='ANULADA' AND fecha_anulacion IS NOT NULL AND motivo_anulacion IS NOT NULL AND btrim(motivo_anulacion)<>'')
    ),
    CONSTRAINT liquidacion_orden_fechas CHECK (
        (fecha_confirmacion IS NULL OR (fecha_envio IS NOT NULL AND fecha_confirmacion>=fecha_envio))
        AND (fecha_anulacion IS NULL OR (fecha_anulacion>=COALESCE(fecha_confirmacion,fecha_envio,fecha_generacion)))
    ),

    CONSTRAINT fk_liquidacion_gasolinera
        FOREIGN KEY (id_gasolinera)
        REFERENCES gasolinera(id_gasolinera),

    CONSTRAINT chk_liquidacion_periodo
        CHECK (periodo_fin >= periodo_inicio),

    CONSTRAINT chk_liquidacion_valores
        CHECK (
            total_galones >= 0
            AND valor_transporte >= 0
            AND retencion >= 0
            AND recargo >= 0
            AND total_liquidacion >= 0
        )
);

-- =====================================================
-- VIAJE
-- =====================================================

CREATE TABLE viaje (
    id_viaje INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_vehiculo INTEGER NOT NULL,
    id_chofer INTEGER NOT NULL,

    fecha_inicio TIMESTAMP NOT NULL,
    fecha_fin TIMESTAMP NOT NULL,
    CONSTRAINT viaje_horario CHECK (fecha_fin > fecha_inicio AND fecha_fin::date = fecha_inicio::date),
    estado VARCHAR(30) NOT NULL DEFAULT 'REGISTRADO',
    fecha_anulacion TIMESTAMP,
    motivo_anulacion VARCHAR(150),
    CONSTRAINT chk_viaje_estado CHECK (estado IN ('REGISTRADO', 'ANULADO')),
    CONSTRAINT horario_viaje_vehiculo EXCLUDE USING gist
        (id_vehiculo WITH =, tsrange(fecha_inicio,fecha_fin,'[)') WITH &&) WHERE (estado='REGISTRADO'),
    CONSTRAINT horario_viaje_chofer EXCLUDE USING gist
        (id_chofer WITH =, tsrange(fecha_inicio,fecha_fin,'[)') WITH &&) WHERE (estado='REGISTRADO'),

    CONSTRAINT fk_viaje_vehiculo
        FOREIGN KEY (id_vehiculo)
        REFERENCES vehiculo(id_vehiculo),

    CONSTRAINT fk_viaje_chofer
        FOREIGN KEY (id_chofer)
        REFERENCES chofer(id_chofer)
);

-- =====================================================
-- DETALLE_VIAJE
-- =====================================================

CREATE TABLE trayecto (
    id_trayecto INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL CHECK (btrim(nombre) <> ''),
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    id_terminal_origen INTEGER REFERENCES terminal(id_terminal),
    id_gasolinera_origen INTEGER REFERENCES gasolinera(id_gasolinera),
    id_terminal_destino INTEGER REFERENCES terminal(id_terminal),
    id_gasolinera_destino INTEGER REFERENCES gasolinera(id_gasolinera),
    kilometros NUMERIC(10,2) NOT NULL CHECK (kilometros > 0),
    observacion TEXT,
    CONSTRAINT chk_trayecto_origen CHECK (num_nonnulls(id_terminal_origen, id_gasolinera_origen) = 1),
    CONSTRAINT chk_trayecto_destino CHECK (num_nonnulls(id_terminal_destino, id_gasolinera_destino) = 1),
    CONSTRAINT chk_trayecto_distinto CHECK (
        id_terminal_origen IS DISTINCT FROM id_terminal_destino
        OR id_gasolinera_origen IS DISTINCT FROM id_gasolinera_destino
    )
);


-- Configuraciones con vigencia para costos automáticos.
CREATE TABLE configuracion_combustible (
    id_configuracion_combustible INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    consumo_galones_km NUMERIC(12,6) NOT NULL CHECK (consumo_galones_km > 0),
    precio_por_galon NUMERIC(12,4) NOT NULL CHECK (precio_por_galon > 0),
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE,
    observacion TEXT,
    CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio),
    EXCLUDE USING gist (daterange(fecha_inicio,fecha_fin,'[]') WITH &&)
);

CREATE TABLE configuracion_viatico (
    id_configuracion_viatico INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    importe_diario NUMERIC(12,2) NOT NULL CHECK (importe_diario > 0),
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE,
    observacion TEXT,
    CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio),
    EXCLUDE USING gist (daterange(fecha_inicio,fecha_fin,'[]') WITH &&)
);

CREATE TABLE viatico_chofer (
    id_viatico_chofer INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_chofer INTEGER NOT NULL REFERENCES chofer(id_chofer),
    id_configuracion_viatico INTEGER NOT NULL REFERENCES configuracion_viatico(id_configuracion_viatico),
    fecha DATE NOT NULL,
    importe_diario_aplicado NUMERIC(12,2) NOT NULL CHECK (importe_diario_aplicado > 0),
    total NUMERIC(12,2) NOT NULL,
    fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (id_chofer,fecha),
    CHECK (total = 0 OR total = importe_diario_aplicado)
);

CREATE TABLE configuracion_peaje_trayecto (
    id_configuracion_peaje_trayecto INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_trayecto INTEGER NOT NULL REFERENCES trayecto(id_trayecto),
    importe NUMERIC(12,2) NOT NULL CHECK (importe >= 0),
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE,
    observacion TEXT,
    UNIQUE (id_configuracion_peaje_trayecto,id_trayecto),
    CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio),
    EXCLUDE USING gist (id_trayecto WITH =, daterange(fecha_inicio,fecha_fin,'[]') WITH &&)
);

CREATE TABLE tramo_viaje (
    id_tramo_viaje INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_viaje INTEGER NOT NULL REFERENCES viaje(id_viaje),
    id_trayecto INTEGER NOT NULL REFERENCES trayecto(id_trayecto),
    id_configuracion_peaje_trayecto INTEGER NOT NULL,
    peaje_aplicado NUMERIC(12,2) NOT NULL CHECK (peaje_aplicado >= 0),
    FOREIGN KEY (id_configuracion_peaje_trayecto,id_trayecto)
        REFERENCES configuracion_peaje_trayecto(id_configuracion_peaje_trayecto,id_trayecto),
    orden INTEGER NOT NULL CHECK (orden > 0),
    kilometros NUMERIC(10,2) NOT NULL CHECK (kilometros > 0),
    observacion TEXT,
    CONSTRAINT uq_tramo_viaje_orden UNIQUE (id_viaje, orden) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX idx_tramo_trayecto ON tramo_viaje(id_trayecto);

CREATE TABLE detalle_viaje (
    id_detalle_viaje INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_viaje INTEGER NOT NULL,
    id_tarifa INTEGER NOT NULL,
    id_producto_transportado INTEGER NOT NULL,
    CONSTRAINT fk_detalle_viaje_tarifa FOREIGN KEY (id_tarifa) REFERENCES tarifa(id_tarifa),

    galones NUMERIC(14, 2) NOT NULL,
    tarifa_aplicada NUMERIC(12, 4) NOT NULL,
    valor_transporte NUMERIC(14, 2) NOT NULL,

    CONSTRAINT fk_detalle_viaje_viaje
        FOREIGN KEY (id_viaje)
        REFERENCES viaje(id_viaje),

    CONSTRAINT fk_detalle_viaje_producto
        FOREIGN KEY (id_producto_transportado)
        REFERENCES producto_transportado(id_producto_transportado),

    CONSTRAINT chk_detalle_viaje_valores
        CHECK (
            galones > 0
            AND tarifa_aplicada >= 0
            AND valor_transporte >= 0
        )
);

-- =====================================================
-- COSTO_VIAJE
-- =====================================================

CREATE TABLE detalle_liquidacion (
    id_detalle_liquidacion INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_liquidacion INTEGER NOT NULL REFERENCES liquidacion(id_liquidacion),
    id_detalle_viaje INTEGER NOT NULL REFERENCES detalle_viaje(id_detalle_viaje),
    galones NUMERIC(14,2) NOT NULL CHECK (galones>0),
    tarifa_aplicada NUMERIC(12,4) NOT NULL CHECK (tarifa_aplicada>=0),
    valor_transporte NUMERIC(14,2) NOT NULL CHECK (valor_transporte>=0),
    CONSTRAINT detalle_liquidacion_entrega_unica UNIQUE(id_liquidacion,id_detalle_viaje)
);
CREATE INDEX idx_detalle_liquidacion_entrega ON detalle_liquidacion(id_detalle_viaje);

-- Remuneración diaria y sus referencias históricas.
CREATE TABLE configuracion_remuneracion (
    id_configuracion_remuneracion INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    importe_diario NUMERIC(12,2) NOT NULL CHECK (importe_diario > 0),
    adicional_dia_especial NUMERIC(12,2) NOT NULL CHECK (adicional_dia_especial >= 0),
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE,
    observacion TEXT,
    CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio),
    CONSTRAINT remuneracion_vigencias EXCLUDE USING gist (daterange(fecha_inicio,fecha_fin,'[]') WITH &&)
);

CREATE TABLE feriado (
    id_feriado INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fecha DATE NOT NULL UNIQUE,
    descripcion VARCHAR(150) NOT NULL CHECK (btrim(descripcion) <> ''),
    observacion TEXT
);

CREATE TABLE remuneracion_chofer (
    id_remuneracion_chofer INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_chofer INTEGER NOT NULL REFERENCES chofer(id_chofer),
    id_configuracion_remuneracion INTEGER NOT NULL REFERENCES configuracion_remuneracion(id_configuracion_remuneracion),
    id_feriado INTEGER REFERENCES feriado(id_feriado),
    fecha DATE NOT NULL,
    tipo_remuneracion_aplicado VARCHAR(20) NOT NULL CHECK (tipo_remuneracion_aplicado IN ('DIARIO_FIJO','DIA_TRABAJADO')),
    trabajo_realizado BOOLEAN NOT NULL,
    es_domingo BOOLEAN NOT NULL,
    importe_base NUMERIC(12,2) NOT NULL CHECK (importe_base >= 0),
    importe_adicional NUMERIC(12,2) NOT NULL CHECK (importe_adicional >= 0),
    total NUMERIC(12,2) NOT NULL CHECK (total = importe_base + importe_adicional),
    fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    observacion TEXT,
    UNIQUE (id_chofer,fecha)
);


CREATE TABLE costo_viaje (
    id_costo INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_viaje INTEGER NOT NULL,
    id_remuneracion_chofer INTEGER REFERENCES remuneracion_chofer(id_remuneracion_chofer),
    id_viatico_chofer INTEGER REFERENCES viatico_chofer(id_viatico_chofer),
    id_configuracion_combustible INTEGER REFERENCES configuracion_combustible(id_configuracion_combustible),
    kilometros_aplicados NUMERIC(12,2),
    consumo_galones_km_aplicado NUMERIC(12,6),
    precio_por_galon_aplicado NUMERIC(12,4),
    galones_estimados NUMERIC(18,6),
    UNIQUE (id_viaje,id_remuneracion_chofer),
    UNIQUE (id_viaje,tipo_costo),
    CHECK (tipo_costo IN ('CHOFER','VIATICO','COMBUSTIBLE','PEAJE')),
    CHECK ((tipo_costo='VIATICO') = (id_viatico_chofer IS NOT NULL)),
    CHECK (
        (tipo_costo='COMBUSTIBLE'
            AND id_configuracion_combustible IS NOT NULL
            AND kilometros_aplicados IS NOT NULL AND kilometros_aplicados > 0
            AND consumo_galones_km_aplicado IS NOT NULL AND consumo_galones_km_aplicado > 0
            AND precio_por_galon_aplicado IS NOT NULL AND precio_por_galon_aplicado > 0
            AND galones_estimados IS NOT NULL AND galones_estimados > 0)
        OR (tipo_costo<>'COMBUSTIBLE'
            AND num_nonnulls(id_configuracion_combustible,kilometros_aplicados,
                consumo_galones_km_aplicado,precio_por_galon_aplicado,galones_estimados)=0)
    ),
    CONSTRAINT remuneracion_costo_origen CHECK ((tipo_costo='CHOFER') = (id_remuneracion_chofer IS NOT NULL)),
    tipo_costo VARCHAR(100) NOT NULL,
    valor NUMERIC(12, 2) NOT NULL,
    descripcion TEXT,

    CONSTRAINT fk_costo_viaje
        FOREIGN KEY (id_viaje)
        REFERENCES viaje(id_viaje),

    CONSTRAINT chk_costo_viaje_valor
        CHECK (valor >= 0)
);

-- =====================================================
-- FACTURA
-- =====================================================

CREATE TABLE factura (
    id_factura INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_liquidacion INTEGER NOT NULL UNIQUE,

    numero_factura VARCHAR(50) NOT NULL UNIQUE,
    fecha_emision DATE NOT NULL DEFAULT CURRENT_DATE,
    fecha_vencimiento DATE,

    subtotal NUMERIC(14, 2) NOT NULL,
    retencion NUMERIC(14, 2) NOT NULL DEFAULT 0,
    valor_neto NUMERIC(14, 2) NOT NULL,

    estado VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE',
    observacion TEXT,

    CONSTRAINT fk_factura_liquidacion
        FOREIGN KEY (id_liquidacion)
        REFERENCES liquidacion(id_liquidacion),

    CONSTRAINT chk_factura_valores
        CHECK (subtotal >= 0 AND retencion >= 0 AND valor_neto >= 0)
);

-- =====================================================
-- PAGO
-- =====================================================

CREATE TABLE pago (
    id_pago INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_factura INTEGER NOT NULL,

    fecha_pago DATE NOT NULL DEFAULT CURRENT_DATE,
    monto NUMERIC(14, 2) NOT NULL,
    forma_pago VARCHAR(50),
    banco VARCHAR(100),
    numero_comprobante VARCHAR(100),
    observacion TEXT,

    CONSTRAINT fk_pago_factura
        FOREIGN KEY (id_factura)
        REFERENCES factura(id_factura),

    CONSTRAINT chk_pago_monto
        CHECK (monto > 0)
);

-- =====================================================
-- GASTO
-- =====================================================

CREATE TABLE gasto (
    id_gasto INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_viaje INTEGER,
    id_vehiculo INTEGER,
    id_proveedor INTEGER,

    id_viatico_chofer INTEGER REFERENCES viatico_chofer(id_viatico_chofer),
    estado VARCHAR(20) NOT NULL DEFAULT 'REGISTRADO' CHECK (estado IN ('REGISTRADO','ANULADO')),
    fecha_anulacion TIMESTAMP,
    motivo_anulacion VARCHAR(150),
    CHECK (
        (estado='REGISTRADO' AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
        OR (estado='ANULADO' AND fecha_anulacion IS NOT NULL
            AND motivo_anulacion IS NOT NULL AND btrim(motivo_anulacion)<>'')
    ),
    CHECK (id_viatico_chofer IS NULL OR (tipo_gasto='VIATICO' AND id_viaje IS NULL)),
    fecha DATE NOT NULL DEFAULT CURRENT_DATE,
    tipo_gasto VARCHAR(100) NOT NULL,
    monto NUMERIC(14, 2) NOT NULL,
    descripcion TEXT,
    numero_comprobante VARCHAR(100),
    observacion TEXT,

    CONSTRAINT fk_gasto_viaje
        FOREIGN KEY (id_viaje)
        REFERENCES viaje(id_viaje),

    CONSTRAINT fk_gasto_vehiculo
        FOREIGN KEY (id_vehiculo)
        REFERENCES vehiculo(id_vehiculo),

    CONSTRAINT fk_gasto_proveedor
        FOREIGN KEY (id_proveedor)
        REFERENCES proveedor(id_proveedor),

    CONSTRAINT chk_gasto_monto
        CHECK (monto >= 0)
);

-- =====================================================
-- FACTURA_PROVEEDOR
-- =====================================================

CREATE TABLE factura_proveedor (
    id_factura_proveedor INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_proveedor INTEGER NOT NULL,

    numero_factura VARCHAR(50) NOT NULL,
    fecha_emision DATE NOT NULL,
    fecha_vencimiento DATE,
    subtotal NUMERIC(14, 2) NOT NULL,
    descuento_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
    impuestos NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total NUMERIC(14, 2) NOT NULL,
    estado VARCHAR(30) NOT NULL DEFAULT 'REGISTRADA',
    fecha_anulacion TIMESTAMP,
    motivo_anulacion VARCHAR(150),
    CONSTRAINT chk_factura_proveedor_estado CHECK (estado IN ('REGISTRADA','ANULADA')),

    CONSTRAINT fk_factura_proveedor_proveedor
        FOREIGN KEY (id_proveedor)
        REFERENCES proveedor(id_proveedor),

    CONSTRAINT chk_factura_proveedor_monto
        CHECK (subtotal >= 0 AND descuento_total >= 0 AND impuestos >= 0 AND total = subtotal + impuestos),

    CONSTRAINT uq_factura_proveedor_numero
        UNIQUE (id_proveedor, numero_factura)
);

-- =====================================================
-- DETALLE_FACTURA_PROVEEDOR
-- =====================================================

CREATE TABLE detalle_factura_proveedor (
    id_detalle_factura_proveedor INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_factura_proveedor INTEGER NOT NULL,
    id_producto INTEGER,
    tipo_concepto VARCHAR(20) NOT NULL,
    descripcion TEXT NOT NULL,

    cantidad NUMERIC(12, 2) NOT NULL,
    precio_unitario NUMERIC(12, 2) NOT NULL,
    descuento NUMERIC(14, 2) NOT NULL DEFAULT 0,
    subtotal NUMERIC(14, 2) NOT NULL,
    porcentaje_impuesto NUMERIC(7, 4) NOT NULL,
    impuesto NUMERIC(14, 2) NOT NULL,
    total_linea NUMERIC(14, 2) NOT NULL,

    CONSTRAINT chk_detalle_factura_concepto
        CHECK ((tipo_concepto = 'PRODUCTO' AND id_producto IS NOT NULL)
            OR (tipo_concepto = 'SERVICIO' AND id_producto IS NULL)),
    CONSTRAINT chk_detalle_factura_descripcion CHECK (btrim(descripcion) <> ''),

    CONSTRAINT fk_detalle_factura_proveedor_factura
        FOREIGN KEY (id_factura_proveedor)
        REFERENCES factura_proveedor(id_factura_proveedor),

    CONSTRAINT fk_detalle_factura_proveedor_producto
        FOREIGN KEY (id_producto)
        REFERENCES producto(id_producto),

    CONSTRAINT chk_detalle_factura_proveedor_valores
        CHECK (
            cantidad > 0
            AND precio_unitario >= 0
            AND descuento >= 0
            AND descuento <= round(cantidad * precio_unitario, 2)
            AND subtotal = round(cantidad * precio_unitario, 2) - descuento
            AND porcentaje_impuesto BETWEEN 0 AND 100
            AND impuesto = round(subtotal * porcentaje_impuesto / 100, 2)
            AND total_linea = subtotal + impuesto
        )
);

-- =====================================================
-- PAGO_PROVEEDOR
-- =====================================================

CREATE TABLE pago_proveedor (
    id_pago_proveedor INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_factura_proveedor INTEGER NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'REGISTRADO',
    fecha_anulacion TIMESTAMP,
    motivo_anulacion VARCHAR(150),
    CONSTRAINT chk_pago_proveedor_estado CHECK (estado IN ('REGISTRADO','ANULADO')),
    CONSTRAINT chk_pago_proveedor_anulacion CHECK (
        (estado='REGISTRADO' AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
        OR (estado='ANULADO' AND fecha_anulacion IS NOT NULL AND motivo_anulacion IS NOT NULL AND btrim(motivo_anulacion) <> '')
    ),

    fecha_pago DATE NOT NULL DEFAULT CURRENT_DATE,
    monto NUMERIC(14, 2) NOT NULL,
    forma_pago VARCHAR(50),
    numero_cheque VARCHAR(100),
    numero_comprobante VARCHAR(100),
    observacion TEXT,

    CONSTRAINT fk_pago_proveedor_factura
        FOREIGN KEY (id_factura_proveedor)
        REFERENCES factura_proveedor(id_factura_proveedor),

    CONSTRAINT chk_pago_proveedor_monto
        CHECK (monto > 0)
);

-- =====================================================
-- MANTENIMIENTO
-- =====================================================

CREATE INDEX idx_pago_proveedor_factura ON pago_proveedor(id_factura_proveedor);

CREATE TABLE mantenimiento (
    id_mantenimiento INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    estado VARCHAR(20) NOT NULL DEFAULT 'REGISTRADO' CHECK (estado IN ('REGISTRADO', 'ANULADO')),
    fecha_anulacion TIMESTAMP,
    motivo_anulacion VARCHAR(150),
    id_vehiculo INTEGER NOT NULL,
    id_proveedor INTEGER,

    fecha_inicio TIMESTAMP NOT NULL,
    fecha_fin TIMESTAMP,
    CHECK (fecha_fin IS NULL OR fecha_fin > fecha_inicio),
    CONSTRAINT horario_mantenimiento EXCLUDE USING gist
        (id_vehiculo WITH =, tsrange(fecha_inicio,fecha_fin,'[)') WITH &&) WHERE (estado='REGISTRADO'),
    tipo VARCHAR(100) NOT NULL,
    monto NUMERIC(14, 2) NOT NULL,
    descripcion TEXT,
    observacion TEXT,

    CONSTRAINT fk_mantenimiento_vehiculo
        FOREIGN KEY (id_vehiculo)
        REFERENCES vehiculo(id_vehiculo),

    CONSTRAINT fk_mantenimiento_proveedor
        FOREIGN KEY (id_proveedor)
        REFERENCES proveedor(id_proveedor),

    CONSTRAINT chk_mantenimiento_monto
        CHECK (monto >= 0)
);

-- =====================================================
-- PLANES DE MANTENIMIENTO Y ABASTECIMIENTOS
-- =====================================================

-- Planes independientes por vehículo; no generan consumos de inventario.
CREATE TABLE plan_mantenimiento_vehiculo (
    id_plan_mantenimiento_vehiculo INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_vehiculo INTEGER NOT NULL REFERENCES vehiculo(id_vehiculo),
    nombre VARCHAR(150) NOT NULL CHECK (btrim(nombre) <> ''),
    intervalo_km NUMERIC(12,2) NOT NULL CHECK (intervalo_km > 0),
    kilometraje_referencia_inicial NUMERIC(12,2) NOT NULL CHECK (kilometraje_referencia_inicial >= 0),
    anticipacion_aviso_km NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (anticipacion_aviso_km >= 0),
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    observacion TEXT
);
CREATE INDEX idx_plan_mantenimiento_vehiculo ON plan_mantenimiento_vehiculo(id_vehiculo);

CREATE TABLE cumplimiento_plan_mantenimiento (
    id_cumplimiento_plan_mantenimiento INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_mantenimiento INTEGER NOT NULL REFERENCES mantenimiento(id_mantenimiento),
    id_plan_mantenimiento_vehiculo INTEGER NOT NULL REFERENCES plan_mantenimiento_vehiculo(id_plan_mantenimiento_vehiculo),
    kilometraje_aplicado NUMERIC(12,2) NOT NULL CHECK (kilometraje_aplicado >= 0),
    UNIQUE (id_mantenimiento,id_plan_mantenimiento_vehiculo)
);
CREATE INDEX idx_cumplimiento_plan ON cumplimiento_plan_mantenimiento(id_plan_mantenimiento_vehiculo);

-- El importe, comprobante y estado de anulación pertenecen al gasto asociado.
-- Un gasto puede respaldar una sola carga; no se duplican importes aquí.
CREATE TABLE abastecimiento_combustible (
    id_abastecimiento_combustible INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_vehiculo INTEGER NOT NULL REFERENCES vehiculo(id_vehiculo),
    id_gasto INTEGER NOT NULL UNIQUE REFERENCES gasto(id_gasto),
    fecha_hora TIMESTAMP NOT NULL,
    kilometraje_odometro NUMERIC(12,2) NOT NULL CHECK (kilometraje_odometro >= 0),
    galones NUMERIC(12,4) NOT NULL CHECK (galones > 0),
    precio_por_galon NUMERIC(12,4) NOT NULL CHECK (precio_por_galon > 0),
    tanque_lleno BOOLEAN NOT NULL,
    observacion TEXT
);
CREATE INDEX idx_abastecimiento_vehiculo_fecha ON abastecimiento_combustible(id_vehiculo,fecha_hora);

-- =====================================================
-- DETALLE_MANTENIMIENTO
-- =====================================================
CREATE TABLE detalle_mantenimiento (
    id_detalle_mantenimiento INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_mantenimiento INTEGER NOT NULL,
    id_producto INTEGER,
    origen_producto VARCHAR(20) NOT NULL DEFAULT 'INVENTARIO',
    descripcion_producto VARCHAR(200),
    CONSTRAINT chk_detalle_mantenimiento_origen CHECK (
        (origen_producto = 'INVENTARIO' AND id_producto IS NOT NULL)
        OR (origen_producto = 'EXTERNO' AND id_producto IS NULL
            AND descripcion_producto IS NOT NULL AND btrim(descripcion_producto) <> '')
    ),


    cantidad NUMERIC(12, 2) NOT NULL,
    observacion TEXT,

    CONSTRAINT fk_detalle_mantenimiento_mantenimiento
        FOREIGN KEY (id_mantenimiento)
        REFERENCES mantenimiento(id_mantenimiento),

    CONSTRAINT fk_detalle_mantenimiento_producto
        FOREIGN KEY (id_producto)
        REFERENCES producto(id_producto),

    CONSTRAINT chk_detalle_mantenimiento_cantidad
        CHECK (cantidad > 0)
);

-- =====================================================
-- RECEPCION_COMPRA
-- =====================================================

CREATE TABLE recepcion_compra (
    id_recepcion_compra INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    fecha_anulacion TIMESTAMP,
    motivo_anulacion VARCHAR(150),
    id_factura_proveedor INTEGER NOT NULL,
    fecha_recepcion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    numero_comprobante VARCHAR(100),
    observacion TEXT,
    estado VARCHAR(20) NOT NULL DEFAULT 'REGISTRADA',

    CONSTRAINT fk_recepcion_factura_proveedor
        FOREIGN KEY (id_factura_proveedor)
        REFERENCES factura_proveedor(id_factura_proveedor),
    CONSTRAINT chk_recepcion_estado
        CHECK (estado IN ('REGISTRADA', 'ANULADA'))
);

-- =====================================================
-- DETALLE_RECEPCION_COMPRA
-- =====================================================

CREATE TABLE detalle_recepcion_compra (
    id_detalle_recepcion_compra INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_recepcion_compra INTEGER NOT NULL,
    id_detalle_factura_proveedor INTEGER NOT NULL,
    cantidad_recibida NUMERIC(12, 2) NOT NULL,
    observacion TEXT,

    CONSTRAINT fk_detalle_recepcion_cabecera
        FOREIGN KEY (id_recepcion_compra)
        REFERENCES recepcion_compra(id_recepcion_compra),
    CONSTRAINT fk_detalle_recepcion_factura
        FOREIGN KEY (id_detalle_factura_proveedor)
        REFERENCES detalle_factura_proveedor(id_detalle_factura_proveedor),
    CONSTRAINT uq_recepcion_detalle_factura
        UNIQUE (id_recepcion_compra, id_detalle_factura_proveedor),
    CONSTRAINT chk_detalle_recepcion_cantidad
        CHECK (cantidad_recibida > 0)
);

-- =====================================================
-- MOVIMIENTO_INVENTARIO
-- =====================================================

CREATE TABLE movimiento_inventario (
    id_movimiento INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_producto INTEGER NOT NULL,

    fecha TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    tipo_movimiento VARCHAR(20) NOT NULL,
    cantidad NUMERIC(12, 2) NOT NULL,
    motivo VARCHAR(150) NOT NULL,
    observacion TEXT,

    CONSTRAINT fk_movimiento_producto
        FOREIGN KEY (id_producto)
        REFERENCES producto(id_producto),

    CONSTRAINT chk_movimiento_tipo
        CHECK (tipo_movimiento IN ('ENTRADA', 'SALIDA', 'AJUSTE')),

    CONSTRAINT chk_movimiento_cantidad
        CHECK (
            (tipo_movimiento IN ('ENTRADA', 'SALIDA') AND cantidad > 0)
            OR (tipo_movimiento = 'AJUSTE' AND cantidad <> 0)
        ),

    id_detalle_recepcion_compra INTEGER,
    id_detalle_mantenimiento INTEGER,
    id_movimiento_revertido INTEGER,
    CONSTRAINT fk_movimiento_recepcion
        FOREIGN KEY (id_detalle_recepcion_compra)
        REFERENCES detalle_recepcion_compra(id_detalle_recepcion_compra),
    CONSTRAINT fk_movimiento_mantenimiento
        FOREIGN KEY (id_detalle_mantenimiento)
        REFERENCES detalle_mantenimiento(id_detalle_mantenimiento),
    CONSTRAINT fk_movimiento_revertido
        FOREIGN KEY (id_movimiento_revertido)
        REFERENCES movimiento_inventario(id_movimiento),
    CONSTRAINT uq_movimiento_recepcion UNIQUE (id_detalle_recepcion_compra),
    CONSTRAINT uq_movimiento_mantenimiento UNIQUE (id_detalle_mantenimiento),
    CONSTRAINT uq_movimiento_revertido UNIQUE (id_movimiento_revertido),
    CONSTRAINT chk_movimiento_un_origen
        CHECK (num_nonnulls(id_detalle_recepcion_compra, id_detalle_mantenimiento, id_movimiento_revertido) <= 1),
    CONSTRAINT chk_movimiento_origen_tipo
        CHECK (
            (id_detalle_recepcion_compra IS NULL OR tipo_movimiento = 'ENTRADA')
            AND (id_detalle_mantenimiento IS NULL OR tipo_movimiento = 'SALIDA')
        ),
    CONSTRAINT chk_movimiento_no_autorreversion
        CHECK (id_movimiento_revertido IS NULL OR id_movimiento_revertido <> id_movimiento)
);

CREATE INDEX idx_recepcion_factura ON recepcion_compra(id_factura_proveedor);
CREATE INDEX idx_detalle_recepcion_factura ON detalle_recepcion_compra(id_detalle_factura_proveedor);

-- FUNCIONES Y TRIGGERS DE PROTECCIÓN DEL HISTORIAL

CREATE FUNCTION proteger_historial_tarifa() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM detalle_viaje WHERE id_tarifa = OLD.id_tarifa) THEN
        IF NEW.id_gasolinera IS DISTINCT FROM OLD.id_gasolinera
            OR NEW.id_terminal IS DISTINCT FROM OLD.id_terminal
            OR NEW.valor_por_galon IS DISTINCT FROM OLD.valor_por_galon
            OR EXISTS (
                SELECT 1 FROM detalle_viaje d JOIN viaje v USING (id_viaje)
                WHERE d.id_tarifa = OLD.id_tarifa
                AND (v.fecha_inicio::date < NEW.fecha_inicio OR v.fecha_inicio::date > NEW.fecha_fin)
            ) THEN
            RAISE EXCEPTION 'La modificación altera el historial de viajes'
                USING ERRCODE = '23514', CONSTRAINT = 'tarifa_historial';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER tarifa_proteger_historial BEFORE UPDATE ON tarifa
    FOR EACH ROW EXECUTE FUNCTION proteger_historial_tarifa();

-- Serializa entregas con cambios de fecha del viaje y cambios de tarifas.
CREATE FUNCTION validar_vigencia_tarifa_viaje() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE vigente tarifa%ROWTYPE;
        fecha_viaje DATE;
BEGIN
    SELECT fecha_inicio::date INTO fecha_viaje FROM viaje WHERE id_viaje=NEW.id_viaje FOR UPDATE;
    SELECT * INTO vigente FROM tarifa WHERE id_tarifa = NEW.id_tarifa FOR UPDATE;
    IF FOUND AND (fecha_viaje::date < vigente.fecha_inicio OR fecha_viaje::date > vigente.fecha_fin) THEN
        RAISE EXCEPTION 'La tarifa no cubre la fecha del viaje'
            USING ERRCODE = '23514', CONSTRAINT = 'viaje_tarifa_vigente';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER detalle_viaje_validar_tarifa BEFORE INSERT OR UPDATE OF id_tarifa, id_viaje ON detalle_viaje
    FOR EACH ROW EXECUTE FUNCTION validar_vigencia_tarifa_viaje();

CREATE FUNCTION validar_fecha_viaje() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE vigente tarifa%ROWTYPE;
BEGIN
    FOR vigente IN SELECT t.* FROM tarifa t
        WHERE t.id_tarifa IN (SELECT d.id_tarifa FROM detalle_viaje d WHERE d.id_viaje=NEW.id_viaje)
        ORDER BY t.id_tarifa FOR UPDATE
    LOOP
        IF NEW.fecha_inicio::date < vigente.fecha_inicio OR NEW.fecha_inicio::date > vigente.fecha_fin THEN
            RAISE EXCEPTION 'La tarifa no cubre la fecha del viaje'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_tarifa_vigente';
        END IF;
    END LOOP;
    RETURN NEW;
END;
$$;

CREATE TRIGGER viaje_validar_fecha BEFORE UPDATE OF fecha_inicio ON viaje
    FOR EACH ROW EXECUTE FUNCTION validar_fecha_viaje();

CREATE INDEX idx_detalle_viaje_tarifa ON detalle_viaje(id_tarifa);
CREATE INDEX idx_detalle_viaje_viaje ON detalle_viaje(id_viaje);



CREATE FUNCTION validar_reglas_producto() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE categoria_estado BOOLEAN;
BEGIN
    IF TG_OP = 'INSERT' OR NEW.id_categoria IS DISTINCT FROM OLD.id_categoria THEN
        SELECT estado INTO categoria_estado FROM categoria_producto
            WHERE id_categoria = NEW.id_categoria FOR SHARE;
        IF FOUND AND categoria_estado IS NOT TRUE THEN
            RAISE EXCEPTION 'La categoría seleccionada debe estar activa'
                USING ERRCODE = '23514', CONSTRAINT = 'producto_categoria_activa';
        END IF;
    END IF;

    IF TG_OP = 'UPDATE' AND NEW.unidad_medida IS DISTINCT FROM OLD.unidad_medida THEN
        IF EXISTS (SELECT 1 FROM detalle_factura_proveedor WHERE id_producto = OLD.id_producto)
            OR EXISTS (SELECT 1 FROM movimiento_inventario WHERE id_producto = OLD.id_producto)
            OR EXISTS (SELECT 1 FROM detalle_mantenimiento WHERE id_producto = OLD.id_producto) THEN
            RAISE EXCEPTION 'No se puede cambiar la unidad de un producto con historial'
                USING ERRCODE = '23514', CONSTRAINT = 'producto_unidad_historial';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER producto_validar_reglas BEFORE INSERT OR UPDATE ON producto
    FOR EACH ROW EXECUTE FUNCTION validar_reglas_producto();

-- Serializa la primera operación histórica con cambios de unidad del producto.
-- Las FK existentes bloquean su eliminación si hay historial.
CREATE FUNCTION bloquear_producto_historial() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM 1 FROM producto WHERE id_producto = NEW.id_producto FOR UPDATE;
    RETURN NEW;
END;
$$;

CREATE TRIGGER compra_bloquear_producto BEFORE INSERT OR UPDATE OF id_producto ON detalle_factura_proveedor
    FOR EACH ROW EXECUTE FUNCTION bloquear_producto_historial();
CREATE TRIGGER movimiento_bloquear_producto BEFORE INSERT OR UPDATE OF id_producto ON movimiento_inventario
    FOR EACH ROW EXECUTE FUNCTION bloquear_producto_historial();
CREATE TRIGGER mantenimiento_bloquear_producto BEFORE INSERT OR UPDATE OF id_producto ON detalle_mantenimiento
    FOR EACH ROW EXECUTE FUNCTION bloquear_producto_historial();

-- Reglas diferidas: permiten guardar cabecera, entregas y tramos en una transacción.
CREATE FUNCTION bloquear_recorrido_viaje() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP <> 'INSERT' THEN
        PERFORM 1 FROM viaje WHERE id_viaje = OLD.id_viaje FOR UPDATE;
    END IF;
    IF TG_OP <> 'DELETE' THEN
        PERFORM 1 FROM viaje WHERE id_viaje = NEW.id_viaje FOR UPDATE;
        RETURN NEW;
    END IF;
    RETURN OLD;
END;
$$;
CREATE TRIGGER tramo_bloquear_viaje BEFORE INSERT OR UPDATE OR DELETE ON tramo_viaje
    FOR EACH ROW EXECUTE FUNCTION bloquear_recorrido_viaje();

CREATE FUNCTION validar_recorrido_viaje() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ids INTEGER[]; viaje_id INTEGER; total INTEGER; ultimo INTEGER;
BEGIN
    IF TG_OP = 'INSERT' THEN ids := ARRAY[NEW.id_viaje];
    ELSIF TG_OP = 'DELETE' THEN ids := ARRAY[OLD.id_viaje];
    ELSE ids := ARRAY[OLD.id_viaje, NEW.id_viaje]; END IF;
    FOREACH viaje_id IN ARRAY ids LOOP
        IF NOT EXISTS (SELECT 1 FROM viaje WHERE id_viaje = viaje_id) THEN CONTINUE; END IF;
        SELECT count(*), max(orden) INTO total, ultimo FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) recorrido WHERE id_viaje = viaje_id;
        IF total = 0 OR total <> ultimo OR NOT EXISTS (
            SELECT 1 FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) recorrido WHERE id_viaje = viaje_id AND orden = 1
        ) THEN
            RAISE EXCEPTION 'El recorrido debe contener tramos consecutivos desde 1'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_recorrido';
        END IF;
        IF EXISTS (
            SELECT 1 FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) a JOIN (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) b
                ON b.id_viaje = a.id_viaje AND b.orden = a.orden + 1
            WHERE a.id_viaje = viaje_id AND (
                a.id_terminal_destino IS DISTINCT FROM b.id_terminal_origen
                OR a.id_gasolinera_destino IS DISTINCT FROM b.id_gasolinera_origen)
        ) THEN
            RAISE EXCEPTION 'Los tramos del viaje no son continuos'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_recorrido';
        END IF;
        IF EXISTS (
            SELECT 1 FROM detalle_viaje d JOIN tarifa t USING(id_tarifa)
            WHERE d.id_viaje = viaje_id AND NOT EXISTS (
                SELECT 1 FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) carga JOIN (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) entrega
                    ON entrega.id_viaje = carga.id_viaje
                WHERE carga.id_viaje = viaje_id AND (
                    (carga.id_terminal_origen = t.id_terminal AND carga.orden <= entrega.orden)
                    OR (carga.id_terminal_destino = t.id_terminal AND carga.orden < entrega.orden))
                    AND entrega.id_gasolinera_destino = t.id_gasolinera
            )
        ) THEN
            RAISE EXCEPTION 'El recorrido debe visitar el terminal antes de la gasolinera de cada entrega'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_recorrido_entregas';
        END IF;
    END LOOP;
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER viaje_validar_recorrido AFTER INSERT OR UPDATE ON viaje
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validar_recorrido_viaje();
CREATE CONSTRAINT TRIGGER tramo_validar_recorrido AFTER INSERT OR UPDATE OR DELETE ON tramo_viaje
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validar_recorrido_viaje();
CREATE CONSTRAINT TRIGGER entrega_validar_recorrido AFTER INSERT OR UPDATE OR DELETE ON detalle_viaje
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validar_recorrido_viaje();

CREATE FUNCTION validar_condicion_llanta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE requiere BOOLEAN;
BEGIN
    SELECT es_llanta INTO requiere FROM categoria_producto WHERE id_categoria = NEW.id_categoria FOR SHARE;
    IF (requiere AND NEW.condicion_llanta IS NULL)
        OR (NOT requiere AND NEW.condicion_llanta IS NOT NULL) THEN
        RAISE EXCEPTION 'La condición NUEVA o REENCAUCHADA corresponde únicamente a productos de categoría llanta'
            USING ERRCODE = '23514', CONSTRAINT = 'producto_condicion_categoria';
    END IF;
    IF TG_OP = 'UPDATE' AND (NEW.condicion_llanta IS DISTINCT FROM OLD.condicion_llanta
        OR NEW.medida IS DISTINCT FROM OLD.medida) AND (
        EXISTS (SELECT 1 FROM movimiento_inventario WHERE id_producto = OLD.id_producto)
        OR EXISTS (SELECT 1 FROM detalle_factura_proveedor WHERE id_producto = OLD.id_producto)
        OR EXISTS (SELECT 1 FROM detalle_mantenimiento WHERE id_producto = OLD.id_producto)
    ) THEN
        RAISE EXCEPTION 'No se puede cambiar medida o condición de un producto con historial'
            USING ERRCODE = '23514', CONSTRAINT = 'producto_presentacion_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER producto_validar_condicion BEFORE INSERT OR UPDATE ON producto
    FOR EACH ROW EXECUTE FUNCTION validar_condicion_llanta();

CREATE FUNCTION proteger_tipo_categoria() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.es_llanta IS DISTINCT FROM OLD.es_llanta
        AND EXISTS (SELECT 1 FROM producto WHERE id_categoria = OLD.id_categoria) THEN
        RAISE EXCEPTION 'No se puede cambiar es_llanta en una categoría con productos'
            USING ERRCODE = '23514', CONSTRAINT = 'categoria_tipo_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER categoria_proteger_tipo BEFORE UPDATE ON categoria_producto
    FOR EACH ROW EXECUTE FUNCTION proteger_tipo_categoria();

CREATE FUNCTION validar_movimiento_material() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE material detalle_mantenimiento%ROWTYPE;
BEGIN
    IF NEW.id_detalle_mantenimiento IS NOT NULL THEN
        SELECT * INTO material FROM detalle_mantenimiento
            WHERE id_detalle_mantenimiento = NEW.id_detalle_mantenimiento FOR UPDATE;
        IF FOUND AND (material.origen_producto <> 'INVENTARIO'
            OR material.id_producto IS DISTINCT FROM NEW.id_producto OR material.cantidad <> NEW.cantidad) THEN
            RAISE EXCEPTION 'La salida debe corresponder al producto y cantidad del material de inventario'
                USING ERRCODE = '23514', CONSTRAINT = 'movimiento_material';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER movimiento_validar_material BEFORE INSERT OR UPDATE ON movimiento_inventario
    FOR EACH ROW EXECUTE FUNCTION validar_movimiento_material();

CREATE FUNCTION proteger_material_consumido() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.origen_producto IS DISTINCT FROM OLD.origen_producto
        OR NEW.id_producto IS DISTINCT FROM OLD.id_producto OR NEW.cantidad IS DISTINCT FROM OLD.cantidad)
        AND EXISTS (SELECT 1 FROM movimiento_inventario WHERE id_detalle_mantenimiento = OLD.id_detalle_mantenimiento) THEN
        RAISE EXCEPTION 'No se puede modificar un material que ya generó movimientos'
            USING ERRCODE = '23514', CONSTRAINT = 'material_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER mantenimiento_proteger_material BEFORE UPDATE ON detalle_mantenimiento
    FOR EACH ROW EXECUTE FUNCTION proteger_material_consumido();

-- El catálogo puede cambiar sus kilómetros para nuevos viajes, nunca los extremos usados.
CREATE FUNCTION proteger_historial_trayecto() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (NEW.id_terminal_origen IS DISTINCT FROM OLD.id_terminal_origen
        OR NEW.id_gasolinera_origen IS DISTINCT FROM OLD.id_gasolinera_origen
        OR NEW.id_terminal_destino IS DISTINCT FROM OLD.id_terminal_destino
        OR NEW.id_gasolinera_destino IS DISTINCT FROM OLD.id_gasolinera_destino)
        AND EXISTS (SELECT 1 FROM tramo_viaje WHERE id_trayecto=OLD.id_trayecto) THEN
        RAISE EXCEPTION 'No se pueden cambiar las ubicaciones de un trayecto utilizado'
            USING ERRCODE='23514', CONSTRAINT='trayecto_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trayecto_proteger_historial BEFORE UPDATE ON trayecto
    FOR EACH ROW EXECUTE FUNCTION proteger_historial_trayecto();

CREATE FUNCTION copiar_trayecto_viaje() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE seleccionado trayecto%ROWTYPE;
BEGIN
    IF TG_OP = 'INSERT' OR NEW.id_trayecto IS DISTINCT FROM OLD.id_trayecto THEN
        SELECT * INTO seleccionado FROM trayecto WHERE id_trayecto=NEW.id_trayecto FOR SHARE;
        IF FOUND THEN
            IF NOT seleccionado.estado THEN
                RAISE EXCEPTION 'El trayecto está inactivo'
                    USING ERRCODE='23514', CONSTRAINT='trayecto_activo';
            END IF;
            NEW.kilometros := seleccionado.kilometros;
        END IF;
    ELSIF NEW.kilometros IS DISTINCT FROM OLD.kilometros THEN
        RAISE EXCEPTION 'Los kilómetros históricos no se modifican manualmente'
            USING ERRCODE='23514', CONSTRAINT='tramo_kilometros_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER tramo_copiar_trayecto BEFORE INSERT OR UPDATE ON tramo_viaje
    FOR EACH ROW EXECUTE FUNCTION copiar_trayecto_viaje();

-- Candado transaccional común al registro/anulación de viajes y cambios de calendario.
-- El servicio lo obtiene antes de bloquear cualquier fila de viaje o chofer.
CREATE FUNCTION proteger_configuracion_remuneracion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF EXISTS (SELECT 1 FROM remuneracion_chofer WHERE id_configuracion_remuneracion=OLD.id_configuracion_remuneracion
        AND (NEW.importe_diario<>OLD.importe_diario OR NEW.adicional_dia_especial<>OLD.adicional_dia_especial
            OR fecha<NEW.fecha_inicio OR fecha>NEW.fecha_fin)) THEN
        RAISE EXCEPTION 'La configuración ya se utilizó: cree una nueva vigencia para cambiar los importes'
            USING ERRCODE='23514', CONSTRAINT='remuneracion_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER configuracion_remuneracion_historial BEFORE UPDATE OR DELETE ON configuracion_remuneracion
    FOR EACH ROW EXECUTE FUNCTION proteger_configuracion_remuneracion();

-- El mismo bloqueo que usa la API coordina horarios, configuraciones y costos.
CREATE FUNCTION validar_disponibilidad_vehiculo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF NEW.estado='ANULADO' THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME='viaje' THEN
        IF EXISTS (SELECT 1 FROM mantenimiento m WHERE m.id_vehiculo=NEW.id_vehiculo
            AND m.estado='REGISTRADO'
            AND tsrange(m.fecha_inicio,m.fecha_fin,'[)') && tsrange(NEW.fecha_inicio,NEW.fecha_fin,'[)')) THEN
            RAISE EXCEPTION 'El vehículo está en mantenimiento durante ese horario'
                USING ERRCODE='23514', CONSTRAINT='horario_cruce_mantenimiento';
        END IF;
    ELSE
        IF EXISTS (SELECT 1 FROM viaje v WHERE v.id_vehiculo=NEW.id_vehiculo AND v.estado='REGISTRADO'
            AND tsrange(v.fecha_inicio,v.fecha_fin,'[)') && tsrange(NEW.fecha_inicio,NEW.fecha_fin,'[)')) THEN
            RAISE EXCEPTION 'El mantenimiento coincide con un viaje del vehículo'
                USING ERRCODE='23514', CONSTRAINT='horario_cruce_viaje';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER viaje_disponibilidad BEFORE INSERT OR UPDATE ON viaje
    FOR EACH ROW EXECUTE FUNCTION validar_disponibilidad_vehiculo();
CREATE TRIGGER mantenimiento_disponibilidad BEFORE INSERT OR UPDATE ON mantenimiento
    FOR EACH ROW EXECUTE FUNCTION validar_disponibilidad_vehiculo();

CREATE FUNCTION proteger_configuracion_costos() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE usada BOOLEAN; fuera BOOLEAN; cambio BOOLEAN;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME='configuracion_combustible' THEN
        SELECT EXISTS(SELECT 1 FROM costo_viaje WHERE id_configuracion_combustible=OLD.id_configuracion_combustible) INTO usada;
        IF TG_OP='UPDATE' THEN
            cambio := NEW.consumo_galones_km<>OLD.consumo_galones_km OR NEW.precio_por_galon<>OLD.precio_por_galon;
            SELECT EXISTS(SELECT 1 FROM costo_viaje c JOIN viaje v USING(id_viaje)
                WHERE c.id_configuracion_combustible=OLD.id_configuracion_combustible
                AND (v.fecha_inicio::date<NEW.fecha_inicio OR v.fecha_inicio::date>NEW.fecha_fin)) INTO fuera;
        END IF;
    ELSIF TG_TABLE_NAME='configuracion_viatico' THEN
        SELECT EXISTS(SELECT 1 FROM viatico_chofer WHERE id_configuracion_viatico=OLD.id_configuracion_viatico) INTO usada;
        IF TG_OP='UPDATE' THEN
            cambio := NEW.importe_diario<>OLD.importe_diario;
            SELECT EXISTS(SELECT 1 FROM viatico_chofer WHERE id_configuracion_viatico=OLD.id_configuracion_viatico
                AND (fecha<NEW.fecha_inicio OR fecha>NEW.fecha_fin)) INTO fuera;
        END IF;
    ELSE
        SELECT EXISTS(SELECT 1 FROM tramo_viaje WHERE id_configuracion_peaje_trayecto=OLD.id_configuracion_peaje_trayecto) INTO usada;
        IF TG_OP='UPDATE' THEN
            cambio := NEW.importe<>OLD.importe OR NEW.id_trayecto<>OLD.id_trayecto;
            SELECT EXISTS(SELECT 1 FROM tramo_viaje t JOIN viaje v USING(id_viaje)
                WHERE t.id_configuracion_peaje_trayecto=OLD.id_configuracion_peaje_trayecto
                AND (v.fecha_inicio::date<NEW.fecha_inicio OR v.fecha_inicio::date>NEW.fecha_fin)) INTO fuera;
        END IF;
    END IF;
    IF usada AND (TG_OP='DELETE' OR cambio OR fuera) THEN
        RAISE EXCEPTION 'La configuración ya fue utilizada; conserve sus importes y las fechas históricas'
            USING ERRCODE='23514', CONSTRAINT='costos_configuracion_historial';
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER combustible_historial BEFORE INSERT OR UPDATE OR DELETE ON configuracion_combustible
    FOR EACH ROW EXECUTE FUNCTION proteger_configuracion_costos();
CREATE TRIGGER viatico_historial BEFORE INSERT OR UPDATE OR DELETE ON configuracion_viatico
    FOR EACH ROW EXECUTE FUNCTION proteger_configuracion_costos();
CREATE TRIGGER peaje_historial BEFORE INSERT OR UPDATE OR DELETE ON configuracion_peaje_trayecto
    FOR EACH ROW EXECUTE FUNCTION proteger_configuracion_costos();

-- Kilometraje derivado: no incluye viajes anulados, anteriores al control ni
-- viajes que todavía no hayan terminado a la fecha de corte.
CREATE FUNCTION kilometraje_vehiculo(p_vehiculo INTEGER, p_hasta TIMESTAMP)
RETURNS NUMERIC LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN v.fecha_inicio_control_km IS NULL OR p_hasta<v.fecha_inicio_control_km THEN NULL
        ELSE v.kilometraje_base + COALESCE((SELECT SUM(t.kilometros)
            FROM viaje j JOIN tramo_viaje t USING(id_viaje)
            WHERE j.id_vehiculo=v.id_vehiculo AND j.estado='REGISTRADO'
                AND j.fecha_inicio>=v.fecha_inicio_control_km AND j.fecha_fin<=p_hasta),0) END
    FROM vehiculo v WHERE v.id_vehiculo=p_vehiculo;
$$;

CREATE FUNCTION validar_plan_mantenimiento() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE base NUMERIC;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT kilometraje_base INTO base FROM vehiculo WHERE id_vehiculo=NEW.id_vehiculo FOR SHARE;
    IF base IS NOT NULL AND NEW.kilometraje_referencia_inicial>base THEN
        RAISE EXCEPTION 'La referencia del último servicio no puede superar el kilometraje base del vehículo'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_referencia_inicial';
    END IF;
    IF TG_OP='UPDATE' AND (NEW.id_vehiculo<>OLD.id_vehiculo
        OR NEW.kilometraje_referencia_inicial<>OLD.kilometraje_referencia_inicial)
        AND EXISTS(SELECT 1 FROM cumplimiento_plan_mantenimiento
            WHERE id_plan_mantenimiento_vehiculo=OLD.id_plan_mantenimiento_vehiculo) THEN
        RAISE EXCEPTION 'El plan tiene cumplimientos: no se puede cambiar su vehículo ni su referencia inicial'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_plan_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER plan_mantenimiento_validar BEFORE INSERT OR UPDATE ON plan_mantenimiento_vehiculo
    FOR EACH ROW EXECUTE FUNCTION validar_plan_mantenimiento();

CREATE FUNCTION validar_referencia_kilometraje() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='UPDATE' AND (NEW.kilometraje_base IS DISTINCT FROM OLD.kilometraje_base
        OR NEW.fecha_inicio_control_km IS DISTINCT FROM OLD.fecha_inicio_control_km) THEN
        IF EXISTS(SELECT 1 FROM mantenimiento m JOIN cumplimiento_plan_mantenimiento c USING(id_mantenimiento)
            WHERE m.id_vehiculo=OLD.id_vehiculo) THEN
            RAISE EXCEPTION 'El vehículo tiene cumplimientos: no se puede cambiar el origen de su kilometraje'
                USING ERRCODE='23514', CONSTRAINT='seguimiento_base_historial';
        END IF;
        IF EXISTS(SELECT 1 FROM plan_mantenimiento_vehiculo WHERE id_vehiculo=OLD.id_vehiculo
            AND kilometraje_referencia_inicial>NEW.kilometraje_base) THEN
            RAISE EXCEPTION 'El kilometraje base dejaría referencias de planes fuera de su escala'
                USING ERRCODE='23514', CONSTRAINT='seguimiento_referencia_inicial';
        END IF;
    END IF;
    IF EXISTS(SELECT 1 FROM viaje WHERE id_vehiculo=NEW.id_vehiculo AND estado='REGISTRADO'
        AND fecha_inicio<NEW.fecha_inicio_control_km AND fecha_fin>NEW.fecha_inicio_control_km) THEN
        RAISE EXCEPTION 'El inicio del control de kilómetros no puede estar dentro de un viaje'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_corte_viaje';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER vehiculo_referencia_km BEFORE INSERT OR UPDATE ON vehiculo
    FOR EACH ROW EXECUTE FUNCTION validar_referencia_kilometraje();

CREATE FUNCTION validar_cumplimiento_mantenimiento() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m mantenimiento%ROWTYPE; p plan_mantenimiento_vehiculo%ROWTYPE; km NUMERIC;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT * INTO m FROM mantenimiento WHERE id_mantenimiento=NEW.id_mantenimiento FOR SHARE;
    SELECT * INTO p FROM plan_mantenimiento_vehiculo
        WHERE id_plan_mantenimiento_vehiculo=NEW.id_plan_mantenimiento_vehiculo FOR SHARE;
    IF m.id_mantenimiento IS NULL OR p.id_plan_mantenimiento_vehiculo IS NULL THEN
        RAISE EXCEPTION 'Mantenimiento o plan inexistente'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_referencia_invalida';
    END IF;
    IF TG_OP='INSERT' OR NEW.id_mantenimiento<>OLD.id_mantenimiento
        OR NEW.id_plan_mantenimiento_vehiculo<>OLD.id_plan_mantenimiento_vehiculo THEN
        IF m.estado<>'REGISTRADO' OR m.fecha_fin IS NULL OR NOT p.estado OR m.id_vehiculo<>p.id_vehiculo THEN
            RAISE EXCEPTION 'El cumplimiento requiere un mantenimiento finalizado y un plan activo del mismo vehículo'
                USING ERRCODE='23514', CONSTRAINT='seguimiento_cumplimiento_invalido';
        END IF;
    END IF;
    km := kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio);
    IF km IS NULL THEN
        RAISE EXCEPTION 'Configure el kilometraje base y un inicio de control anterior al mantenimiento'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_sin_control';
    END IF;
    NEW.kilometraje_aplicado := km;
    RETURN NEW;
END;
$$;
CREATE TRIGGER cumplimiento_calcular BEFORE INSERT OR UPDATE ON cumplimiento_plan_mantenimiento
    FOR EACH ROW EXECUTE FUNCTION validar_cumplimiento_mantenimiento();

-- Se ejecuta al final de la transacción para ver todos los tramos del viaje.
CREATE FUNCTION reconciliar_cumplimientos_viaje() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE vehiculos INTEGER[]; control TIMESTAMP;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_TABLE_NAME='viaje' THEN
        IF TG_OP='DELETE' THEN vehiculos := ARRAY[OLD.id_vehiculo];
        ELSIF TG_OP='INSERT' THEN vehiculos := ARRAY[NEW.id_vehiculo];
        ELSE vehiculos := ARRAY[OLD.id_vehiculo,NEW.id_vehiculo]; END IF;
        IF TG_OP<>'DELETE' AND NEW.estado='REGISTRADO' THEN
            SELECT fecha_inicio_control_km INTO control FROM vehiculo WHERE id_vehiculo=NEW.id_vehiculo;
            IF NEW.fecha_inicio<control AND NEW.fecha_fin>control THEN
                RAISE EXCEPTION 'El viaje atraviesa el inicio del control de kilómetros'
                    USING ERRCODE='23514', CONSTRAINT='seguimiento_corte_viaje';
            END IF;
        END IF;
    ELSE
        IF TG_OP='INSERT' THEN
            SELECT ARRAY[id_vehiculo] INTO vehiculos FROM viaje WHERE id_viaje=NEW.id_viaje;
        ELSIF TG_OP='DELETE' THEN
            SELECT ARRAY[id_vehiculo] INTO vehiculos FROM viaje WHERE id_viaje=OLD.id_viaje;
        ELSE
            SELECT array_agg(DISTINCT id_vehiculo) INTO vehiculos FROM viaje WHERE id_viaje IN (OLD.id_viaje,NEW.id_viaje);
        END IF;
    END IF;
    UPDATE cumplimiento_plan_mantenimiento c SET kilometraje_aplicado=kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio)
    FROM mantenimiento m WHERE c.id_mantenimiento=m.id_mantenimiento AND m.id_vehiculo=ANY(vehiculos)
        AND m.estado='REGISTRADO' AND m.fecha_fin IS NOT NULL
        AND c.kilometraje_aplicado IS DISTINCT FROM kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio);
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER viaje_reconciliar_km AFTER INSERT OR UPDATE OR DELETE ON viaje
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reconciliar_cumplimientos_viaje();
CREATE CONSTRAINT TRIGGER tramo_reconciliar_km AFTER INSERT OR UPDATE OR DELETE ON tramo_viaje
    DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION reconciliar_cumplimientos_viaje();

-- Protege las copias históricas y reserva cada entrega en una sola liquidación vigente.
CREATE FUNCTION validar_detalle_liquidacion() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cab liquidacion%ROWTYPE; entrega RECORD;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP<>'INSERT' THEN
        SELECT * INTO cab FROM liquidacion WHERE id_liquidacion=OLD.id_liquidacion FOR UPDATE;
        IF cab.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Los detalles de una liquidación preparada o anulada conservan su historial'
                USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    SELECT * INTO cab FROM liquidacion WHERE id_liquidacion=NEW.id_liquidacion FOR UPDATE;
    IF NOT FOUND OR cab.estado<>'BORRADOR' THEN
        RAISE EXCEPTION 'Solo se agregan o modifican detalles de liquidaciones en borrador'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_borrador';
    END IF;
    SELECT d.*,v.estado estado_viaje,v.fecha_inicio::date fecha,t.id_gasolinera
        INTO entrega FROM detalle_viaje d JOIN viaje v USING(id_viaje) JOIN tarifa t USING(id_tarifa)
        WHERE d.id_detalle_viaje=NEW.id_detalle_viaje FOR UPDATE OF d;
    IF NOT FOUND OR entrega.estado_viaje<>'REGISTRADO' OR entrega.id_gasolinera<>cab.id_gasolinera
        OR entrega.fecha NOT BETWEEN cab.periodo_inicio AND cab.periodo_fin THEN
        RAISE EXCEPTION 'La entrega debe pertenecer a un viaje válido, a la gasolinera y al período de la liquidación'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega';
    END IF;
    IF EXISTS (SELECT 1 FROM detalle_liquidacion d JOIN liquidacion l USING(id_liquidacion)
        WHERE d.id_detalle_viaje=NEW.id_detalle_viaje AND l.estado<>'ANULADA'
        AND d.id_detalle_liquidacion IS DISTINCT FROM NEW.id_detalle_liquidacion) THEN
        RAISE EXCEPTION 'La entrega ya pertenece a una liquidación no anulada'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega_ocupada';
    END IF;
    NEW.galones:=entrega.galones;
    NEW.tarifa_aplicada:=entrega.tarifa_aplicada;
    NEW.valor_transporte:=entrega.valor_transporte;
    RETURN NEW;
END;
$$;
CREATE TRIGGER detalle_liquidacion_validar BEFORE INSERT OR UPDATE OR DELETE ON detalle_liquidacion
    FOR EACH ROW EXECUTE FUNCTION validar_detalle_liquidacion();

CREATE FUNCTION proteger_liquidacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN
        IF NEW.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Una liquidación debe crearse en borrador' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Conserve la liquidación y use su anulación' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
    END IF;
    IF OLD.estado='ANULADA' OR
        (NEW.estado<>OLD.estado AND NOT (
            (OLD.estado='BORRADOR' AND NEW.estado='PREPARADA') OR
            (OLD.estado='PREPARADA' AND NEW.estado IN ('CONFIRMADA','ANULADA')) OR
            (OLD.estado='CONFIRMADA' AND NEW.estado='ANULADA'))) THEN
        RAISE EXCEPTION 'Transición de liquidación no permitida' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
    END IF;
    IF OLD.estado<>'BORRADOR' AND
        ((to_jsonb(NEW)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion'])
        IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion'])
        OR (OLD.fecha_confirmacion IS NOT NULL AND NEW.fecha_confirmacion IS DISTINCT FROM OLD.fecha_confirmacion)) THEN
        RAISE EXCEPTION 'Una liquidación preparada conserva sus datos e importes' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
    END IF;
    IF NEW.estado='ANULADA' AND EXISTS(SELECT 1 FROM factura WHERE id_liquidacion=OLD.id_liquidacion) THEN
        RAISE EXCEPTION 'No se puede anular una liquidación con factura asociada' USING ERRCODE='23514',CONSTRAINT='liquidacion_facturada';
    END IF;
    IF NEW.estado<>'ANULADA' AND EXISTS (
        SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
        JOIN viaje v USING(id_viaje) JOIN tarifa t USING(id_tarifa)
        WHERE dl.id_liquidacion=NEW.id_liquidacion AND (v.estado<>'REGISTRADO'
            OR t.id_gasolinera<>NEW.id_gasolinera OR v.fecha_inicio::date NOT BETWEEN NEW.periodo_inicio AND NEW.periodo_fin)
    ) THEN
        RAISE EXCEPTION 'Las entregas no corresponden a la gasolinera o período de la liquidación'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega';
    END IF;
    IF NEW.estado='PREPARADA' AND OLD.estado='BORRADOR' THEN
        IF NOT EXISTS (SELECT 1 FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR EXISTS (SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
                WHERE dl.id_liquidacion=NEW.id_liquidacion AND
                (dl.galones,dl.tarifa_aplicada,dl.valor_transporte) IS DISTINCT FROM (d.galones,d.tarifa_aplicada,d.valor_transporte))
            OR NEW.total_galones<>(SELECT sum(galones) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.valor_transporte<>(SELECT sum(valor_transporte) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.total_liquidacion<>NEW.valor_transporte-NEW.retencion+NEW.recargo THEN
            RAISE EXCEPTION 'Revise las entregas y los totales antes de preparar la liquidación'
                USING ERRCODE='23514',CONSTRAINT='liquidacion_totales';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER liquidacion_proteger BEFORE INSERT OR UPDATE OR DELETE ON liquidacion
    FOR EACH ROW EXECUTE FUNCTION proteger_liquidacion();

CREATE FUNCTION proteger_feriado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF (TG_OP <> 'INSERT' AND EXISTS (SELECT 1 FROM remuneracion_chofer WHERE fecha=OLD.fecha))
        OR (TG_OP <> 'DELETE' AND EXISTS (SELECT 1 FROM remuneracion_chofer WHERE fecha=NEW.fecha)) THEN
        RAISE EXCEPTION 'No se puede cambiar un feriado después de generar remuneraciones para esa fecha'
            USING ERRCODE='23514', CONSTRAINT='remuneracion_historial';
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER feriado_historial BEFORE INSERT OR UPDATE OR DELETE ON feriado
    FOR EACH ROW EXECUTE FUNCTION proteger_feriado();

CREATE FUNCTION recalcular_remuneracion(p_chofer INTEGER, p_fecha DATE) RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE r remuneracion_chofer%ROWTYPE;
        c configuracion_remuneracion%ROWTYPE;
        modalidad TEXT;
        feriado_id INTEGER;
        trabajado BOOLEAN;
        domingo BOOLEAN;
        base NUMERIC(12,2);
        adicional NUMERIC(12,2);
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT tipo_remuneracion INTO modalidad FROM chofer WHERE id_chofer=p_chofer FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El chofer no existe' USING ERRCODE='23514', CONSTRAINT='remuneracion_chofer_invalido';
    END IF;
    SELECT * INTO r FROM remuneracion_chofer WHERE id_chofer=p_chofer AND fecha=p_fecha FOR UPDATE;
    IF FOUND THEN
        SELECT * INTO c FROM configuracion_remuneracion WHERE id_configuracion_remuneracion=r.id_configuracion_remuneracion FOR SHARE;
        modalidad := r.tipo_remuneracion_aplicado;
        feriado_id := r.id_feriado;
    ELSE
        SELECT * INTO c FROM configuracion_remuneracion
            WHERE fecha_inicio<=p_fecha AND (fecha_fin IS NULL OR fecha_fin>=p_fecha) FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'No existe configuración de remuneración vigente para %',p_fecha
                USING ERRCODE='23514', CONSTRAINT='remuneracion_sin_configuracion';
        END IF;
        SELECT id_feriado INTO feriado_id FROM feriado WHERE fecha=p_fecha;
    END IF;
    domingo := EXTRACT(DOW FROM p_fecha)=0;
    trabajado := EXISTS (SELECT 1 FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND estado='REGISTRADO');
    base := CASE WHEN trabajado OR (modalidad='DIARIO_FIJO' AND NOT domingo) THEN c.importe_diario ELSE 0 END;
    adicional := CASE WHEN trabajado AND (domingo OR feriado_id IS NOT NULL) THEN c.adicional_dia_especial ELSE 0 END;
    IF r.id_remuneracion_chofer IS NULL THEN
        INSERT INTO remuneracion_chofer(id_chofer,id_configuracion_remuneracion,id_feriado,fecha,
            tipo_remuneracion_aplicado,trabajo_realizado,es_domingo,importe_base,importe_adicional,total)
        VALUES(p_chofer,c.id_configuracion_remuneracion,feriado_id,p_fecha,modalidad,trabajado,domingo,base,adicional,base+adicional)
        RETURNING * INTO r;
    ELSE
        UPDATE remuneracion_chofer SET trabajo_realizado=trabajado,importe_base=base,importe_adicional=adicional,total=base+adicional
            WHERE id_remuneracion_chofer=r.id_remuneracion_chofer RETURNING * INTO r;
    END IF;
    -- Los costos son asignaciones del total diario, no pagos adicionales.
    DELETE FROM costo_viaje cv USING viaje v WHERE cv.id_viaje=v.id_viaje
        AND cv.id_remuneracion_chofer=r.id_remuneracion_chofer AND v.estado='ANULADO';
    INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion,id_remuneracion_chofer)
    SELECT id_viaje,'CHOFER',
        (div(r.total*100,n) + CASE WHEN posicion<=mod(r.total*100,n) THEN 1 ELSE 0 END)/100,
        'Asignación de la remuneración diaria',r.id_remuneracion_chofer
    FROM (SELECT id_viaje,COUNT(*) OVER () AS n,ROW_NUMBER() OVER (ORDER BY id_viaje) AS posicion
        FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND estado='REGISTRADO') viajes
    ON CONFLICT (id_viaje,id_remuneracion_chofer) DO UPDATE SET valor=EXCLUDED.valor;
    RETURN r.id_remuneracion_chofer;
END;
$$;


-- Usuarios y permisos: estructura inicial. No crea cuentas ni sesiones.
CREATE TABLE rol (
    id_rol INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(30) NOT NULL UNIQUE,
    nombre VARCHAR(100) NOT NULL,
    CONSTRAINT rol_codigo CHECK (codigo IN ('JEFE', 'OPERADOR')),
    CONSTRAINT rol_nombre CHECK (btrim(nombre) <> '')
);

CREATE TABLE permiso (
    id_permiso INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(100) NOT NULL UNIQUE,
    modulo VARCHAR(50) NOT NULL,
    accion VARCHAR(50) NOT NULL,
    exclusivo_jefe BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT permiso_codigo CHECK (codigo = modulo || '.' || accion),
    CONSTRAINT permiso_nombres CHECK (
        modulo ~ '^[a-z][a-z_]*$' AND accion ~ '^[a-z][a-z_]*$'
    )
);

CREATE TABLE rol_permiso (
    id_rol INTEGER NOT NULL REFERENCES rol(id_rol),
    id_permiso INTEGER NOT NULL REFERENCES permiso(id_permiso),
    PRIMARY KEY (id_rol, id_permiso)
);
CREATE INDEX idx_rol_permiso_permiso ON rol_permiso(id_permiso);

CREATE TABLE usuario (
    correo VARCHAR(254),
    imagen_url VARCHAR(2048),
    id_usuario INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre_usuario VARCHAR(50) NOT NULL UNIQUE,
    nombre VARCHAR(150) NOT NULL,
    password_hash TEXT NOT NULL,
    id_rol INTEGER NOT NULL REFERENCES rol(id_rol),
    activo BOOLEAN NOT NULL DEFAULT true,
    requiere_cambio_password BOOLEAN NOT NULL DEFAULT true,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT usuario_nombre_usuario CHECK (nombre_usuario ~ '^[a-z0-9][a-z0-9._-]{2,49}$'),
    CONSTRAINT usuario_nombre CHECK (btrim(nombre) <> ''),
    CONSTRAINT usuario_password_hash CHECK (btrim(password_hash) <> ''),
    CONSTRAINT usuario_fechas CHECK (fecha_actualizacion >= fecha_creacion)
);
CREATE INDEX idx_usuario_rol ON usuario(id_rol);
COMMENT ON COLUMN usuario.password_hash IS 'Hash scrypt con parámetros y sal; nunca contraseña en texto plano.';

CREATE TABLE sesion (
    id_sesion INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario),
    token_hash BYTEA NOT NULL UNIQUE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_expiracion TIMESTAMPTZ NOT NULL,
    fecha_revocacion TIMESTAMPTZ,
    CONSTRAINT sesion_token_hash CHECK (octet_length(token_hash) = 32),
    CONSTRAINT sesion_fechas CHECK (
        fecha_expiracion > fecha_creacion
        AND (fecha_revocacion IS NULL OR fecha_revocacion >= fecha_creacion)
    )
);
CREATE INDEX idx_sesion_usuario ON sesion(id_usuario);
CREATE INDEX idx_sesion_expiracion ON sesion(fecha_expiracion) WHERE fecha_revocacion IS NULL;
COMMENT ON COLUMN sesion.token_hash IS 'Resumen de 32 bytes del token; nunca el token de la cookie.';

INSERT INTO rol (codigo, nombre) VALUES ('JEFE', 'Jefe'), ('OPERADOR', 'Operador');
INSERT INTO permiso (codigo, modulo, accion, exclusivo_jefe) VALUES
    ('viajes.consultar', 'viajes', 'consultar', false),
    ('viajes.crear', 'viajes', 'crear', false),
    ('viajes.editar', 'viajes', 'editar', false),
    ('viajes.anular', 'viajes', 'anular', false),
    ('compras.consultar', 'compras', 'consultar', false),
    ('compras.crear', 'compras', 'crear', false),
    ('compras.anular', 'compras', 'anular', false),
    ('recepciones.consultar', 'recepciones', 'consultar', false),
    ('recepciones.crear', 'recepciones', 'crear', false),
    ('recepciones.anular', 'recepciones', 'anular', false),
    ('inventario.consultar', 'inventario', 'consultar', false),
    ('inventario.ajustar', 'inventario', 'ajustar', false),
    ('inventario.revertir', 'inventario', 'revertir', false),
    ('mantenimientos.consultar', 'mantenimientos', 'consultar', false),
    ('mantenimientos.crear', 'mantenimientos', 'crear', false),
    ('mantenimientos.finalizar', 'mantenimientos', 'finalizar', false),
    ('mantenimientos.anular', 'mantenimientos', 'anular', false),
    ('mantenimientos.registrar_cumplimientos', 'mantenimientos', 'registrar_cumplimientos', false),
    ('planes_mantenimiento.consultar', 'planes_mantenimiento', 'consultar', false),
    ('planes_mantenimiento.crear', 'planes_mantenimiento', 'crear', false),
    ('planes_mantenimiento.editar', 'planes_mantenimiento', 'editar', false),
    ('planes_mantenimiento.eliminar', 'planes_mantenimiento', 'eliminar', false),
    ('gastos.consultar', 'gastos', 'consultar', false),
    ('gastos.crear', 'gastos', 'crear', false),
    ('gastos.anular', 'gastos', 'anular', false),
    ('abastecimientos.consultar', 'abastecimientos', 'consultar', false),
    ('abastecimientos.crear', 'abastecimientos', 'crear', false),
    ('abastecimientos.anular', 'abastecimientos', 'anular', false),
    ('pagos_proveedor.consultar', 'pagos_proveedor', 'consultar', false),
    ('pagos_proveedor.crear', 'pagos_proveedor', 'crear', false),
    ('pagos_proveedor.anular', 'pagos_proveedor', 'anular', false),
    ('catalogos.consultar', 'catalogos', 'consultar', false),
    ('catalogos.crear', 'catalogos', 'crear', false),
    ('catalogos.editar', 'catalogos', 'editar', false),
    ('catalogos.eliminar', 'catalogos', 'eliminar', false),
    ('informes.consultar', 'informes', 'consultar', false),
    ('remuneraciones.consultar', 'remuneraciones', 'consultar', false),
    ('remuneraciones.generar', 'remuneraciones', 'generar', false),
    ('tarifas.consultar', 'tarifas', 'consultar', false),
    ('tarifas.crear', 'tarifas', 'crear', true),
    ('tarifas.editar', 'tarifas', 'editar', true),
    ('tarifas.eliminar', 'tarifas', 'eliminar', true),
    ('configuraciones.consultar', 'configuraciones', 'consultar', false),
    ('configuraciones.crear', 'configuraciones', 'crear', true),
    ('configuraciones.editar', 'configuraciones', 'editar', true),
    ('configuraciones.eliminar', 'configuraciones', 'eliminar', true),
    ('usuarios.consultar', 'usuarios', 'consultar', true),
    ('usuarios.crear', 'usuarios', 'crear', true),
    ('usuarios.editar', 'usuarios', 'editar', true),
    ('usuarios.desactivar', 'usuarios', 'desactivar', true),
    ('usuarios.restablecer_credenciales', 'usuarios', 'restablecer_credenciales', true),
    ('roles.consultar', 'roles', 'consultar', true),
    ('roles.asignar', 'roles', 'asignar', true),
    ('permisos.consultar', 'permisos', 'consultar', true),
    ('permisos.asignar', 'permisos', 'asignar', true),
    ('cierres.consultar', 'cierres', 'consultar', false),
    ('cierres.cerrar', 'cierres', 'cerrar', true),
    ('cierres.reabrir', 'cierres', 'reabrir', true),
    ('importaciones.consultar', 'importaciones', 'consultar', true),
    ('importaciones.ejecutar', 'importaciones', 'ejecutar', true);

INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM rol r CROSS JOIN permiso p
WHERE r.codigo = 'JEFE' OR NOT p.exclusivo_jefe;

-- Control persistente de intentos de autenticación.
CREATE TABLE autenticacion_intento (
    clave_hash BYTEA PRIMARY KEY CHECK (octet_length(clave_hash) = 32),
    intentos INTEGER NOT NULL CHECK (intentos > 0),
    fecha_limite TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_autenticacion_intento_limite ON autenticacion_intento(fecha_limite);

-- Revocación definitiva al desactivar un usuario o cambiar sus credenciales.
CREATE FUNCTION revocar_sesiones_usuario() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF (OLD.activo AND NOT NEW.activo) OR NEW.password_hash IS DISTINCT FROM OLD.password_hash THEN
        UPDATE sesion SET fecha_revocacion = clock_timestamp()
        WHERE id_usuario = NEW.id_usuario AND fecha_revocacion IS NULL;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER usuario_revocar_sesiones AFTER UPDATE OF activo, password_hash ON usuario
    FOR EACH ROW EXECUTE FUNCTION revocar_sesiones_usuario();

-- Historial administrativo de usuarios, sin credenciales.
CREATE TABLE usuario_historial (
    id_historial BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario),
    id_actor INTEGER NOT NULL REFERENCES usuario(id_usuario),
    accion TEXT NOT NULL CHECK (accion IN ('CREAR', 'EDITAR', 'ESTADO', 'RESTABLECER_PASSWORD')),
    motivo VARCHAR(500),
    anterior JSONB,
    posterior JSONB NOT NULL,
    fecha TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX idx_usuario_historial_usuario ON usuario_historial(id_usuario, id_historial DESC);

-- Edición de viajes y auditoría (etapa 5).
ALTER TABLE viaje ADD COLUMN version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0);
CREATE TABLE viaje_historial (
    id_historial BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_viaje INTEGER NOT NULL REFERENCES viaje(id_viaje),
    id_actor INTEGER NOT NULL REFERENCES usuario(id_usuario),
    motivo VARCHAR(150) NOT NULL CHECK (btrim(motivo) <> ''),
    version_anterior INTEGER NOT NULL,
    version_nueva INTEGER NOT NULL CHECK (version_nueva = version_anterior + 1),
    anterior JSONB NOT NULL,
    posterior JSONB NOT NULL,
    fecha TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (id_viaje, version_nueva)
);

-- Normalmente inmediata; la edición difiere esta regla hasta actualizar fecha y tarifas.
CREATE FUNCTION validar_tarifas_viaje_final() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE viaje_id INTEGER; fecha_viaje DATE; vigente tarifa%ROWTYPE;
BEGIN
    viaje_id := NEW.id_viaje;
    SELECT fecha_inicio::date INTO fecha_viaje FROM viaje WHERE id_viaje=viaje_id FOR UPDATE;
    FOR vigente IN SELECT t.* FROM tarifa t WHERE t.id_tarifa IN
        (SELECT d.id_tarifa FROM detalle_viaje d WHERE d.id_viaje=viaje_id)
        ORDER BY t.id_tarifa FOR UPDATE
    LOOP
        IF fecha_viaje < vigente.fecha_inicio OR fecha_viaje > vigente.fecha_fin THEN
            RAISE EXCEPTION 'La tarifa no cubre la fecha del viaje'
                USING ERRCODE='23514', CONSTRAINT='viaje_tarifa_vigente';
        END IF;
    END LOOP;
    RETURN NULL;
END;
$$;
DROP TRIGGER viaje_validar_fecha ON viaje;
DROP TRIGGER detalle_viaje_validar_tarifa ON detalle_viaje;
CREATE CONSTRAINT TRIGGER viaje_validar_fecha AFTER UPDATE ON viaje
    DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION validar_tarifas_viaje_final();
CREATE CONSTRAINT TRIGGER detalle_viaje_validar_tarifa AFTER INSERT OR UPDATE ON detalle_viaje
    DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW EXECUTE FUNCTION validar_tarifas_viaje_final();

-- Liquidaciones: consultas y borradores (permisos exclusivos del jefe).
ALTER TABLE liquidacion ADD COLUMN version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0);
INSERT INTO permiso(codigo, modulo, accion, exclusivo_jefe) VALUES
    ('liquidaciones.consultar', 'liquidaciones', 'consultar', true),
    ('liquidaciones.crear', 'liquidaciones', 'crear', true),
    ('liquidaciones.editar', 'liquidaciones', 'editar', true);
INSERT INTO rol_permiso(id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso FROM rol r CROSS JOIN permiso p
WHERE r.codigo='JEFE' AND p.modulo='liquidaciones';

-- Liquidaciones: transiciones y eliminación de borradores.
INSERT INTO permiso(codigo, modulo, accion, exclusivo_jefe) VALUES
    ('liquidaciones.enviar', 'liquidaciones', 'enviar', true),
    ('liquidaciones.confirmar', 'liquidaciones', 'confirmar', true),
    ('liquidaciones.anular', 'liquidaciones', 'anular', true),
    ('liquidaciones.eliminar', 'liquidaciones', 'eliminar', true);
INSERT INTO rol_permiso(id_rol, id_permiso)
SELECT r.id_rol,p.id_permiso FROM rol r CROSS JOIN permiso p
WHERE r.codigo='JEFE' AND p.codigo IN ('liquidaciones.enviar','liquidaciones.confirmar','liquidaciones.anular','liquidaciones.eliminar');

CREATE OR REPLACE FUNCTION proteger_liquidacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN
        IF NEW.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Una liquidación debe crearse en borrador' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='DELETE' THEN
        IF OLD.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Solo se eliminan borradores' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
        RETURN OLD;
    END IF;
    IF OLD.estado='ANULADA' OR
        (NEW.estado<>OLD.estado AND NOT (
            (OLD.estado='BORRADOR' AND NEW.estado='PREPARADA') OR
            (OLD.estado='PREPARADA' AND NEW.estado IN ('CONFIRMADA','ANULADA')) OR
            (OLD.estado='CONFIRMADA' AND NEW.estado='ANULADA'))) THEN
        RAISE EXCEPTION 'Transición de liquidación no permitida' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
    END IF;
    IF NEW.estado<>OLD.estado AND NEW.version<>OLD.version+1 THEN
        RAISE EXCEPTION 'La transición debe incrementar la versión' USING ERRCODE='23514',CONSTRAINT='liquidacion_version';
    END IF;
    IF OLD.estado<>'BORRADOR' AND NEW.estado=OLD.estado AND NEW.version<>OLD.version THEN
        RAISE EXCEPTION 'La versión solo cambia al transicionar' USING ERRCODE='23514',CONSTRAINT='liquidacion_version';
    END IF;
    IF OLD.estado<>'BORRADOR' AND
        ((to_jsonb(NEW)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion','version'])
        IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion','version'])
        OR (OLD.fecha_confirmacion IS NOT NULL AND NEW.fecha_confirmacion IS DISTINCT FROM OLD.fecha_confirmacion)) THEN
        RAISE EXCEPTION 'Una liquidación preparada conserva sus datos e importes' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
    END IF;
    IF NEW.estado='ANULADA' AND EXISTS(SELECT 1 FROM factura WHERE id_liquidacion=OLD.id_liquidacion) THEN
        RAISE EXCEPTION 'No se puede anular una liquidación con factura asociada' USING ERRCODE='23514',CONSTRAINT='liquidacion_facturada';
    END IF;
    IF NEW.estado<>'ANULADA' AND EXISTS (
        SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
        JOIN viaje v USING(id_viaje) JOIN tarifa t USING(id_tarifa)
        WHERE dl.id_liquidacion=NEW.id_liquidacion AND (v.estado<>'REGISTRADO'
            OR t.id_gasolinera<>NEW.id_gasolinera OR v.fecha_inicio::date NOT BETWEEN NEW.periodo_inicio AND NEW.periodo_fin)
    ) THEN
        RAISE EXCEPTION 'Las entregas no corresponden a la gasolinera o período de la liquidación'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega';
    END IF;
    IF NEW.estado='PREPARADA' AND OLD.estado='BORRADOR' THEN
        IF NOT EXISTS (SELECT 1 FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR EXISTS (SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
                WHERE dl.id_liquidacion=NEW.id_liquidacion AND
                (dl.galones,dl.tarifa_aplicada,dl.valor_transporte) IS DISTINCT FROM (d.galones,d.tarifa_aplicada,d.valor_transporte))
            OR NEW.total_galones<>(SELECT sum(galones) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.valor_transporte<>(SELECT sum(valor_transporte) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.total_liquidacion<>NEW.valor_transporte-NEW.retencion+NEW.recargo THEN
            RAISE EXCEPTION 'Revise las entregas y los totales antes de preparar la liquidación'
                USING ERRCODE='23514',CONSTRAINT='liquidacion_totales';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- Modalidades históricas y tarifas por capacidad.
CREATE TABLE modalidad_tarifa_gasolinera (
    id_modalidad_tarifa INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_gasolinera INTEGER NOT NULL REFERENCES gasolinera(id_gasolinera) ON DELETE CASCADE,
    modalidad VARCHAR(20) NOT NULL CHECK (modalidad IN ('POR_TERMINAL','POR_CAPACIDAD')),
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT modalidad_fechas CHECK (fecha_fin IS NULL OR fecha_fin>=fecha_inicio),
    CONSTRAINT modalidad_sin_solapamientos EXCLUDE USING gist
        (id_gasolinera WITH =, daterange(fecha_inicio,fecha_fin,'[]') WITH &&)
);
-- Conserva el comportamiento previo para todas las fechas de las gasolineras existentes.
INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera,modalidad,fecha_inicio)
SELECT id_gasolinera,'POR_TERMINAL','0001-01-01' FROM gasolinera;
CREATE FUNCTION iniciar_modalidad_gasolinera() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera,modalidad,fecha_inicio)
    VALUES (NEW.id_gasolinera,'POR_TERMINAL','0001-01-01');
    RETURN NEW;
END; $$;
CREATE TRIGGER gasolinera_modalidad_inicial AFTER INSERT ON gasolinera
FOR EACH ROW EXECUTE FUNCTION iniciar_modalidad_gasolinera();

CREATE TABLE tarifa_capacidad (
    id_tarifa_capacidad INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_gasolinera INTEGER NOT NULL REFERENCES gasolinera(id_gasolinera),
    capacidad_galones INTEGER NOT NULL CHECK (capacidad_galones IN (4000,6000,8000,10000)),
    valor_por_galon NUMERIC(12,4) NOT NULL CHECK (valor_por_galon>=0),
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE,
    estado BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT tarifa_capacidad_fechas CHECK (fecha_fin IS NULL OR fecha_fin>=fecha_inicio),
    CONSTRAINT tarifa_capacidad_sin_solapamientos EXCLUDE USING gist
        (id_gasolinera WITH =, capacidad_galones WITH =, daterange(fecha_inicio,fecha_fin,'[]') WITH &&)
        WHERE (estado)
);
ALTER TABLE detalle_viaje ALTER COLUMN id_tarifa DROP NOT NULL,
    ADD COLUMN id_tarifa_capacidad INTEGER REFERENCES tarifa_capacidad(id_tarifa_capacidad),
    ADD COLUMN id_modalidad_tarifa INTEGER REFERENCES modalidad_tarifa_gasolinera(id_modalidad_tarifa),
    ADD COLUMN id_gasolinera INTEGER REFERENCES gasolinera(id_gasolinera),
    ADD COLUMN id_terminal INTEGER REFERENCES terminal(id_terminal);
UPDATE detalle_viaje d SET id_gasolinera=t.id_gasolinera,id_terminal=t.id_terminal,
    id_modalidad_tarifa=m.id_modalidad_tarifa
FROM tarifa t JOIN modalidad_tarifa_gasolinera m USING(id_gasolinera) WHERE d.id_tarifa=t.id_tarifa;
SET CONSTRAINTS ALL IMMEDIATE;
ALTER TABLE detalle_viaje ALTER COLUMN id_modalidad_tarifa SET NOT NULL,
    ALTER COLUMN id_gasolinera SET NOT NULL, ALTER COLUMN id_terminal SET NOT NULL,
    ADD CONSTRAINT detalle_tarifa_exclusiva CHECK ((id_tarifa IS NULL) <> (id_tarifa_capacidad IS NULL));
CREATE INDEX idx_detalle_tarifa_capacidad ON detalle_viaje(id_tarifa_capacidad);
CREATE INDEX idx_detalle_modalidad ON detalle_viaje(id_modalidad_tarifa);
CREATE INDEX idx_detalle_gasolinera ON detalle_viaje(id_gasolinera);
SET CONSTRAINTS ALL DEFERRED;
SET CONSTRAINTS viaje_validar_fecha, detalle_viaje_validar_tarifa IMMEDIATE;

CREATE FUNCTION preparar_modalidad_entrega() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE fecha DATE;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT fecha_inicio::date INTO fecha FROM viaje WHERE id_viaje=NEW.id_viaje FOR UPDATE;
    IF NEW.id_tarifa IS NOT NULL THEN
        SELECT id_gasolinera,id_terminal INTO NEW.id_gasolinera,NEW.id_terminal
        FROM tarifa WHERE id_tarifa=NEW.id_tarifa FOR UPDATE;
    ELSE
        SELECT id_gasolinera INTO NEW.id_gasolinera FROM tarifa_capacidad
        WHERE id_tarifa_capacidad=NEW.id_tarifa_capacidad FOR UPDATE;
    END IF;
    SELECT id_modalidad_tarifa INTO NEW.id_modalidad_tarifa FROM modalidad_tarifa_gasolinera
    WHERE id_gasolinera=NEW.id_gasolinera AND fecha_inicio<=fecha AND (fecha_fin IS NULL OR fecha_fin>=fecha) FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe modalidad vigente para la gasolinera y fecha'
        USING ERRCODE='23514',CONSTRAINT='modalidad_no_vigente';
    END IF;
    RETURN NEW;
END; $$;
CREATE TRIGGER entrega_preparar_modalidad BEFORE INSERT OR UPDATE ON detalle_viaje
FOR EACH ROW EXECUTE FUNCTION preparar_modalidad_entrega();

CREATE FUNCTION proteger_historial_modalidad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        IF EXISTS(SELECT 1 FROM detalle_viaje WHERE id_modalidad_tarifa=OLD.id_modalidad_tarifa) THEN
            RAISE EXCEPTION 'La modalidad tiene viajes asociados' USING ERRCODE='23514',CONSTRAINT='modalidad_historial';
        END IF;
        RETURN OLD;
    END IF;
    IF EXISTS(SELECT 1 FROM detalle_viaje d JOIN viaje v USING(id_viaje)
        WHERE d.id_modalidad_tarifa=OLD.id_modalidad_tarifa AND
        (NEW.id_gasolinera<>OLD.id_gasolinera OR NEW.modalidad<>OLD.modalidad
        OR v.fecha_inicio::date<NEW.fecha_inicio OR v.fecha_inicio::date>NEW.fecha_fin)) THEN
        RAISE EXCEPTION 'El cambio de modalidad excluiría viajes ya registrados; elija otra fecha'
        USING ERRCODE='23514',CONSTRAINT='modalidad_historial';
    END IF;
    RETURN NEW;
END; $$;
CREATE TRIGGER modalidad_historial BEFORE UPDATE OR DELETE ON modalidad_tarifa_gasolinera
FOR EACH ROW EXECUTE FUNCTION proteger_historial_modalidad();

CREATE FUNCTION proteger_historial_tarifa_capacidad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF EXISTS(SELECT 1 FROM detalle_viaje d JOIN viaje v USING(id_viaje)
        WHERE d.id_tarifa_capacidad=OLD.id_tarifa_capacidad AND
        (NEW.id_gasolinera<>OLD.id_gasolinera OR NEW.capacidad_galones<>OLD.capacidad_galones
        OR NEW.valor_por_galon<>OLD.valor_por_galon OR NEW.estado<>OLD.estado
        OR v.fecha_inicio::date<NEW.fecha_inicio OR v.fecha_inicio::date>NEW.fecha_fin)) THEN
        RAISE EXCEPTION 'La modificación altera el historial de viajes'
        USING ERRCODE='23514',CONSTRAINT='tarifa_capacidad_historial';
    END IF;
    RETURN NEW;
END; $$;
CREATE TRIGGER tarifa_capacidad_historial BEFORE UPDATE ON tarifa_capacidad
FOR EACH ROW EXECUTE FUNCTION proteger_historial_tarifa_capacidad();

CREATE OR REPLACE FUNCTION validar_tarifas_viaje_final() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE registro RECORD; fecha DATE; capacidad NUMERIC;
BEGIN
    SELECT v.fecha_inicio::date,veh.capacidad_galones INTO fecha,capacidad
    FROM viaje v JOIN vehiculo veh USING(id_vehiculo) WHERE v.id_viaje=NEW.id_viaje FOR UPDATE OF v;
    FOR registro IN SELECT d.*,m.modalidad,m.fecha_inicio mi,m.fecha_fin mf,
        COALESCE(t.fecha_inicio,c.fecha_inicio) ti,COALESCE(t.fecha_fin,c.fecha_fin) tf,
        c.capacidad_galones capacidad_tarifa,c.estado capacidad_activa
        FROM detalle_viaje d JOIN modalidad_tarifa_gasolinera m USING(id_modalidad_tarifa)
        LEFT JOIN tarifa t USING(id_tarifa) LEFT JOIN tarifa_capacidad c USING(id_tarifa_capacidad)
        WHERE d.id_viaje=NEW.id_viaje
    LOOP
        IF fecha<registro.mi OR fecha>registro.mf OR fecha<registro.ti OR fecha>registro.tf
            OR (registro.modalidad='POR_TERMINAL' AND registro.id_tarifa IS NULL)
            OR (registro.modalidad='POR_CAPACIDAD' AND (registro.id_tarifa_capacidad IS NULL
                OR registro.capacidad_tarifa<>capacidad OR NOT registro.capacidad_activa)) THEN
            RAISE EXCEPTION 'La modalidad o tarifa no corresponde a la fecha y capacidad del viaje'
            USING ERRCODE='23514',CONSTRAINT='viaje_modalidad_tarifa';
        END IF;
    END LOOP;
    RETURN NULL;
END; $$;

CREATE OR REPLACE FUNCTION validar_recorrido_viaje() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ids INTEGER[]; viaje_id INTEGER; total INTEGER; ultimo INTEGER;
BEGIN
    IF TG_OP = 'INSERT' THEN ids := ARRAY[NEW.id_viaje];
    ELSIF TG_OP = 'DELETE' THEN ids := ARRAY[OLD.id_viaje];
    ELSE ids := ARRAY[OLD.id_viaje, NEW.id_viaje]; END IF;
    FOREACH viaje_id IN ARRAY ids LOOP
        IF NOT EXISTS (SELECT 1 FROM viaje WHERE id_viaje = viaje_id) THEN CONTINUE; END IF;
        SELECT count(*), max(orden) INTO total, ultimo FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) recorrido WHERE id_viaje = viaje_id;
        IF total = 0 OR total <> ultimo OR NOT EXISTS (
            SELECT 1 FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) recorrido WHERE id_viaje = viaje_id AND orden = 1
        ) THEN
            RAISE EXCEPTION 'El recorrido debe contener tramos consecutivos desde 1'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_recorrido';
        END IF;
        IF EXISTS (
            SELECT 1 FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) a JOIN (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) b
                ON b.id_viaje = a.id_viaje AND b.orden = a.orden + 1
            WHERE a.id_viaje = viaje_id AND (
                a.id_terminal_destino IS DISTINCT FROM b.id_terminal_origen
                OR a.id_gasolinera_destino IS DISTINCT FROM b.id_gasolinera_origen)
        ) THEN
            RAISE EXCEPTION 'Los tramos del viaje no son continuos'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_recorrido';
        END IF;
        IF EXISTS (
            SELECT 1 FROM detalle_viaje d
            WHERE d.id_viaje = viaje_id AND NOT EXISTS (
                SELECT 1 FROM (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) carga JOIN (SELECT t.*, c.id_terminal_origen, c.id_gasolinera_origen, c.id_terminal_destino, c.id_gasolinera_destino FROM tramo_viaje t JOIN trayecto c USING (id_trayecto)) entrega
                    ON entrega.id_viaje = carga.id_viaje
                WHERE carga.id_viaje = viaje_id AND (
                    (carga.id_terminal_origen = d.id_terminal AND carga.orden <= entrega.orden)
                    OR (carga.id_terminal_destino = d.id_terminal AND carga.orden < entrega.orden))
                    AND entrega.id_gasolinera_destino = d.id_gasolinera
            )
        ) THEN
            RAISE EXCEPTION 'El recorrido debe visitar el terminal antes de la gasolinera de cada entrega'
                USING ERRCODE = '23514', CONSTRAINT = 'viaje_recorrido_entregas';
        END IF;
    END LOOP;
    RETURN NULL;
END;
$$;
CREATE OR REPLACE FUNCTION validar_detalle_liquidacion() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cab liquidacion%ROWTYPE; entrega RECORD;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP<>'INSERT' THEN
        SELECT * INTO cab FROM liquidacion WHERE id_liquidacion=OLD.id_liquidacion FOR UPDATE;
        IF cab.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Los detalles de una liquidación preparada o anulada conservan su historial'
                USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    SELECT * INTO cab FROM liquidacion WHERE id_liquidacion=NEW.id_liquidacion FOR UPDATE;
    IF NOT FOUND OR cab.estado<>'BORRADOR' THEN
        RAISE EXCEPTION 'Solo se agregan o modifican detalles de liquidaciones en borrador'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_borrador';
    END IF;
    SELECT d.*,v.estado estado_viaje,v.fecha_inicio::date fecha
        INTO entrega FROM detalle_viaje d JOIN viaje v USING(id_viaje)
        WHERE d.id_detalle_viaje=NEW.id_detalle_viaje FOR UPDATE OF d;
    IF NOT FOUND OR entrega.estado_viaje<>'REGISTRADO' OR entrega.id_gasolinera<>cab.id_gasolinera
        OR entrega.fecha NOT BETWEEN cab.periodo_inicio AND cab.periodo_fin THEN
        RAISE EXCEPTION 'La entrega debe pertenecer a un viaje válido, a la gasolinera y al período de la liquidación'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega';
    END IF;
    IF EXISTS (SELECT 1 FROM detalle_liquidacion d JOIN liquidacion l USING(id_liquidacion)
        WHERE d.id_detalle_viaje=NEW.id_detalle_viaje AND l.estado<>'ANULADA'
        AND d.id_detalle_liquidacion IS DISTINCT FROM NEW.id_detalle_liquidacion) THEN
        RAISE EXCEPTION 'La entrega ya pertenece a una liquidación no anulada'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega_ocupada';
    END IF;
    NEW.galones:=entrega.galones;
    NEW.tarifa_aplicada:=entrega.tarifa_aplicada;
    NEW.valor_transporte:=entrega.valor_transporte;
    RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION proteger_liquidacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN
        IF NEW.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Una liquidación debe crearse en borrador' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='DELETE' THEN
        IF OLD.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Solo se eliminan borradores' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
        RETURN OLD;
    END IF;
    IF OLD.estado='ANULADA' OR
        (NEW.estado<>OLD.estado AND NOT (
            (OLD.estado='BORRADOR' AND NEW.estado='PREPARADA') OR
            (OLD.estado='PREPARADA' AND NEW.estado IN ('CONFIRMADA','ANULADA')) OR
            (OLD.estado='CONFIRMADA' AND NEW.estado='ANULADA'))) THEN
        RAISE EXCEPTION 'Transición de liquidación no permitida' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
    END IF;
    IF NEW.estado<>OLD.estado AND NEW.version<>OLD.version+1 THEN
        RAISE EXCEPTION 'La transición debe incrementar la versión' USING ERRCODE='23514',CONSTRAINT='liquidacion_version';
    END IF;
    IF OLD.estado<>'BORRADOR' AND NEW.estado=OLD.estado AND NEW.version<>OLD.version THEN
        RAISE EXCEPTION 'La versión solo cambia al transicionar' USING ERRCODE='23514',CONSTRAINT='liquidacion_version';
    END IF;
    IF OLD.estado<>'BORRADOR' AND
        ((to_jsonb(NEW)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion','version'])
        IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion','version'])
        OR (OLD.fecha_confirmacion IS NOT NULL AND NEW.fecha_confirmacion IS DISTINCT FROM OLD.fecha_confirmacion)) THEN
        RAISE EXCEPTION 'Una liquidación preparada conserva sus datos e importes' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
    END IF;
    IF NEW.estado='ANULADA' AND EXISTS(SELECT 1 FROM factura WHERE id_liquidacion=OLD.id_liquidacion) THEN
        RAISE EXCEPTION 'No se puede anular una liquidación con factura asociada' USING ERRCODE='23514',CONSTRAINT='liquidacion_facturada';
    END IF;
    IF NEW.estado<>'ANULADA' AND EXISTS (
        SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
        JOIN viaje v USING(id_viaje)
        WHERE dl.id_liquidacion=NEW.id_liquidacion AND (v.estado<>'REGISTRADO'
            OR d.id_gasolinera<>NEW.id_gasolinera OR v.fecha_inicio::date NOT BETWEEN NEW.periodo_inicio AND NEW.periodo_fin)
    ) THEN
        RAISE EXCEPTION 'Las entregas no corresponden a la gasolinera o período de la liquidación'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega';
    END IF;
    IF NEW.estado='PREPARADA' AND OLD.estado='BORRADOR' THEN
        IF NOT EXISTS (SELECT 1 FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR EXISTS (SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
                WHERE dl.id_liquidacion=NEW.id_liquidacion AND
                (dl.galones,dl.tarifa_aplicada,dl.valor_transporte) IS DISTINCT FROM (d.galones,d.tarifa_aplicada,d.valor_transporte))
            OR NEW.total_galones<>(SELECT sum(galones) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.valor_transporte<>(SELECT sum(valor_transporte) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.total_liquidacion<>NEW.valor_transporte-NEW.retencion+NEW.recargo THEN
            RAISE EXCEPTION 'Revise las entregas y los totales antes de preparar la liquidación'
                USING ERRCODE='23514',CONSTRAINT='liquidacion_totales';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- Catálogo de tipos de gasto (migración 025).
-- Catálogo administrable. El código conserva el contrato y las reglas históricas de gasto.
CREATE TABLE tipo_gasto (
    id_tipo_gasto SERIAL PRIMARY KEY,
    codigo VARCHAR(100) NOT NULL UNIQUE,
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT,
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    reservado BOOLEAN NOT NULL DEFAULT FALSE
);
INSERT INTO tipo_gasto(codigo,nombre,reservado) VALUES
    ('VIATICO','Viático',TRUE), ('COMBUSTIBLE','Combustible',TRUE);
-- Conserva cada código existente sin modificar importes ni registros históricos.
INSERT INTO tipo_gasto(codigo,nombre)
SELECT DISTINCT tipo_gasto,tipo_gasto FROM gasto
ON CONFLICT(codigo) DO NOTHING;
ALTER TABLE gasto ADD CONSTRAINT gasto_tipo_gasto_fkey
    FOREIGN KEY(tipo_gasto) REFERENCES tipo_gasto(codigo) ON UPDATE RESTRICT ON DELETE RESTRICT;

-- Fotos de perfil: almacenamiento privado y limpieza diferida.
CREATE TABLE usuario_foto (
    id_usuario INTEGER PRIMARY KEY REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    clave TEXT NOT NULL UNIQUE,
    url TEXT NOT NULL,
    fecha_creacion TIMESTAMP NOT NULL DEFAULT clock_timestamp()
);

-- Cola durable: reintenta borrar archivos antiguos y cargas que no llegaron a guardarse.
CREATE TABLE archivo_borrado_pendiente (
    clave TEXT PRIMARY KEY,
    disponible_desde TIMESTAMP NOT NULL DEFAULT clock_timestamp()
);

CREATE FUNCTION desvincular_foto_usuario() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'DELETE' OR NEW.imagen_url IS DISTINCT FROM OLD.imagen_url THEN
        INSERT INTO archivo_borrado_pendiente(clave)
        SELECT clave FROM usuario_foto WHERE id_usuario = OLD.id_usuario
        ON CONFLICT (clave) DO UPDATE SET disponible_desde = clock_timestamp();
        DELETE FROM usuario_foto WHERE id_usuario = OLD.id_usuario;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER usuario_foto_desvincular
BEFORE UPDATE OF imagen_url OR DELETE ON usuario
FOR EACH ROW EXECUTE FUNCTION desvincular_foto_usuario();

-- Fotos de catálogos: choferes, vehículos y productos de inventario.
CREATE TABLE catalogo_foto (
    id_foto SERIAL PRIMARY KEY,
    id_chofer INTEGER UNIQUE REFERENCES chofer(id_chofer) ON DELETE CASCADE,
    id_vehiculo INTEGER UNIQUE REFERENCES vehiculo(id_vehiculo) ON DELETE CASCADE,
    id_producto INTEGER UNIQUE REFERENCES producto(id_producto) ON DELETE CASCADE,
    clave TEXT NOT NULL UNIQUE,
    url TEXT NOT NULL,
    fecha_creacion TIMESTAMP NOT NULL DEFAULT clock_timestamp(),
    CHECK (num_nonnulls(id_chofer, id_vehiculo, id_producto) = 1)
);

CREATE FUNCTION desvincular_foto_catalogo() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    columna TEXT;
    identificador INTEGER;
BEGIN
    CASE TG_TABLE_NAME
        WHEN 'chofer' THEN columna := 'id_chofer'; identificador := OLD.id_chofer;
        WHEN 'vehiculo' THEN columna := 'id_vehiculo'; identificador := OLD.id_vehiculo;
        WHEN 'producto' THEN columna := 'id_producto'; identificador := OLD.id_producto;
        ELSE RAISE EXCEPTION 'Catálogo de fotos no admitido';
    END CASE;
    IF TG_OP = 'DELETE' OR NEW.imagen_url IS DISTINCT FROM OLD.imagen_url THEN
        EXECUTE format(
            'INSERT INTO archivo_borrado_pendiente(clave)
             SELECT clave FROM catalogo_foto WHERE %I = $1
             ON CONFLICT (clave) DO UPDATE SET disponible_desde = clock_timestamp()', columna)
        USING identificador;
        EXECUTE format('DELETE FROM catalogo_foto WHERE %I = $1', columna) USING identificador;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER chofer_foto_desvincular BEFORE UPDATE OF imagen_url OR DELETE ON chofer
FOR EACH ROW EXECUTE FUNCTION desvincular_foto_catalogo();
CREATE TRIGGER vehiculo_foto_desvincular BEFORE UPDATE OF imagen_url OR DELETE ON vehiculo
FOR EACH ROW EXECUTE FUNCTION desvincular_foto_catalogo();
CREATE TRIGGER producto_foto_desvincular BEFORE UPDATE OF imagen_url OR DELETE ON producto
FOR EACH ROW EXECUTE FUNCTION desvincular_foto_catalogo();

-- Facturas externas y cobros a clientes (028).
-- Registro de facturas externas. No emite documentos electrónicos.
ALTER TABLE factura DROP CONSTRAINT factura_id_liquidacion_key;
UPDATE factura SET estado='REGISTRADA' WHERE estado IN ('PENDIENTE','PAGADA','PARCIAL');
ALTER TABLE factura ALTER COLUMN estado SET DEFAULT 'REGISTRADA';
ALTER TABLE factura ADD COLUMN fecha_creacion TIMESTAMP NOT NULL DEFAULT clock_timestamp(),
    ADD COLUMN id_usuario_creacion INTEGER REFERENCES usuario(id_usuario),
    ADD COLUMN fecha_anulacion TIMESTAMP,
    ADD COLUMN motivo_anulacion VARCHAR(150),
    ADD COLUMN id_usuario_anulacion INTEGER REFERENCES usuario(id_usuario),
    ADD CONSTRAINT factura_estado_cliente CHECK(estado IN ('REGISTRADA','ANULADA')),
    ADD CONSTRAINT factura_vencimiento CHECK(fecha_vencimiento IS NULL OR fecha_vencimiento>=fecha_emision),
    ADD CONSTRAINT factura_neto CHECK(valor_neto=subtotal-retencion);
CREATE UNIQUE INDEX factura_liquidacion_vigente ON factura(id_liquidacion) WHERE estado<>'ANULADA';
ALTER TABLE pago ADD COLUMN estado VARCHAR(20) NOT NULL DEFAULT 'REGISTRADO',
    ADD COLUMN fecha_creacion TIMESTAMP NOT NULL DEFAULT clock_timestamp(),
    ADD COLUMN id_usuario_creacion INTEGER REFERENCES usuario(id_usuario),
    ADD COLUMN fecha_anulacion TIMESTAMP,
    ADD COLUMN motivo_anulacion VARCHAR(150),
    ADD COLUMN id_usuario_anulacion INTEGER REFERENCES usuario(id_usuario),
    ADD CONSTRAINT pago_estado_cliente CHECK(estado IN ('REGISTRADO','ANULADO'));
CREATE INDEX pago_factura_estado ON pago(id_factura,estado);

CREATE FUNCTION proteger_factura_cliente() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE l liquidacion%ROWTYPE;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Las facturas se anulan, no se eliminan' USING ERRCODE='23514', CONSTRAINT='factura_cliente_historial';
    END IF;
    IF TG_OP='INSERT' THEN
        SELECT * INTO l FROM liquidacion WHERE id_liquidacion=NEW.id_liquidacion FOR UPDATE;
        IF l.estado IS DISTINCT FROM 'CONFIRMADA' OR NEW.estado<>'REGISTRADA'
            OR (NEW.subtotal,NEW.retencion,NEW.valor_neto) IS DISTINCT FROM (l.valor_transporte+l.recargo,l.retencion,l.total_liquidacion)
            OR NEW.fecha_anulacion IS NOT NULL OR NEW.motivo_anulacion IS NOT NULL OR NEW.id_usuario_anulacion IS NOT NULL THEN
            RAISE EXCEPTION 'La factura debe reflejar una liquidación confirmada' USING ERRCODE='23514', CONSTRAINT='factura_cliente_liquidacion';
        END IF;
    ELSE
        IF OLD.estado<>'REGISTRADA' OR NEW.estado<>'ANULADA' OR NEW.fecha_anulacion IS NULL OR NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL
            OR (to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) IS DISTINCT FROM
               (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) THEN
            RAISE EXCEPTION 'La factura solo admite anulación con motivo' USING ERRCODE='23514', CONSTRAINT='factura_cliente_historial';
        END IF;
        IF EXISTS(SELECT 1 FROM pago WHERE id_factura=OLD.id_factura AND estado='REGISTRADO') THEN
            RAISE EXCEPTION 'La factura tiene cobros vigentes' USING ERRCODE='23514', CONSTRAINT='factura_cliente_cobros';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER factura_cliente_guard BEFORE INSERT OR UPDATE OR DELETE ON factura FOR EACH ROW EXECUTE FUNCTION proteger_factura_cliente();

CREATE FUNCTION proteger_cobro_cliente() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f factura%ROWTYPE; cobrado NUMERIC;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Los cobros se anulan, no se eliminan' USING ERRCODE='23514', CONSTRAINT='cobro_cliente_historial';
    END IF;
    SELECT * INTO f FROM factura WHERE id_factura=NEW.id_factura FOR UPDATE;
    IF TG_OP='INSERT' THEN
        SELECT COALESCE(sum(monto),0) INTO cobrado FROM pago WHERE id_factura=NEW.id_factura AND estado='REGISTRADO';
        IF f.estado IS DISTINCT FROM 'REGISTRADA' OR NEW.estado<>'REGISTRADO' OR NEW.monto>f.valor_neto-cobrado OR NEW.fecha_pago<f.fecha_emision
            OR NEW.fecha_anulacion IS NOT NULL OR NEW.motivo_anulacion IS NOT NULL OR NEW.id_usuario_anulacion IS NOT NULL THEN
            RAISE EXCEPTION 'Revise el saldo, la fecha y el estado de la factura' USING ERRCODE='23514', CONSTRAINT='cobro_cliente_saldo';
        END IF;
    ELSIF OLD.estado<>'REGISTRADO' OR NEW.estado<>'ANULADO' OR NEW.fecha_anulacion IS NULL OR NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL
        OR (to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) IS DISTINCT FROM
           (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) THEN
        RAISE EXCEPTION 'El cobro solo admite anulación con motivo' USING ERRCODE='23514', CONSTRAINT='cobro_cliente_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER cobro_cliente_guard BEFORE INSERT OR UPDATE OR DELETE ON pago FOR EACH ROW EXECUTE FUNCTION proteger_cobro_cliente();

UPDATE permiso SET exclusivo_jefe=false WHERE modulo='liquidaciones';
INSERT INTO permiso(codigo,modulo,accion,exclusivo_jefe) VALUES
    ('facturas_cliente.consultar','facturas_cliente','consultar',false),
    ('facturas_cliente.crear','facturas_cliente','crear',false),
    ('facturas_cliente.anular','facturas_cliente','anular',false),
    ('cobros_cliente.consultar','cobros_cliente','consultar',false),
    ('cobros_cliente.crear','cobros_cliente','crear',false),
    ('cobros_cliente.anular','cobros_cliente','anular',false);
INSERT INTO rol_permiso(id_rol,id_permiso)
SELECT r.id_rol,p.id_permiso FROM rol r CROSS JOIN permiso p
WHERE r.codigo IN ('JEFE','OPERADOR') AND p.modulo IN ('liquidaciones','facturas_cliente','cobros_cliente')
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION proteger_liquidacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN
        IF NEW.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Una liquidación debe crearse en borrador' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='DELETE' THEN
        IF OLD.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Solo se eliminan borradores' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
        RETURN OLD;
    END IF;
    IF OLD.estado='ANULADA' OR
        (NEW.estado<>OLD.estado AND NOT (
            (OLD.estado='BORRADOR' AND NEW.estado='PREPARADA') OR
            (OLD.estado='PREPARADA' AND NEW.estado IN ('BORRADOR','CONFIRMADA','ANULADA')) OR
            (OLD.estado='CONFIRMADA' AND NEW.estado='ANULADA'))) THEN
        RAISE EXCEPTION 'Transición de liquidación no permitida' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
    END IF;
    IF NEW.estado<>OLD.estado AND NEW.version<>OLD.version+1 THEN
        RAISE EXCEPTION 'La transición debe incrementar la versión' USING ERRCODE='23514',CONSTRAINT='liquidacion_version';
    END IF;
    IF OLD.estado<>'BORRADOR' AND NEW.estado=OLD.estado AND NEW.version<>OLD.version THEN
        RAISE EXCEPTION 'La versión solo cambia al transicionar' USING ERRCODE='23514',CONSTRAINT='liquidacion_version';
    END IF;
    IF OLD.estado='PREPARADA' AND NEW.estado='BORRADOR' THEN
        IF (to_jsonb(NEW)-ARRAY['estado','fecha_envio','version']) IS DISTINCT FROM
           (to_jsonb(OLD)-ARRAY['estado','fecha_envio','version']) THEN
            RAISE EXCEPTION 'La reapertura solo cambia el estado y la fecha de preparación' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
    END IF;
    IF OLD.estado<>'BORRADOR' AND NEW.estado<>'BORRADOR' AND
        ((to_jsonb(NEW)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion','version'])
        IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion','version'])
        OR (OLD.fecha_confirmacion IS NOT NULL AND NEW.fecha_confirmacion IS DISTINCT FROM OLD.fecha_confirmacion)) THEN
        RAISE EXCEPTION 'Una liquidación preparada conserva sus datos e importes' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
    END IF;
    IF NEW.estado='ANULADA' AND EXISTS(SELECT 1 FROM factura WHERE id_liquidacion=OLD.id_liquidacion AND estado<>'ANULADA') THEN
        RAISE EXCEPTION 'No se puede anular una liquidación con factura asociada' USING ERRCODE='23514',CONSTRAINT='liquidacion_facturada';
    END IF;
    IF NEW.estado<>'ANULADA' AND EXISTS (
        SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
        JOIN viaje v USING(id_viaje)
        WHERE dl.id_liquidacion=NEW.id_liquidacion AND (v.estado<>'REGISTRADO'
            OR d.id_gasolinera<>NEW.id_gasolinera OR v.fecha_inicio::date NOT BETWEEN NEW.periodo_inicio AND NEW.periodo_fin)
    ) THEN
        RAISE EXCEPTION 'Las entregas no corresponden a la gasolinera o período de la liquidación'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega';
    END IF;
    IF NEW.estado='PREPARADA' AND OLD.estado='BORRADOR' THEN
        IF NOT EXISTS (SELECT 1 FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR EXISTS (SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
                WHERE dl.id_liquidacion=NEW.id_liquidacion AND
                (dl.galones,dl.tarifa_aplicada,dl.valor_transporte) IS DISTINCT FROM (d.galones,d.tarifa_aplicada,d.valor_transporte))
            OR NEW.total_galones<>(SELECT sum(galones) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.valor_transporte<>(SELECT sum(valor_transporte) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.total_liquidacion<>NEW.valor_transporte-NEW.retencion+NEW.recargo THEN
            RAISE EXCEPTION 'Revise las entregas y los totales antes de preparar la liquidación'
                USING ERRCODE='23514',CONSTRAINT='liquidacion_totales';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- Orígenes de gasto y pagos de mantenimiento (029).
ALTER TABLE gasto ADD COLUMN origen VARCHAR(20) NOT NULL DEFAULT 'OPERATIVO',
    ADD COLUMN id_tipo_gasto INTEGER REFERENCES tipo_gasto(id_tipo_gasto),
    ADD COLUMN id_mantenimiento INTEGER REFERENCES mantenimiento(id_mantenimiento),
    ADD COLUMN id_pago_proveedor INTEGER UNIQUE REFERENCES pago_proveedor(id_pago_proveedor);
UPDATE gasto g SET origen=CASE WHEN g.tipo_gasto IN ('VIATICO','COMBUSTIBLE') THEN g.tipo_gasto ELSE 'OPERATIVO' END,
    id_tipo_gasto=CASE WHEN g.tipo_gasto IN ('VIATICO','COMBUSTIBLE') THEN NULL ELSE t.id_tipo_gasto END
FROM tipo_gasto t WHERE t.codigo=g.tipo_gasto;
-- Conserva la comparación histórica de peajes sin depender del nombre editable.
ALTER TABLE tipo_gasto ADD COLUMN concepto_estimado VARCHAR(20) CHECK(concepto_estimado IN ('PEAJE'));
UPDATE tipo_gasto SET concepto_estimado='PEAJE' WHERE codigo='PEAJE';
ALTER TABLE gasto DROP COLUMN tipo_gasto;
DELETE FROM tipo_gasto WHERE codigo IN ('VIATICO','COMBUSTIBLE');
ALTER TABLE tipo_gasto DROP COLUMN codigo, DROP COLUMN reservado;
ALTER TABLE gasto ADD CONSTRAINT gasto_origen CHECK(origen IN ('OPERATIVO','VIATICO','COMBUSTIBLE','MANTENIMIENTO')),
    ADD CONSTRAINT gasto_tipo_operativo CHECK((origen='OPERATIVO')=(id_tipo_gasto IS NOT NULL)),
    ADD CONSTRAINT gasto_viatico_origen CHECK(id_viatico_chofer IS NULL OR (origen='VIATICO' AND id_viaje IS NULL)),
    ADD CONSTRAINT gasto_mantenimiento_origen CHECK((origen='MANTENIMIENTO')=(id_mantenimiento IS NOT NULL)),
    ADD CONSTRAINT gasto_pago_origen CHECK(id_pago_proveedor IS NULL OR origen='MANTENIMIENTO');
CREATE INDEX gasto_tipo_id ON gasto(id_tipo_gasto);
CREATE INDEX gasto_mantenimiento_id ON gasto(id_mantenimiento);

ALTER TABLE mantenimiento ADD COLUMN clase VARCHAR(20) CHECK(clase IN ('PREVENTIVO','CORRECTIVO')),
    ADD COLUMN id_factura_proveedor INTEGER UNIQUE REFERENCES factura_proveedor(id_factura_proveedor);
-- No se adivina la clasificación de trabajos históricos de texto libre.

CREATE VIEW gasto_clasificado AS SELECT g.*,
    CASE WHEN g.origen='OPERATIVO' THEN COALESCE(t.concepto_estimado,'OPERATIVO:'||t.id_tipo_gasto::text)
         ELSE g.origen END AS tipo_gasto,
    CASE WHEN g.origen='OPERATIVO' THEN t.nombre ELSE g.origen END AS nombre_tipo_gasto
FROM gasto g LEFT JOIN tipo_gasto t USING(id_tipo_gasto);

CREATE FUNCTION proteger_pago_mantenimiento() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m mantenimiento%ROWTYPE; pagado NUMERIC;
BEGIN
    IF NEW.origen<>'MANTENIMIENTO' THEN RETURN NEW; END IF;
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT * INTO m FROM mantenimiento WHERE id_mantenimiento=NEW.id_mantenimiento FOR UPDATE;
    IF TG_OP='UPDATE' AND (to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) IS DISTINCT FROM
                         (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) THEN
        RAISE EXCEPTION 'Un desembolso conserva su importe y referencias' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_historial';
    END IF;
    IF NEW.estado='REGISTRADO' THEN
        IF m.estado<>'REGISTRADO' OR NEW.id_vehiculo IS DISTINCT FROM m.id_vehiculo OR NEW.id_proveedor IS DISTINCT FROM m.id_proveedor
            OR NEW.id_viaje IS NOT NULL OR NEW.fecha<m.fecha_inicio::date THEN
            RAISE EXCEPTION 'Datos del pago incompatibles con el mantenimiento' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_datos';
        END IF;
        IF (m.id_factura_proveedor IS NULL) <> (NEW.id_pago_proveedor IS NULL) THEN
            RAISE EXCEPTION 'Use la vía de pago del mantenimiento' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_via';
        END IF;
        IF NEW.id_pago_proveedor IS NOT NULL AND NOT EXISTS(SELECT 1 FROM pago_proveedor p WHERE p.id_pago_proveedor=NEW.id_pago_proveedor
            AND p.id_factura_proveedor=m.id_factura_proveedor AND p.estado='REGISTRADO' AND p.monto=NEW.monto AND p.fecha_pago=NEW.fecha) THEN
            RAISE EXCEPTION 'Pago de factura incompatible' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_factura';
        END IF;
        SELECT COALESCE(sum(monto),0) INTO pagado FROM gasto WHERE id_mantenimiento=m.id_mantenimiento AND estado='REGISTRADO' AND id_gasto<>NEW.id_gasto;
        IF NEW.monto<=0 OR pagado+NEW.monto>m.monto THEN
            RAISE EXCEPTION 'El pago supera el saldo del mantenimiento' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_saldo';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER gasto_mantenimiento_guard BEFORE INSERT OR UPDATE ON gasto FOR EACH ROW EXECUTE FUNCTION proteger_pago_mantenimiento();

CREATE FUNCTION reflejar_pago_mantenimiento() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m mantenimiento%ROWTYPE;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT * INTO m FROM mantenimiento WHERE id_factura_proveedor=NEW.id_factura_proveedor;
    IF NOT FOUND THEN RETURN NEW; END IF;
    IF TG_OP='INSERT' AND NEW.estado='REGISTRADO' THEN
        INSERT INTO gasto(origen,id_mantenimiento,id_pago_proveedor,id_vehiculo,id_proveedor,fecha,monto,numero_comprobante,descripcion)
        VALUES('MANTENIMIENTO',m.id_mantenimiento,NEW.id_pago_proveedor,m.id_vehiculo,m.id_proveedor,NEW.fecha_pago,NEW.monto,NEW.numero_comprobante,'Pago de factura de mantenimiento');
    ELSIF NEW.estado='ANULADO' THEN
        UPDATE gasto SET estado='ANULADO',fecha_anulacion=NEW.fecha_anulacion,motivo_anulacion=NEW.motivo_anulacion
        WHERE id_pago_proveedor=NEW.id_pago_proveedor AND estado='REGISTRADO';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER pago_mantenimiento_reflejo AFTER INSERT OR UPDATE ON pago_proveedor FOR EACH ROW EXECUTE FUNCTION reflejar_pago_mantenimiento();

CREATE FUNCTION proteger_factura_mantenimiento() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f factura_proveedor%ROWTYPE;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='UPDATE' AND NEW.id_factura_proveedor IS DISTINCT FROM OLD.id_factura_proveedor THEN
        RAISE EXCEPTION 'La vía de pago no se cambia después de registrar' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_via';
    END IF;
    IF TG_OP='INSERT' AND NEW.id_factura_proveedor IS NOT NULL THEN
        SELECT * INTO f FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor FOR UPDATE;
        IF f.estado IS DISTINCT FROM 'REGISTRADA' OR f.id_proveedor IS DISTINCT FROM NEW.id_proveedor OR f.total<>NEW.monto THEN
            RAISE EXCEPTION 'La factura debe corresponder al proveedor y al importe completo del taller' USING ERRCODE='23514',CONSTRAINT='mantenimiento_factura_datos';
        END IF;
        IF EXISTS(SELECT 1 FROM pago_proveedor WHERE id_factura_proveedor=f.id_factura_proveedor AND estado='REGISTRADO' AND fecha_pago<NEW.fecha_inicio::date) THEN
            RAISE EXCEPTION 'La factura tiene pagos anteriores al trabajo' USING ERRCODE='23514',CONSTRAINT='mantenimiento_factura_datos';
        END IF;
    END IF;
    IF NEW.estado='ANULADO' AND (EXISTS(SELECT 1 FROM gasto WHERE id_mantenimiento=NEW.id_mantenimiento AND estado='REGISTRADO')
        OR EXISTS(SELECT 1 FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor AND estado<>'ANULADA')) THEN
        RAISE EXCEPTION 'Anule primero los pagos y la factura asociados' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pagado';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER mantenimiento_factura_guard BEFORE INSERT OR UPDATE ON mantenimiento FOR EACH ROW EXECUTE FUNCTION proteger_factura_mantenimiento();

CREATE FUNCTION importar_pagos_mantenimiento() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO gasto(origen,id_mantenimiento,id_pago_proveedor,id_vehiculo,id_proveedor,fecha,monto,numero_comprobante,descripcion)
    SELECT 'MANTENIMIENTO',NEW.id_mantenimiento,p.id_pago_proveedor,NEW.id_vehiculo,NEW.id_proveedor,p.fecha_pago,p.monto,p.numero_comprobante,'Pago de factura de mantenimiento'
    FROM pago_proveedor p WHERE p.id_factura_proveedor=NEW.id_factura_proveedor AND p.estado='REGISTRADO';
    RETURN NEW;
END;
$$;
CREATE TRIGGER mantenimiento_pagos_iniciales AFTER INSERT ON mantenimiento FOR EACH ROW EXECUTE FUNCTION importar_pagos_mantenimiento();

INSERT INTO permiso(codigo,modulo,accion,exclusivo_jefe) VALUES ('mantenimientos.pagar','mantenimientos','pagar',false);
INSERT INTO rol_permiso(id_rol,id_permiso) SELECT r.id_rol,p.id_permiso FROM rol r CROSS JOIN permiso p
WHERE r.codigo IN ('JEFE','OPERADOR') AND p.codigo='mantenimientos.pagar';

-- Edición de mantenimientos y pago inmediato (030).
SELECT pg_advisory_xact_lock(72631,1);
ALTER TABLE viaje_historial ALTER COLUMN motivo DROP NOT NULL;
ALTER TABLE mantenimiento ADD COLUMN version INTEGER NOT NULL DEFAULT 1 CHECK(version>0),
    ADD COLUMN pago_directo_automatico BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE detalle_mantenimiento ADD COLUMN vigente BOOLEAN NOT NULL DEFAULT true;
CREATE TABLE mantenimiento_historial (
    id_historial BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_mantenimiento INTEGER NOT NULL REFERENCES mantenimiento,
    id_actor INTEGER NOT NULL REFERENCES usuario,
    fecha TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    version_anterior INTEGER NOT NULL,
    version_nueva INTEGER NOT NULL,
    anterior JSONB NOT NULL,
    posterior JSONB NOT NULL,
    UNIQUE(id_mantenimiento,version_nueva)
);
CREATE FUNCTION versionar_mantenimiento() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.version := OLD.version+1;
    RETURN NEW;
END;
$$;
CREATE TRIGGER mantenimiento_version BEFORE UPDATE ON mantenimiento FOR EACH ROW EXECUTE FUNCTION versionar_mantenimiento();
INSERT INTO permiso(codigo,modulo,accion,exclusivo_jefe) VALUES
    ('mantenimientos.editar','mantenimientos','editar',false),
    ('mantenimientos.historial','mantenimientos','historial',false);
INSERT INTO rol_permiso(id_rol,id_permiso) SELECT r.id_rol,p.id_permiso FROM rol r CROSS JOIN permiso p
WHERE r.codigo IN ('JEFE','OPERADOR') AND p.codigo IN ('mantenimientos.editar','mantenimientos.historial');

-- Provincias y ciudades (031).
CREATE TABLE provincia (
    id_provincia SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL CHECK (btrim(nombre) <> ''),
    estado BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE UNIQUE INDEX uq_provincia_nombre ON provincia (lower(btrim(nombre)));
CREATE TABLE ciudad (
    id_ciudad SERIAL PRIMARY KEY,
    id_provincia INTEGER NOT NULL REFERENCES provincia(id_provincia) ON DELETE RESTRICT,
    nombre VARCHAR(100) NOT NULL CHECK (btrim(nombre) <> ''),
    estado BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE UNIQUE INDEX uq_ciudad_provincia_nombre ON ciudad (id_provincia, lower(btrim(nombre)));
ALTER TABLE gasolinera ADD COLUMN id_ciudad INTEGER REFERENCES ciudad(id_ciudad) ON DELETE RESTRICT;
ALTER TABLE terminal ADD COLUMN id_ciudad INTEGER REFERENCES ciudad(id_ciudad) ON DELETE RESTRICT;
CREATE INDEX idx_gasolinera_ciudad ON gasolinera(id_ciudad);
CREATE INDEX idx_terminal_ciudad ON terminal(id_ciudad);

-- Marcas y modelos normalizados (032).
CREATE TABLE marca (
 id_marca SERIAL PRIMARY KEY,
 ambito VARCHAR(10) NOT NULL CHECK (ambito IN ('VEHICULO','PRODUCTO')),
 nombre VARCHAR(100) NOT NULL CHECK (btrim(nombre) <> ''),
 estado BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE UNIQUE INDEX uq_marca_ambito_nombre ON marca(ambito, lower(regexp_replace(btrim(nombre), '\s+', ' ', 'g')));
CREATE TABLE modelo (
 id_modelo SERIAL PRIMARY KEY,
 id_marca INTEGER NOT NULL REFERENCES marca(id_marca) ON DELETE RESTRICT,
 nombre VARCHAR(100) NOT NULL CHECK (btrim(nombre) <> ''),
 estado BOOLEAN NOT NULL DEFAULT TRUE,
 UNIQUE(id_modelo,id_marca)
);
CREATE UNIQUE INDEX uq_modelo_marca_nombre ON modelo(id_marca, lower(regexp_replace(btrim(nombre), '\s+', ' ', 'g')));
ALTER TABLE vehiculo RENAME COLUMN marca TO marca_anterior;
ALTER TABLE vehiculo RENAME COLUMN modelo TO modelo_anterior;
ALTER TABLE vehiculo ADD COLUMN id_marca INTEGER REFERENCES marca(id_marca) ON DELETE RESTRICT;
ALTER TABLE vehiculo ADD COLUMN id_modelo INTEGER REFERENCES modelo(id_modelo) ON DELETE RESTRICT;
ALTER TABLE vehiculo ADD CONSTRAINT vehiculo_modelo_marca_fk FOREIGN KEY(id_modelo,id_marca) REFERENCES modelo(id_modelo,id_marca) ON DELETE RESTRICT;
ALTER TABLE vehiculo ADD CONSTRAINT vehiculo_modelo_requiere_marca CHECK(id_modelo IS NULL OR id_marca IS NOT NULL);
INSERT INTO marca(ambito,nombre)
 SELECT 'VEHICULO', min(regexp_replace(btrim(marca_anterior), '\s+', ' ', 'g')) FROM vehiculo
 WHERE nullif(btrim(marca_anterior),'') IS NOT NULL
 GROUP BY lower(regexp_replace(btrim(marca_anterior), '\s+', ' ', 'g'));
UPDATE vehiculo t SET id_marca=m.id_marca FROM marca m WHERE m.ambito='VEHICULO' AND lower(m.nombre)=lower(regexp_replace(btrim(t.marca_anterior), '\s+', ' ', 'g'));
INSERT INTO modelo(id_marca,nombre)
 SELECT id_marca,min(regexp_replace(btrim(modelo_anterior), '\s+', ' ', 'g')) FROM vehiculo
 WHERE id_marca IS NOT NULL AND nullif(btrim(modelo_anterior),'') IS NOT NULL
 GROUP BY id_marca,lower(regexp_replace(btrim(modelo_anterior), '\s+', ' ', 'g'));
UPDATE vehiculo t SET id_modelo=m.id_modelo FROM modelo m WHERE m.id_marca=t.id_marca AND lower(m.nombre)=lower(regexp_replace(btrim(t.modelo_anterior), '\s+', ' ', 'g'));
CREATE INDEX idx_vehiculo_marca ON vehiculo(id_marca);
CREATE INDEX idx_vehiculo_modelo ON vehiculo(id_modelo);
ALTER TABLE producto RENAME COLUMN marca TO marca_anterior;
ALTER TABLE producto RENAME COLUMN modelo TO modelo_anterior;
ALTER TABLE producto ADD COLUMN id_marca INTEGER REFERENCES marca(id_marca) ON DELETE RESTRICT;
ALTER TABLE producto ADD COLUMN id_modelo INTEGER REFERENCES modelo(id_modelo) ON DELETE RESTRICT;
ALTER TABLE producto ADD CONSTRAINT producto_modelo_marca_fk FOREIGN KEY(id_modelo,id_marca) REFERENCES modelo(id_modelo,id_marca) ON DELETE RESTRICT;
ALTER TABLE producto ADD CONSTRAINT producto_modelo_requiere_marca CHECK(id_modelo IS NULL OR id_marca IS NOT NULL);
INSERT INTO marca(ambito,nombre)
 SELECT 'PRODUCTO', min(regexp_replace(btrim(marca_anterior), '\s+', ' ', 'g')) FROM producto
 WHERE nullif(btrim(marca_anterior),'') IS NOT NULL
 GROUP BY lower(regexp_replace(btrim(marca_anterior), '\s+', ' ', 'g'));
UPDATE producto t SET id_marca=m.id_marca FROM marca m WHERE m.ambito='PRODUCTO' AND lower(m.nombre)=lower(regexp_replace(btrim(t.marca_anterior), '\s+', ' ', 'g'));
INSERT INTO modelo(id_marca,nombre)
 SELECT id_marca,min(regexp_replace(btrim(modelo_anterior), '\s+', ' ', 'g')) FROM producto
 WHERE id_marca IS NOT NULL AND nullif(btrim(modelo_anterior),'') IS NOT NULL
 GROUP BY id_marca,lower(regexp_replace(btrim(modelo_anterior), '\s+', ' ', 'g'));
UPDATE producto t SET id_modelo=m.id_modelo FROM modelo m WHERE m.id_marca=t.id_marca AND lower(m.nombre)=lower(regexp_replace(btrim(t.modelo_anterior), '\s+', ' ', 'g'));
CREATE INDEX idx_producto_marca ON producto(id_marca);
CREATE INDEX idx_producto_modelo ON producto(id_modelo);
CREATE FUNCTION validar_marca_modelo_referencia() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ambito_esperado text; marca_actual marca%ROWTYPE; modelo_actual modelo%ROWTYPE; cambio boolean;
BEGIN
 ambito_esperado := CASE TG_TABLE_NAME WHEN 'vehiculo' THEN 'VEHICULO' ELSE 'PRODUCTO' END;
 cambio := TG_OP = 'INSERT';
 IF TG_OP = 'UPDATE' THEN cambio := NEW.id_marca IS DISTINCT FROM OLD.id_marca OR NEW.id_modelo IS DISTINCT FROM OLD.id_modelo; END IF;
 IF NEW.id_marca IS NOT NULL THEN
  SELECT * INTO marca_actual FROM marca WHERE id_marca=NEW.id_marca FOR SHARE;
  IF NOT FOUND OR marca_actual.ambito <> ambito_esperado THEN RAISE EXCEPTION 'La marca no corresponde al tipo de registro' USING ERRCODE='23514',CONSTRAINT='marca_modelo_referencia'; END IF;
  IF cambio AND NOT marca_actual.estado THEN RAISE EXCEPTION 'La marca seleccionada está inactiva' USING ERRCODE='23514',CONSTRAINT='marca_modelo_referencia'; END IF;
 END IF;
 IF NEW.id_modelo IS NOT NULL THEN
  SELECT * INTO modelo_actual FROM modelo WHERE id_modelo=NEW.id_modelo FOR SHARE;
  IF NOT FOUND OR modelo_actual.id_marca IS DISTINCT FROM NEW.id_marca THEN RAISE EXCEPTION 'El modelo no pertenece a la marca seleccionada' USING ERRCODE='23514',CONSTRAINT='marca_modelo_referencia'; END IF;
  IF cambio AND NOT modelo_actual.estado THEN RAISE EXCEPTION 'El modelo seleccionado está inactivo' USING ERRCODE='23514',CONSTRAINT='marca_modelo_referencia'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER vehiculo_marca_modelo BEFORE INSERT OR UPDATE ON vehiculo FOR EACH ROW EXECUTE FUNCTION validar_marca_modelo_referencia();
CREATE TRIGGER producto_marca_modelo BEFORE INSERT OR UPDATE ON producto FOR EACH ROW EXECUTE FUNCTION validar_marca_modelo_referencia();

-- Remuneraciones automáticas y período laboral (034).
ALTER TABLE chofer ADD COLUMN fecha_inicio_trabajo DATE;
ALTER TABLE chofer ADD COLUMN fecha_fin_trabajo DATE;
ALTER TABLE chofer ADD CONSTRAINT remuneracion_periodo_trabajo CHECK (
    fecha_fin_trabajo IS NULL OR (fecha_inicio_trabajo IS NOT NULL AND fecha_fin_trabajo >= fecha_inicio_trabajo)
);
CREATE OR REPLACE FUNCTION recalcular_remuneracion(p_chofer INTEGER, p_fecha DATE) RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE r remuneracion_chofer%ROWTYPE;
        c configuracion_remuneracion%ROWTYPE;
        modalidad TEXT;
        feriado_id INTEGER;
        trabajado BOOLEAN;
        domingo BOOLEAN;
        base NUMERIC(12,2);
        adicional NUMERIC(12,2);
        inicio DATE;
        fin DATE;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT tipo_remuneracion,fecha_inicio_trabajo,fecha_fin_trabajo INTO modalidad,inicio,fin FROM chofer WHERE id_chofer=p_chofer FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El chofer no existe' USING ERRCODE='23514', CONSTRAINT='remuneracion_chofer_invalido';
    END IF;
    SELECT * INTO r FROM remuneracion_chofer WHERE id_chofer=p_chofer AND fecha=p_fecha FOR UPDATE;
    IF FOUND THEN
        SELECT * INTO c FROM configuracion_remuneracion WHERE id_configuracion_remuneracion=r.id_configuracion_remuneracion FOR SHARE;
        modalidad := r.tipo_remuneracion_aplicado;
        feriado_id := r.id_feriado;
    ELSE
        SELECT * INTO c FROM configuracion_remuneracion
            WHERE fecha_inicio<=p_fecha AND (fecha_fin IS NULL OR fecha_fin>=p_fecha) FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'No existe configuración de remuneración vigente para %',p_fecha
                USING ERRCODE='23514', CONSTRAINT='remuneracion_sin_configuracion';
        END IF;
        SELECT id_feriado INTO feriado_id FROM feriado WHERE fecha=p_fecha;
    END IF;
    domingo := EXTRACT(DOW FROM p_fecha)=0;
    trabajado := EXISTS (SELECT 1 FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND estado='REGISTRADO');
    base := CASE WHEN trabajado OR (modalidad='DIARIO_FIJO' AND NOT domingo) THEN c.importe_diario ELSE 0 END;
    adicional := CASE WHEN trabajado AND (domingo OR feriado_id IS NOT NULL) THEN c.adicional_dia_especial ELSE 0 END;
    IF inicio IS NOT NULL AND (p_fecha < inicio OR (fin IS NOT NULL AND p_fecha > fin)) THEN
        base := 0;
        adicional := 0;
    END IF;
    IF r.id_remuneracion_chofer IS NULL THEN
        INSERT INTO remuneracion_chofer(id_chofer,id_configuracion_remuneracion,id_feriado,fecha,
            tipo_remuneracion_aplicado,trabajo_realizado,es_domingo,importe_base,importe_adicional,total)
        VALUES(p_chofer,c.id_configuracion_remuneracion,feriado_id,p_fecha,modalidad,trabajado,domingo,base,adicional,base+adicional)
        RETURNING * INTO r;
    ELSE
        UPDATE remuneracion_chofer SET trabajo_realizado=trabajado,importe_base=base,importe_adicional=adicional,total=base+adicional
            WHERE id_remuneracion_chofer=r.id_remuneracion_chofer RETURNING * INTO r;
    END IF;
    -- Los costos son asignaciones del total diario, no pagos adicionales.
    DELETE FROM costo_viaje cv USING viaje v WHERE cv.id_viaje=v.id_viaje
        AND cv.id_remuneracion_chofer=r.id_remuneracion_chofer AND v.estado='ANULADO';
    INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion,id_remuneracion_chofer)
    SELECT id_viaje,'CHOFER',
        (div(r.total*100,n) + CASE WHEN posicion<=mod(r.total*100,n) THEN 1 ELSE 0 END)/100,
        'Asignación de la remuneración diaria',r.id_remuneracion_chofer
    FROM (SELECT id_viaje,COUNT(*) OVER () AS n,ROW_NUMBER() OVER (ORDER BY id_viaje) AS posicion
        FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND estado='REGISTRADO') viajes
    ON CONFLICT (id_viaje,id_remuneracion_chofer) DO UPDATE SET valor=EXCLUDED.valor;
    RETURN r.id_remuneracion_chofer;
END;
$$;

-- Conservar registros e importes históricos configurados; recalcular al corregir el período laboral.
CREATE FUNCTION recalcular_periodo_laboral() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE dia DATE;
BEGIN
    IF NEW.fecha_inicio_trabajo IS DISTINCT FROM OLD.fecha_inicio_trabajo OR NEW.fecha_fin_trabajo IS DISTINCT FROM OLD.fecha_fin_trabajo THEN
        FOR dia IN SELECT fecha FROM remuneracion_chofer WHERE id_chofer=NEW.id_chofer ORDER BY fecha LOOP
            PERFORM recalcular_remuneracion(NEW.id_chofer,dia);
        END LOOP;
    END IF;
    RETURN NEW;
END; $$;
CREATE TRIGGER chofer_periodo_laboral AFTER UPDATE OF fecha_inicio_trabajo,fecha_fin_trabajo ON chofer
FOR EACH ROW EXECUTE FUNCTION recalcular_periodo_laboral();

CREATE TABLE liquidacion_estado_historial (
    id_historial BIGSERIAL PRIMARY KEY,
    id_liquidacion INTEGER NOT NULL REFERENCES liquidacion(id_liquidacion) ON DELETE CASCADE,
    estado_anterior VARCHAR(20) NOT NULL,
    estado_nuevo VARCHAR(20) NOT NULL,
    fecha TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    id_usuario INTEGER REFERENCES usuario(id_usuario),
    version INTEGER NOT NULL,
    UNIQUE(id_liquidacion, version)
);

-- Retenciones y recargos (037).
-- Conserva los importes históricos. La nueva regla se aplica al guardar borradores.
ALTER TABLE liquidacion ADD COLUMN recargos jsonb NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN tasa_retencion numeric(4,2) NOT NULL DEFAULT 0;
ALTER TABLE liquidacion ADD CONSTRAINT liquidacion_recargos_lista CHECK(jsonb_typeof(recargos)='array'),
    ADD CONSTRAINT liquidacion_tasa_retencion CHECK(tasa_retencion IN (0,0.01));

-- Evolución: fecha única de viajes y mantenimientos.
-- Fecha única para viajes y trabajos de mantenimiento.
SELECT pg_advisory_xact_lock(72631,1);
DROP TRIGGER IF EXISTS viaje_disponibilidad ON viaje;
DROP TRIGGER IF EXISTS mantenimiento_disponibilidad ON mantenimiento;
DROP FUNCTION IF EXISTS validar_disponibilidad_vehiculo();
ALTER TABLE viaje DROP CONSTRAINT IF EXISTS viaje_horario,
    DROP CONSTRAINT IF EXISTS horario_viaje_vehiculo,
    DROP CONSTRAINT IF EXISTS horario_viaje_chofer;
ALTER TABLE mantenimiento DROP CONSTRAINT IF EXISTS horario_mantenimiento;
-- Al retirar fecha_fin también se elimina su CHECK de orden cronológico.
ALTER TABLE viaje DROP COLUMN fecha_fin;
ALTER TABLE mantenimiento DROP COLUMN fecha_fin;
ALTER TABLE viaje ALTER COLUMN fecha_inicio TYPE DATE USING fecha_inicio::date;
ALTER TABLE mantenimiento ALTER COLUMN fecha_inicio TYPE DATE USING fecha_inicio::date;

CREATE OR REPLACE FUNCTION kilometraje_vehiculo(p_vehiculo INTEGER, p_hasta TIMESTAMP)
RETURNS NUMERIC LANGUAGE sql STABLE AS $$
    SELECT CASE WHEN v.fecha_inicio_control_km IS NULL OR p_hasta::date<v.fecha_inicio_control_km::date THEN NULL
        ELSE v.kilometraje_base + COALESCE((SELECT SUM(t.kilometros)
            FROM viaje j JOIN tramo_viaje t USING(id_viaje)
            WHERE j.id_vehiculo=v.id_vehiculo AND j.estado='REGISTRADO'
                AND j.fecha_inicio>=v.fecha_inicio_control_km::date AND j.fecha_inicio<=p_hasta::date),0) END
    FROM vehiculo v WHERE v.id_vehiculo=p_vehiculo;
$$;

CREATE OR REPLACE FUNCTION validar_referencia_kilometraje() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='UPDATE' AND (NEW.kilometraje_base IS DISTINCT FROM OLD.kilometraje_base
        OR NEW.fecha_inicio_control_km IS DISTINCT FROM OLD.fecha_inicio_control_km) THEN
        IF EXISTS(SELECT 1 FROM mantenimiento m JOIN cumplimiento_plan_mantenimiento c USING(id_mantenimiento)
            WHERE m.id_vehiculo=OLD.id_vehiculo) THEN
            RAISE EXCEPTION 'El vehículo tiene cumplimientos: no se puede cambiar el origen de su kilometraje'
                USING ERRCODE='23514', CONSTRAINT='seguimiento_base_historial';
        END IF;
        IF EXISTS(SELECT 1 FROM plan_mantenimiento_vehiculo WHERE id_vehiculo=OLD.id_vehiculo
            AND kilometraje_referencia_inicial>NEW.kilometraje_base) THEN
            RAISE EXCEPTION 'El kilometraje base dejaría referencias de planes fuera de su escala'
                USING ERRCODE='23514', CONSTRAINT='seguimiento_referencia_inicial';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION validar_cumplimiento_mantenimiento() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m mantenimiento%ROWTYPE; p plan_mantenimiento_vehiculo%ROWTYPE; km NUMERIC;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT * INTO m FROM mantenimiento WHERE id_mantenimiento=NEW.id_mantenimiento FOR SHARE;
    SELECT * INTO p FROM plan_mantenimiento_vehiculo
        WHERE id_plan_mantenimiento_vehiculo=NEW.id_plan_mantenimiento_vehiculo FOR SHARE;
    IF m.id_mantenimiento IS NULL OR p.id_plan_mantenimiento_vehiculo IS NULL THEN
        RAISE EXCEPTION 'Mantenimiento o plan inexistente'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_referencia_invalida';
    END IF;
    IF TG_OP='INSERT' OR NEW.id_mantenimiento<>OLD.id_mantenimiento
        OR NEW.id_plan_mantenimiento_vehiculo<>OLD.id_plan_mantenimiento_vehiculo THEN
        IF m.estado<>'REGISTRADO' OR m.clase<>'PREVENTIVO' OR NOT p.estado OR m.id_vehiculo<>p.id_vehiculo THEN
            RAISE EXCEPTION 'El cumplimiento requiere un mantenimiento preventivo registrado y un plan activo del mismo vehículo'
                USING ERRCODE='23514', CONSTRAINT='seguimiento_cumplimiento_invalido';
        END IF;
    END IF;
    km := kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio);
    IF km IS NULL THEN
        RAISE EXCEPTION 'Configure el kilometraje base y un inicio de control anterior al mantenimiento'
            USING ERRCODE='23514', CONSTRAINT='seguimiento_sin_control';
    END IF;
    NEW.kilometraje_aplicado := km;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION reconciliar_cumplimientos_viaje() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE vehiculos INTEGER[]; control TIMESTAMP;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_TABLE_NAME='viaje' THEN
        IF TG_OP='DELETE' THEN vehiculos := ARRAY[OLD.id_vehiculo];
        ELSIF TG_OP='INSERT' THEN vehiculos := ARRAY[NEW.id_vehiculo];
        ELSE vehiculos := ARRAY[OLD.id_vehiculo,NEW.id_vehiculo]; END IF;
    ELSE
        IF TG_OP='INSERT' THEN
            SELECT ARRAY[id_vehiculo] INTO vehiculos FROM viaje WHERE id_viaje=NEW.id_viaje;
        ELSIF TG_OP='DELETE' THEN
            SELECT ARRAY[id_vehiculo] INTO vehiculos FROM viaje WHERE id_viaje=OLD.id_viaje;
        ELSE
            SELECT array_agg(DISTINCT id_vehiculo) INTO vehiculos FROM viaje WHERE id_viaje IN (OLD.id_viaje,NEW.id_viaje);
        END IF;
    END IF;
    UPDATE cumplimiento_plan_mantenimiento c SET kilometraje_aplicado=kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio)
    FROM mantenimiento m WHERE c.id_mantenimiento=m.id_mantenimiento AND m.id_vehiculo=ANY(vehiculos)
        AND m.estado='REGISTRADO'
        AND c.kilometraje_aplicado IS DISTINCT FROM kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio);
    RETURN NULL;
END;
$$;
-- La referencia de los cumplimientos pasa a incluir todos los viajes del día.
UPDATE cumplimiento_plan_mantenimiento c
SET kilometraje_aplicado=kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio)
FROM mantenimiento m WHERE m.id_mantenimiento=c.id_mantenimiento AND m.estado='REGISTRADO'
AND kilometraje_vehiculo(m.id_vehiculo,m.fecha_inicio) IS NOT NULL;

-- Empresas y facturación agrupada (041).
CREATE TABLE empresa (
    id_empresa SERIAL PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL CHECK (btrim(nombre) <> ''),
    ruc VARCHAR(20) UNIQUE,
    estado BOOLEAN NOT NULL DEFAULT TRUE
);
ALTER TABLE gasolinera ADD COLUMN id_empresa INTEGER REFERENCES empresa(id_empresa);
-- Agrupar exclusivamente por RUC conocido. El nombre inicial debe revisarse como razón social.
INSERT INTO empresa(nombre,ruc)
SELECT min(nombre), btrim(ruc) FROM gasolinera WHERE NULLIF(btrim(ruc),'') IS NOT NULL GROUP BY btrim(ruc);
UPDATE gasolinera g SET id_empresa=e.id_empresa FROM empresa e WHERE btrim(g.ruc)=e.ruc;
DO $$ DECLARE g record; empresa_id integer; BEGIN
    FOR g IN SELECT id_gasolinera,nombre FROM gasolinera WHERE id_empresa IS NULL LOOP
        INSERT INTO empresa(nombre) VALUES(g.nombre) RETURNING id_empresa INTO empresa_id;
        UPDATE gasolinera SET id_empresa=empresa_id WHERE id_gasolinera=g.id_gasolinera;
    END LOOP;
END $$;
CREATE INDEX gasolinera_empresa_idx ON gasolinera(id_empresa);

ALTER TABLE factura ADD COLUMN id_empresa INTEGER REFERENCES empresa(id_empresa);
-- Desactivar solo el guard durante la transformación estructural de documentos existentes.
ALTER TABLE factura DISABLE TRIGGER factura_cliente_guard;
UPDATE factura f SET id_empresa=g.id_empresa FROM liquidacion l JOIN gasolinera g USING(id_gasolinera)
WHERE l.id_liquidacion=f.id_liquidacion;
ALTER TABLE factura ALTER COLUMN id_empresa SET NOT NULL;
CREATE TABLE factura_liquidacion (
    id_factura INTEGER NOT NULL REFERENCES factura(id_factura),
    id_liquidacion INTEGER NOT NULL REFERENCES liquidacion(id_liquidacion),
    vigente BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY(id_factura,id_liquidacion)
);
INSERT INTO factura_liquidacion SELECT id_factura,id_liquidacion,estado<>'ANULADA' FROM factura;
DROP INDEX factura_liquidacion_vigente;
ALTER TABLE factura DROP COLUMN id_liquidacion;
CREATE UNIQUE INDEX factura_liquidacion_vigente ON factura_liquidacion(id_liquidacion) WHERE vigente;
CREATE INDEX factura_empresa_idx ON factura(id_empresa);

CREATE OR REPLACE FUNCTION proteger_factura_cliente() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Las facturas se anulan, no se eliminan' USING ERRCODE='23514', CONSTRAINT='factura_cliente_historial';
    END IF;
    IF TG_OP='INSERT' THEN
        IF NEW.estado<>'REGISTRADA' OR NEW.fecha_anulacion IS NOT NULL OR NEW.motivo_anulacion IS NOT NULL
           OR NEW.id_usuario_anulacion IS NOT NULL OR NOT EXISTS(SELECT 1 FROM empresa WHERE id_empresa=NEW.id_empresa AND estado) THEN
            RAISE EXCEPTION 'Empresa o estado inválido' USING ERRCODE='23514',CONSTRAINT='factura_cliente_empresa';
        END IF;
    ELSE
        IF OLD.estado<>'REGISTRADA' OR NEW.estado<>'ANULADA' OR NEW.fecha_anulacion IS NULL OR NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL
            OR (to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) IS DISTINCT FROM
               (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) THEN
            RAISE EXCEPTION 'La factura solo admite anulación con motivo' USING ERRCODE='23514', CONSTRAINT='factura_cliente_historial';
        END IF;
        IF EXISTS(SELECT 1 FROM pago WHERE id_factura=OLD.id_factura AND estado='REGISTRADO') THEN
            RAISE EXCEPTION 'La factura tiene cobros vigentes' USING ERRCODE='23514', CONSTRAINT='factura_cliente_cobros';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
ALTER TABLE factura ENABLE TRIGGER factura_cliente_guard;

CREATE FUNCTION proteger_factura_liquidacion() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f factura%ROWTYPE; l liquidacion%ROWTYPE; empresa_id integer;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Las asociaciones se conservan' USING ERRCODE='23514',CONSTRAINT='factura_cliente_historial';
    END IF;
    SELECT * INTO f FROM factura WHERE id_factura=NEW.id_factura FOR UPDATE;
    IF TG_OP='UPDATE' THEN
        IF OLD.id_factura<>NEW.id_factura OR OLD.id_liquidacion<>NEW.id_liquidacion OR NOT OLD.vigente
            OR NEW.vigente OR f.estado<>'ANULADA' THEN
            RAISE EXCEPTION 'Asociación inmutable' USING ERRCODE='23514',CONSTRAINT='factura_cliente_historial';
        END IF;
    ELSE
        SELECT * INTO l FROM liquidacion WHERE id_liquidacion=NEW.id_liquidacion FOR UPDATE;
        SELECT id_empresa INTO empresa_id FROM gasolinera WHERE id_gasolinera=l.id_gasolinera FOR SHARE;
        IF f.estado IS DISTINCT FROM 'REGISTRADA' OR l.estado IS DISTINCT FROM 'CONFIRMADA'
           OR empresa_id IS DISTINCT FROM f.id_empresa OR NOT NEW.vigente THEN
            RAISE EXCEPTION 'Las liquidaciones deben estar confirmadas y pertenecer a la empresa' USING ERRCODE='23514',CONSTRAINT='factura_cliente_liquidacion';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER factura_liquidacion_guard BEFORE INSERT OR UPDATE OR DELETE ON factura_liquidacion
FOR EACH ROW EXECUTE FUNCTION proteger_factura_liquidacion();

CREATE FUNCTION liberar_liquidaciones_factura() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE factura_liquidacion SET vigente=false WHERE id_factura=NEW.id_factura AND vigente;
    RETURN NEW;
END;
$$;
CREATE TRIGGER factura_anulada_liquidaciones AFTER UPDATE OF estado ON factura
FOR EACH ROW WHEN (NEW.estado='ANULADA') EXECUTE FUNCTION liberar_liquidaciones_factura();

-- La cabecera y sus asociaciones se insertan en una sola transacción.
CREATE FUNCTION validar_totales_factura_empresa() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f factura%ROWTYPE; t record;
BEGIN
    SELECT * INTO f FROM factura WHERE id_factura=NEW.id_factura;
    SELECT count(*) cantidad,sum(l.valor_transporte+l.recargo) subtotal,sum(l.retencion) retencion,sum(l.total_liquidacion) neto
    INTO t FROM factura_liquidacion fl JOIN liquidacion l USING(id_liquidacion) WHERE fl.id_factura=f.id_factura;
    IF t.cantidad=0 OR (f.subtotal,f.retencion,f.valor_neto) IS DISTINCT FROM (t.subtotal,t.retencion,t.neto) THEN
        RAISE EXCEPTION 'Importes inconsistentes con las liquidaciones' USING ERRCODE='23514',CONSTRAINT='factura_cliente_liquidacion';
    END IF;
    RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER factura_totales_empresa AFTER INSERT ON factura
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validar_totales_factura_empresa();
CREATE CONSTRAINT TRIGGER factura_liquidaciones_totales AFTER INSERT ON factura_liquidacion
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validar_totales_factura_empresa();

CREATE FUNCTION proteger_empresa_gasolinera() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF NEW.id_empresa IS DISTINCT FROM OLD.id_empresa AND EXISTS(
        SELECT 1 FROM liquidacion l JOIN factura_liquidacion fl USING(id_liquidacion) WHERE l.id_gasolinera=OLD.id_gasolinera
    ) THEN
        RAISE EXCEPTION 'No se puede cambiar la empresa de una gasolinera ya facturada' USING ERRCODE='23514',CONSTRAINT='gasolinera_empresa_facturada';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER gasolinera_empresa_guard BEFORE UPDATE OF id_empresa ON gasolinera
FOR EACH ROW EXECUTE FUNCTION proteger_empresa_gasolinera();
CREATE OR REPLACE FUNCTION proteger_liquidacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN
        IF NEW.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Una liquidación debe crearse en borrador' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='DELETE' THEN
        IF OLD.estado<>'BORRADOR' THEN
            RAISE EXCEPTION 'Solo se eliminan borradores' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
        RETURN OLD;
    END IF;
    IF OLD.estado='ANULADA' OR
        (NEW.estado<>OLD.estado AND NOT (
            (OLD.estado='BORRADOR' AND NEW.estado='PREPARADA') OR
            (OLD.estado='PREPARADA' AND NEW.estado IN ('BORRADOR','CONFIRMADA','ANULADA')) OR
            (OLD.estado='CONFIRMADA' AND NEW.estado='ANULADA'))) THEN
        RAISE EXCEPTION 'Transición de liquidación no permitida' USING ERRCODE='23514',CONSTRAINT='liquidacion_transicion';
    END IF;
    IF NEW.estado<>OLD.estado AND NEW.version<>OLD.version+1 THEN
        RAISE EXCEPTION 'La transición debe incrementar la versión' USING ERRCODE='23514',CONSTRAINT='liquidacion_version';
    END IF;
    IF OLD.estado<>'BORRADOR' AND NEW.estado=OLD.estado AND NEW.version<>OLD.version THEN
        RAISE EXCEPTION 'La versión solo cambia al transicionar' USING ERRCODE='23514',CONSTRAINT='liquidacion_version';
    END IF;
    IF OLD.estado='PREPARADA' AND NEW.estado='BORRADOR' THEN
        IF (to_jsonb(NEW)-ARRAY['estado','fecha_envio','version']) IS DISTINCT FROM
           (to_jsonb(OLD)-ARRAY['estado','fecha_envio','version']) THEN
            RAISE EXCEPTION 'La reapertura solo cambia el estado y la fecha de preparación' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
        END IF;
    END IF;
    IF OLD.estado<>'BORRADOR' AND NEW.estado<>'BORRADOR' AND
        ((to_jsonb(NEW)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion','version'])
        IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['estado','fecha_confirmacion','fecha_anulacion','motivo_anulacion','version'])
        OR (OLD.fecha_confirmacion IS NOT NULL AND NEW.fecha_confirmacion IS DISTINCT FROM OLD.fecha_confirmacion)) THEN
        RAISE EXCEPTION 'Una liquidación preparada conserva sus datos e importes' USING ERRCODE='23514',CONSTRAINT='liquidacion_historial';
    END IF;
    IF NEW.estado='ANULADA' AND EXISTS(SELECT 1 FROM factura_liquidacion WHERE id_liquidacion=OLD.id_liquidacion AND vigente) THEN
        RAISE EXCEPTION 'No se puede anular una liquidación con factura asociada' USING ERRCODE='23514',CONSTRAINT='liquidacion_facturada';
    END IF;
    IF NEW.estado<>'ANULADA' AND EXISTS (
        SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
        JOIN viaje v USING(id_viaje)
        WHERE dl.id_liquidacion=NEW.id_liquidacion AND (v.estado<>'REGISTRADO'
            OR d.id_gasolinera<>NEW.id_gasolinera OR v.fecha_inicio::date NOT BETWEEN NEW.periodo_inicio AND NEW.periodo_fin)
    ) THEN
        RAISE EXCEPTION 'Las entregas no corresponden a la gasolinera o período de la liquidación'
            USING ERRCODE='23514',CONSTRAINT='liquidacion_entrega';
    END IF;
    IF NEW.estado='PREPARADA' AND OLD.estado='BORRADOR' THEN
        IF NOT EXISTS (SELECT 1 FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR EXISTS (SELECT 1 FROM detalle_liquidacion dl JOIN detalle_viaje d USING(id_detalle_viaje)
                WHERE dl.id_liquidacion=NEW.id_liquidacion AND
                (dl.galones,dl.tarifa_aplicada,dl.valor_transporte) IS DISTINCT FROM (d.galones,d.tarifa_aplicada,d.valor_transporte))
            OR NEW.total_galones<>(SELECT sum(galones) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.valor_transporte<>(SELECT sum(valor_transporte) FROM detalle_liquidacion WHERE id_liquidacion=NEW.id_liquidacion)
            OR NEW.total_liquidacion<>NEW.valor_transporte-NEW.retencion+NEW.recargo THEN
            RAISE EXCEPTION 'Revise las entregas y los totales antes de preparar la liquidación'
                USING ERRCODE='23514',CONSTRAINT='liquidacion_totales';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- Documentos históricos (042).
-- Documentos históricos: saldos previos sin movimientos de caja ficticios.
ALTER TABLE factura
 ADD COLUMN historico boolean NOT NULL DEFAULT false,
 ADD COLUMN importe_pagado_previo numeric(14,2) NOT NULL DEFAULT 0,
 ADD COLUMN fecha_corte date,
 ADD COLUMN archivo_origen text,
 ADD COLUMN hoja_origen text,
 ADD COLUMN fila_origen integer,
 ADD COLUMN huella_origen varchar(64),
 ADD CONSTRAINT factura_origen_historico CHECK (
   (NOT historico AND importe_pagado_previo=0 AND fecha_corte IS NULL AND archivo_origen IS NULL AND hoja_origen IS NULL AND fila_origen IS NULL AND huella_origen IS NULL)
   OR (historico AND fecha_corte IS NOT NULL AND (importe_pagado_previo=0 OR fecha_emision<fecha_corte)
       AND NULLIF(btrim(archivo_origen),'') IS NOT NULL AND NULLIF(btrim(hoja_origen),'') IS NOT NULL
       AND fila_origen>0 AND fila_origen IS NOT NULL AND huella_origen ~ '^[a-f0-9]{64}$' AND huella_origen IS NOT NULL)),
 ADD CONSTRAINT factura_saldo_previo CHECK (importe_pagado_previo>=0 AND importe_pagado_previo<=valor_neto);
CREATE UNIQUE INDEX factura_fuente_unica ON factura(huella_origen,hoja_origen,fila_origen) WHERE historico;
ALTER TABLE factura_proveedor
 ADD COLUMN historico boolean NOT NULL DEFAULT false,
 ADD COLUMN importe_pagado_previo numeric(14,2) NOT NULL DEFAULT 0,
 ADD COLUMN fecha_corte date,
 ADD COLUMN archivo_origen text,
 ADD COLUMN hoja_origen text,
 ADD COLUMN fila_origen integer,
 ADD COLUMN huella_origen varchar(64),
 ADD CONSTRAINT factura_proveedor_origen_historico CHECK (
   (NOT historico AND importe_pagado_previo=0 AND fecha_corte IS NULL AND archivo_origen IS NULL AND hoja_origen IS NULL AND fila_origen IS NULL AND huella_origen IS NULL)
   OR (historico AND fecha_corte IS NOT NULL AND (importe_pagado_previo=0 OR fecha_emision<fecha_corte)
       AND NULLIF(btrim(archivo_origen),'') IS NOT NULL AND NULLIF(btrim(hoja_origen),'') IS NOT NULL
       AND fila_origen>0 AND fila_origen IS NOT NULL AND huella_origen ~ '^[a-f0-9]{64}$' AND huella_origen IS NOT NULL)),
 ADD CONSTRAINT factura_proveedor_saldo_previo CHECK (importe_pagado_previo>=0 AND importe_pagado_previo<=total);
CREATE UNIQUE INDEX factura_proveedor_fuente_unica ON factura_proveedor(huella_origen,hoja_origen,fila_origen) WHERE historico;
ALTER TABLE factura_proveedor ALTER COLUMN subtotal DROP NOT NULL;
ALTER TABLE factura_proveedor ALTER COLUMN descuento_total DROP NOT NULL;
ALTER TABLE factura_proveedor ALTER COLUMN impuestos DROP NOT NULL;
ALTER TABLE factura_proveedor ADD CONSTRAINT factura_proveedor_desglose CHECK (
 (historico AND subtotal IS NULL AND descuento_total IS NULL AND impuestos IS NULL AND total>=0)
 OR (subtotal IS NOT NULL AND descuento_total IS NOT NULL AND impuestos IS NOT NULL));
CREATE OR REPLACE FUNCTION proteger_factura_cliente() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Las facturas se anulan, no se eliminan' USING ERRCODE='23514', CONSTRAINT='factura_cliente_historial';
    END IF;
    IF TG_OP='INSERT' AND NEW.historico THEN
        IF NEW.estado NOT IN ('REGISTRADA','ANULADA') OR
           (NEW.estado='ANULADA' AND (NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL OR NEW.importe_pagado_previo<>0)) THEN
            RAISE EXCEPTION 'Estado histórico inválido' USING ERRCODE='23514';
        END IF;
        RETURN NEW;
    END IF;
    IF TG_OP='INSERT' THEN
        IF NEW.estado<>'REGISTRADA' OR NEW.fecha_anulacion IS NOT NULL OR NEW.motivo_anulacion IS NOT NULL
           OR NEW.id_usuario_anulacion IS NOT NULL OR NOT EXISTS(SELECT 1 FROM empresa WHERE id_empresa=NEW.id_empresa AND estado) THEN
            RAISE EXCEPTION 'Empresa o estado inválido' USING ERRCODE='23514',CONSTRAINT='factura_cliente_empresa';
        END IF;
    ELSE
        IF OLD.estado<>'REGISTRADA' OR NEW.estado<>'ANULADA' OR NEW.fecha_anulacion IS NULL OR NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL
            OR (to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) IS DISTINCT FROM
               (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) THEN
            RAISE EXCEPTION 'La factura solo admite anulación con motivo' USING ERRCODE='23514', CONSTRAINT='factura_cliente_historial';
        END IF;
        IF OLD.importe_pagado_previo>0 OR EXISTS(SELECT 1 FROM pago WHERE id_factura=OLD.id_factura AND estado='REGISTRADO') THEN
            RAISE EXCEPTION 'La factura tiene cobros vigentes' USING ERRCODE='23514', CONSTRAINT='factura_cliente_cobros';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION validar_totales_factura_empresa() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f factura%ROWTYPE; t record;
BEGIN
    SELECT * INTO f FROM factura WHERE id_factura=NEW.id_factura;
    SELECT count(*) cantidad,sum(l.valor_transporte+l.recargo) subtotal,sum(l.retencion) retencion,sum(l.total_liquidacion) neto
    INTO t FROM factura_liquidacion fl JOIN liquidacion l USING(id_liquidacion) WHERE fl.id_factura=f.id_factura;
    IF f.historico THEN
        IF t.cantidad<>0 THEN RAISE EXCEPTION 'Un documento histórico no admite liquidaciones' USING ERRCODE='23514'; END IF;
        RETURN NULL;
    END IF;
    IF t.cantidad=0 OR (f.subtotal,f.retencion,f.valor_neto) IS DISTINCT FROM (t.subtotal,t.retencion,t.neto) THEN
        RAISE EXCEPTION 'Importes inconsistentes con las liquidaciones' USING ERRCODE='23514',CONSTRAINT='factura_cliente_liquidacion';
    END IF;
    RETURN NULL;
END;
$$;
CREATE OR REPLACE FUNCTION proteger_cobro_cliente() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f factura%ROWTYPE; cobrado NUMERIC;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Los cobros se anulan, no se eliminan' USING ERRCODE='23514', CONSTRAINT='cobro_cliente_historial';
    END IF;
    SELECT * INTO f FROM factura WHERE id_factura=NEW.id_factura FOR UPDATE;
    IF TG_OP='INSERT' THEN
        SELECT COALESCE(sum(monto),0) INTO cobrado FROM pago WHERE id_factura=NEW.id_factura AND estado='REGISTRADO';
        IF f.estado IS DISTINCT FROM 'REGISTRADA' OR NEW.estado<>'REGISTRADO' OR NEW.monto>f.valor_neto-f.importe_pagado_previo-cobrado OR NEW.fecha_pago<f.fecha_emision OR (f.historico AND NEW.fecha_pago<f.fecha_corte)
            OR NEW.fecha_anulacion IS NOT NULL OR NEW.motivo_anulacion IS NOT NULL OR NEW.id_usuario_anulacion IS NOT NULL THEN
            RAISE EXCEPTION 'Revise el saldo, la fecha y el estado de la factura' USING ERRCODE='23514', CONSTRAINT='cobro_cliente_saldo';
        END IF;
    ELSIF OLD.estado<>'REGISTRADO' OR NEW.estado<>'ANULADO' OR NEW.fecha_anulacion IS NULL OR NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL
        OR (to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) IS DISTINCT FROM
           (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion','id_usuario_anulacion']) THEN
        RAISE EXCEPTION 'El cobro solo admite anulación con motivo' USING ERRCODE='23514', CONSTRAINT='cobro_cliente_historial';
    END IF;
    RETURN NEW;
END;
$$;
CREATE FUNCTION proteger_documento_proveedor_historico() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
   IF OLD.historico THEN RAISE EXCEPTION 'El documento histórico se conserva' USING ERRCODE='23514'; END IF;
   RETURN OLD;
 END IF;
 IF OLD.historico OR NEW.historico THEN
   IF (to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) IS DISTINCT FROM
      (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) OR
      OLD.estado<>'REGISTRADA' OR NEW.estado<>'ANULADA' OR OLD.importe_pagado_previo>0 OR
      NEW.fecha_anulacion IS NULL OR NULLIF(btrim(NEW.motivo_anulacion),'') IS NULL OR
      EXISTS(SELECT 1 FROM pago_proveedor WHERE id_factura_proveedor=OLD.id_factura_proveedor AND estado='REGISTRADO') THEN
       RAISE EXCEPTION 'Documento histórico inmutable o con pagos previos/vigentes' USING ERRCODE='23514';
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER documento_proveedor_historico_guard BEFORE UPDATE OR DELETE ON factura_proveedor
FOR EACH ROW EXECUTE FUNCTION proteger_documento_proveedor_historico();
CREATE FUNCTION impedir_detalle_historico() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor AND historico) THEN
  RAISE EXCEPTION 'Un documento histórico no admite detalles inventados ni recepciones' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER detalle_historico_guard BEFORE INSERT OR UPDATE ON detalle_factura_proveedor
FOR EACH ROW EXECUTE FUNCTION impedir_detalle_historico();
CREATE TRIGGER recepcion_historica_guard BEFORE INSERT OR UPDATE ON recepcion_compra
FOR EACH ROW EXECUTE FUNCTION impedir_detalle_historico();
CREATE FUNCTION validar_pago_proveedor_historico() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE f factura_proveedor%ROWTYPE; pagado numeric;
BEGIN
 SELECT * INTO f FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor FOR UPDATE;
 IF f.historico AND NEW.estado='REGISTRADO' THEN
  SELECT COALESCE(sum(monto),0) INTO pagado FROM pago_proveedor
   WHERE id_factura_proveedor=f.id_factura_proveedor AND estado='REGISTRADO' AND id_pago_proveedor<>NEW.id_pago_proveedor;
  IF f.estado='ANULADA' OR NEW.fecha_pago<f.fecha_corte OR NEW.monto>f.total-f.importe_pagado_previo-pagado THEN
   RAISE EXCEPTION 'Pago fuera del período o saldo histórico' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER pago_proveedor_historico_guard BEFORE INSERT OR UPDATE ON pago_proveedor
FOR EACH ROW EXECUTE FUNCTION validar_pago_proveedor_historico();

-- Bancos de cobros (043).
-- Ejecutar en una transacción. El texto banco conserva el nombre histórico del cobro.
CREATE TABLE banco (
    id_banco integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre varchar(100) NOT NULL CHECK (btrim(nombre) <> ''),
    estado boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX uq_banco_nombre ON banco (lower(regexp_replace(btrim(nombre), '\s+', ' ', 'g')));
ALTER TABLE pago ADD COLUMN id_banco integer REFERENCES banco(id_banco);
INSERT INTO banco(nombre)
SELECT min(regexp_replace(btrim(banco), '\s+', ' ', 'g')) FROM pago
WHERE nullif(btrim(banco), '') IS NOT NULL
GROUP BY lower(regexp_replace(btrim(banco), '\s+', ' ', 'g'));
ALTER TABLE pago DISABLE TRIGGER cobro_cliente_guard;
UPDATE pago p SET id_banco = b.id_banco FROM banco b
WHERE lower(regexp_replace(btrim(p.banco), '\s+', ' ', 'g')) = lower(b.nombre);
ALTER TABLE pago ENABLE TRIGGER cobro_cliente_guard;

CREATE FUNCTION asignar_banco_cobro() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE entidad banco%ROWTYPE;
BEGIN
    -- Compatibilidad con importaciones históricas que proporcionan el nombre.
    IF NEW.id_banco IS NULL AND nullif(btrim(NEW.banco), '') IS NOT NULL THEN
        INSERT INTO banco(nombre) VALUES (regexp_replace(btrim(NEW.banco), '\s+', ' ', 'g'))
        ON CONFLICT DO NOTHING;
        SELECT * INTO entidad FROM banco
        WHERE lower(regexp_replace(btrim(nombre), '\s+', ' ', 'g')) = lower(regexp_replace(btrim(NEW.banco), '\s+', ' ', 'g')) FOR SHARE;
        NEW.id_banco := entidad.id_banco;
    ELSIF NEW.id_banco IS NOT NULL THEN
        SELECT * INTO entidad FROM banco WHERE id_banco=NEW.id_banco FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Banco inexistente' USING ERRCODE='23503', CONSTRAINT='pago_id_banco_fkey';
        END IF;
    ELSE
        NEW.banco := NULL;
        RETURN NEW;
    END IF;
    IF NOT entidad.estado THEN
        RAISE EXCEPTION 'Banco inactivo' USING ERRCODE='23514', CONSTRAINT='banco_activo';
    END IF;
    NEW.banco := entidad.nombre;
    RETURN NEW;
END $$;
CREATE TRIGGER banco_cobro_insert BEFORE INSERT ON pago
FOR EACH ROW EXECUTE FUNCTION asignar_banco_cobro();

-- Nombres automáticos de trayectos (044).
-- Ejecutar dentro de una transacción. No modifica distancias ni referencias.
ALTER TABLE trayecto ALTER COLUMN nombre TYPE varchar(303);

CREATE FUNCTION generar_nombre_trayecto() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE origen text; destino text;
BEGIN
    SELECT nombre INTO origen FROM terminal WHERE id_terminal=NEW.id_terminal_origen;
    IF NEW.id_gasolinera_origen IS NOT NULL THEN
        SELECT nombre INTO origen FROM gasolinera WHERE id_gasolinera=NEW.id_gasolinera_origen;
    END IF;
    SELECT nombre INTO destino FROM terminal WHERE id_terminal=NEW.id_terminal_destino;
    IF NEW.id_gasolinera_destino IS NOT NULL THEN
        SELECT nombre INTO destino FROM gasolinera WHERE id_gasolinera=NEW.id_gasolinera_destino;
    END IF;
    IF origen IS NULL OR destino IS NULL THEN
        RAISE EXCEPTION 'El terminal o la gasolinera del trayecto no existe'
            USING ERRCODE = '23503', TABLE = 'trayecto';
    END IF;
    NEW.nombre := btrim(origen) || ' → ' || btrim(destino);
    RETURN NEW;
END $$;
CREATE TRIGGER trayecto_nombre_automatico BEFORE INSERT OR UPDATE ON trayecto
FOR EACH ROW EXECUTE FUNCTION generar_nombre_trayecto();

CREATE FUNCTION actualizar_nombres_trayectos() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_TABLE_NAME='terminal' THEN
        UPDATE trayecto SET nombre=nombre
        WHERE id_terminal_origen=NEW.id_terminal OR id_terminal_destino=NEW.id_terminal;
    ELSE
        UPDATE trayecto SET nombre=nombre
        WHERE id_gasolinera_origen=NEW.id_gasolinera OR id_gasolinera_destino=NEW.id_gasolinera;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER terminal_actualizar_trayectos AFTER UPDATE OF nombre ON terminal
FOR EACH ROW WHEN (OLD.nombre IS DISTINCT FROM NEW.nombre) EXECUTE FUNCTION actualizar_nombres_trayectos();
CREATE TRIGGER gasolinera_actualizar_trayectos AFTER UPDATE OF nombre ON gasolinera
FOR EACH ROW WHEN (OLD.nombre IS DISTINCT FROM NEW.nombre) EXECUTE FUNCTION actualizar_nombres_trayectos();

UPDATE trayecto SET nombre=nombre;

-- Abastecimientos por día y precio unitario derivado del total (045).
-- Conserva los importes históricos de gasto; elimina únicamente la hora.
ALTER TABLE abastecimiento_combustible ALTER COLUMN fecha_hora TYPE date USING fecha_hora::date;
ALTER TABLE abastecimiento_combustible ALTER COLUMN precio_por_galon TYPE numeric;

-- Abastecimientos: conservar solo el importe final del gasto (046).
-- El importe final permanece en gasto.monto; no se recalculan gastos históricos.
ALTER TABLE abastecimiento_combustible DROP COLUMN precio_por_galon;

ALTER TABLE factura_proveedor ADD COLUMN importe_final_sin_desglose boolean NOT NULL DEFAULT false;
-- Resoluciones conservadas separadamente de las estimaciones recalculables.
CREATE TABLE costo_resolucion (
 id_resolucion integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_viaje integer REFERENCES viaje(id_viaje),
 id_viatico_chofer integer REFERENCES viatico_chofer(id_viatico_chofer),
 id_factura_proveedor integer REFERENCES factura_proveedor(id_factura_proveedor),
 id_gasto integer UNIQUE REFERENCES gasto(id_gasto),
 estimado numeric(14,2) NOT NULL CHECK(estimado>=0),
 importe_real numeric(14,2) NOT NULL CHECK(importe_real>=0),
 motivo text,
 estado text NOT NULL DEFAULT 'VIGENTE' CHECK(estado IN ('VIGENTE','ANULADA')),
 fecha_creacion timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
 id_usuario integer REFERENCES usuario(id_usuario),
 CHECK(num_nonnulls(id_viaje,id_viatico_chofer)=1),
 CHECK((importe_real=0 AND id_factura_proveedor IS NULL AND id_gasto IS NULL AND length(trim(motivo))>0)
    OR (importe_real>0 AND id_factura_proveedor IS NOT NULL AND id_gasto IS NOT NULL))
);
CREATE UNIQUE INDEX costo_resolucion_viaje ON costo_resolucion(id_viaje) WHERE estado='VIGENTE';
CREATE UNIQUE INDEX costo_resolucion_viatico ON costo_resolucion(id_viatico_chofer) WHERE estado='VIGENTE';
-- Abastecimiento: factura económica, sin asignarla artificialmente a un viaje.
CREATE TABLE abastecimiento_factura (
 id_abastecimiento_combustible integer PRIMARY KEY REFERENCES abastecimiento_combustible(id_abastecimiento_combustible),
 id_factura_proveedor integer NOT NULL UNIQUE REFERENCES factura_proveedor(id_factura_proveedor)
);
CREATE FUNCTION anular_resoluciones_factura() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.estado='ANULADA' AND OLD.estado<>'ANULADA' THEN
   IF EXISTS(SELECT 1 FROM abastecimiento_factura af JOIN abastecimiento_combustible a USING(id_abastecimiento_combustible)
       JOIN gasto g ON g.id_gasto=a.id_gasto WHERE af.id_factura_proveedor=NEW.id_factura_proveedor AND g.estado='REGISTRADO') THEN
     RAISE EXCEPTION 'Anule primero el abastecimiento asociado' USING ERRCODE='23514';
   END IF;
   UPDATE gasto SET estado='ANULADO', motivo_anulacion='Factura de proveedor anulada',fecha_anulacion=CURRENT_TIMESTAMP
     WHERE id_gasto IN(SELECT id_gasto FROM costo_resolucion WHERE id_factura_proveedor=NEW.id_factura_proveedor AND estado='VIGENTE');
   UPDATE costo_resolucion SET estado='ANULADA' WHERE id_factura_proveedor=NEW.id_factura_proveedor AND estado='VIGENTE';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER factura_resoluciones AFTER UPDATE ON factura_proveedor FOR EACH ROW EXECUTE FUNCTION anular_resoluciones_factura();

-- Existencias físicas estimadas; no generan gastos ni facturas.
CREATE TABLE combustible_control (
 id_vehiculo integer PRIMARY KEY REFERENCES vehiculo(id_vehiculo),
 capacidad_galones numeric(12,4) NOT NULL CHECK(capacidad_galones>0),
 fecha_inicio date NOT NULL,
 saldo_inicial numeric(12,4) NOT NULL CHECK(saldo_inicial>=0 AND saldo_inicial<=capacidad_galones)
);
CREATE TABLE combustible_ajuste (
 id_ajuste integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_vehiculo integer NOT NULL REFERENCES combustible_control(id_vehiculo),
 fecha date NOT NULL DEFAULT (CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date,
 registrado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
 saldo_anterior numeric(18,6) NOT NULL,
 nivel_real numeric(12,4) NOT NULL CHECK(nivel_real>=0),
 diferencia numeric(18,6) GENERATED ALWAYS AS (nivel_real-saldo_anterior) STORED,
 motivo text NOT NULL CHECK(length(trim(motivo))>0),
 id_usuario integer REFERENCES usuario(id_usuario)
);
CREATE INDEX combustible_ajuste_vehiculo ON combustible_ajuste(id_vehiculo,fecha);
CREATE VIEW combustible_movimiento AS
 SELECT c.id_vehiculo,c.fecha_inicio fecha,'APERTURA'::text tipo,c.id_vehiculo referencia,
 c.saldo_inicial::numeric galones,'Saldo inicial'::text descripcion FROM combustible_control c
 UNION ALL
 SELECT a.id_vehiculo,a.fecha_hora::date,'ABASTECIMIENTO',a.id_abastecimiento_combustible,
 a.galones,'Factura '||COALESCE(g.numero_comprobante,'—')
 FROM abastecimiento_combustible a JOIN gasto g USING(id_gasto)
 JOIN combustible_control c ON c.id_vehiculo=a.id_vehiculo
 WHERE g.estado='REGISTRADO' AND a.fecha_hora::date>=c.fecha_inicio
 UNION ALL
 SELECT v.id_vehiculo,v.fecha_inicio::date,'CONSUMO ESTIMADO',v.id_viaje,-cv.galones_estimados,'Viaje '||v.id_viaje
 FROM viaje v JOIN costo_viaje cv USING(id_viaje) JOIN combustible_control c ON c.id_vehiculo=v.id_vehiculo
 WHERE v.estado='REGISTRADO' AND cv.tipo_costo='COMBUSTIBLE' AND v.fecha_inicio::date>=c.fecha_inicio
 UNION ALL
 SELECT a.id_vehiculo,a.fecha,'AJUSTE',a.id_ajuste,a.diferencia,a.motivo FROM combustible_ajuste a;


ALTER TABLE costo_resolucion
 ADD COLUMN motivo_reapertura text,
 ADD COLUMN fecha_reapertura timestamptz,
 ADD COLUMN id_usuario_reapertura integer REFERENCES usuario(id_usuario);

-- Migración 050: capacidades de transporte y combustible
-- Capacidades independientes. Se conserva la existencia y el historial de combustible.
ALTER TABLE vehiculo RENAME COLUMN capacidad_galones TO capacidad_transporte;
ALTER TABLE vehiculo ADD COLUMN capacidad_combustible numeric(12,4)
 CONSTRAINT vehiculo_capacidad_combustible_positiva CHECK(capacidad_combustible>0 AND capacidad_combustible<>'NaN'::numeric);
ALTER TABLE vehiculo ADD CONSTRAINT vehiculo_capacidad_transporte_valida CHECK(capacidad_transporte>0 AND capacidad_transporte<>'NaN'::numeric);
UPDATE vehiculo v SET capacidad_combustible=c.capacidad_galones FROM combustible_control c WHERE c.id_vehiculo=v.id_vehiculo;
ALTER TABLE combustible_control DROP COLUMN capacidad_galones;
ALTER TABLE combustible_control ADD CONSTRAINT combustible_saldo_inicial_no_negativo CHECK(saldo_inicial>=0);
COMMENT ON COLUMN vehiculo.capacidad_transporte IS 'Capacidad de carga del tanquero en galones';
COMMENT ON COLUMN vehiculo.capacidad_combustible IS 'Capacidad del tanque que alimenta el motor, en galones estadounidenses; NULL si se desconoce';
CREATE FUNCTION validar_capacidad_combustible_vehiculo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE saldo numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF NEW.capacidad_combustible IS DISTINCT FROM OLD.capacidad_combustible
    AND EXISTS(SELECT 1 FROM combustible_control WHERE id_vehiculo=NEW.id_vehiculo) THEN
  SELECT COALESCE(sum(galones),0) INTO saldo FROM combustible_movimiento
   WHERE id_vehiculo=NEW.id_vehiculo AND fecha<=(CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil')::date;
  IF NEW.capacidad_combustible IS NULL OR NEW.capacidad_combustible<saldo THEN
   RAISE EXCEPTION 'La capacidad del tanque no puede ser menor que el saldo actual ni quedar vacía'
    USING ERRCODE='23514',CONSTRAINT='vehiculo_combustible_saldo';
  END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER vehiculo_combustible_saldo BEFORE UPDATE OF capacidad_combustible ON vehiculo
 FOR EACH ROW EXECUTE FUNCTION validar_capacidad_combustible_vehiculo();
CREATE FUNCTION validar_nivel_combustible() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE capacidad numeric; nivel numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 SELECT capacidad_combustible INTO capacidad FROM vehiculo WHERE id_vehiculo=NEW.id_vehiculo;
 IF TG_TABLE_NAME='combustible_control' THEN nivel:=NEW.saldo_inicial;
 ELSE nivel:=NEW.nivel_real; END IF;
 IF capacidad IS NULL OR nivel<0 OR nivel>capacidad THEN
  RAISE EXCEPTION 'El nivel de combustible debe estar entre cero y la capacidad del tanque configurado'
   USING ERRCODE='23514',CONSTRAINT='combustible_nivel_capacidad';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER combustible_apertura_capacidad BEFORE INSERT OR UPDATE ON combustible_control
 FOR EACH ROW EXECUTE FUNCTION validar_nivel_combustible();
CREATE TRIGGER combustible_ajuste_capacidad BEFORE INSERT OR UPDATE ON combustible_ajuste
 FOR EACH ROW EXECUTE FUNCTION validar_nivel_combustible();
CREATE OR REPLACE FUNCTION validar_tarifas_viaje_final() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE registro RECORD; fecha DATE; capacidad NUMERIC;
BEGIN
    SELECT v.fecha_inicio::date,veh.capacidad_transporte INTO fecha,capacidad
    FROM viaje v JOIN vehiculo veh USING(id_vehiculo) WHERE v.id_viaje=NEW.id_viaje FOR UPDATE OF v;
    FOR registro IN SELECT d.*,m.modalidad,m.fecha_inicio mi,m.fecha_fin mf,
        COALESCE(t.fecha_inicio,c.fecha_inicio) ti,COALESCE(t.fecha_fin,c.fecha_fin) tf,
        c.capacidad_galones capacidad_tarifa,c.estado capacidad_activa
        FROM detalle_viaje d JOIN modalidad_tarifa_gasolinera m USING(id_modalidad_tarifa)
        LEFT JOIN tarifa t USING(id_tarifa) LEFT JOIN tarifa_capacidad c USING(id_tarifa_capacidad)
        WHERE d.id_viaje=NEW.id_viaje
    LOOP
        IF fecha<registro.mi OR fecha>registro.mf OR fecha<registro.ti OR fecha>registro.tf
            OR (registro.modalidad='POR_TERMINAL' AND registro.id_tarifa IS NULL)
            OR (registro.modalidad='POR_CAPACIDAD' AND (registro.id_tarifa_capacidad IS NULL
                OR registro.capacidad_tarifa<>capacidad OR NOT registro.capacidad_activa)) THEN
            RAISE EXCEPTION 'La modalidad o tarifa no corresponde a la fecha y capacidad del viaje'
            USING ERRCODE='23514',CONSTRAINT='viaje_modalidad_tarifa';
        END IF;
    END LOOP;
    RETURN NULL;
END; $$;

-- Migración 051: chofer habitual del vehículo
-- La asignación habitual es opcional y no altera el chofer registrado en los viajes.
ALTER TABLE vehiculo ADD COLUMN id_chofer_habitual integer
 CONSTRAINT vehiculo_chofer_habitual_fk REFERENCES chofer(id_chofer) ON DELETE RESTRICT;
CREATE INDEX vehiculo_chofer_habitual_idx ON vehiculo(id_chofer_habitual);
CREATE FUNCTION validar_chofer_habitual() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE activo boolean;
BEGIN
 IF NEW.id_chofer_habitual IS NULL THEN RETURN NEW; END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.id_chofer_habitual IS NOT DISTINCT FROM OLD.id_chofer_habitual THEN RETURN NEW; END IF;
 END IF;
 SELECT estado INTO activo FROM chofer WHERE id_chofer=NEW.id_chofer_habitual FOR SHARE;
 IF FOUND AND NOT activo THEN
  RAISE EXCEPTION 'El chofer habitual debe estar activo'
   USING ERRCODE='23514',CONSTRAINT='vehiculo_chofer_habitual_activo';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER vehiculo_chofer_habitual_activo BEFORE INSERT OR UPDATE OF id_chofer_habitual ON vehiculo
 FOR EACH ROW EXECUTE FUNCTION validar_chofer_habitual();

-- Gastos adicionales sin catálogo; peajes identificados directamente por su origen.
DROP VIEW gasto_clasificado;
ALTER TABLE gasto DROP CONSTRAINT gasto_tipo_operativo, DROP CONSTRAINT gasto_origen;
UPDATE gasto g SET origen='PEAJE' FROM tipo_gasto t
WHERE g.id_tipo_gasto=t.id_tipo_gasto AND t.concepto_estimado='PEAJE' AND g.origen='OPERATIVO';
ALTER TABLE gasto DROP COLUMN id_tipo_gasto;
DROP TABLE tipo_gasto;
ALTER TABLE gasto ADD CONSTRAINT gasto_origen
CHECK(origen IN ('OPERATIVO','PEAJE','VIATICO','COMBUSTIBLE','MANTENIMIENTO'));
CREATE VIEW gasto_clasificado AS SELECT g.*, g.origen AS tipo_gasto,
CASE g.origen WHEN 'OPERATIVO' THEN 'Gastos adicionales' WHEN 'PEAJE' THEN 'Peajes'
WHEN 'VIATICO' THEN 'Viáticos' WHEN 'MANTENIMIENTO' THEN 'Mantenimientos y reparaciones'
ELSE 'Combustible' END AS nombre_tipo_gasto FROM gasto g;

-- Los gastos adicionales son independientes de los viajes; peajes conservan su vínculo.
UPDATE gasto SET id_viaje=NULL WHERE origen='OPERATIVO' AND id_viaje IS NOT NULL;
ALTER TABLE gasto ADD CONSTRAINT gasto_adicional_sin_viaje
CHECK (origen <> 'OPERATIVO' OR id_viaje IS NULL);

-- Las fechas visibles se conservan; los instantes permiten reemplazos el mismo día.
ALTER TABLE configuracion_peaje_trayecto ADD COLUMN vigente_desde TIMESTAMP;
ALTER TABLE configuracion_peaje_trayecto ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE configuracion_peaje_trayecto SET vigente_desde = fecha_inicio::timestamp,
    vigente_hasta = (fecha_fin + 1)::timestamp;
ALTER TABLE configuracion_peaje_trayecto ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid = 'configuracion_peaje_trayecto'::regclass AND contype = 'x'
    LOOP EXECUTE format('ALTER TABLE configuracion_peaje_trayecto DROP CONSTRAINT %I', restriccion); END LOOP;
END $$;
ALTER TABLE configuracion_peaje_trayecto ADD CONSTRAINT peaje_vigencia_instante
    EXCLUDE USING gist (id_trayecto WITH =, tsrange(vigente_desde, vigente_hasta, '[)') WITH &&);
CREATE FUNCTION sincronizar_vigencia_peaje() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.vigente_desde IS NULL THEN NEW.vigente_desde := NEW.fecha_inicio::timestamp; END IF;
    IF TG_OP = 'INSERT' AND NEW.vigente_hasta IS NULL AND NEW.fecha_fin IS NOT NULL THEN
        NEW.vigente_hasta := (NEW.fecha_fin + 1)::timestamp;
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER peaje_vigencia BEFORE INSERT ON configuracion_peaje_trayecto
    FOR EACH ROW EXECUTE FUNCTION sincronizar_vigencia_peaje();


-- 055: vigencias por instante (hora civil de Ecuador).
-- Ejecutar dentro de una transacción, con la aplicación detenida.
SELECT pg_advisory_xact_lock(72631,1);
-- Primero conservar todos los períodos históricos inclusivos por día.

ALTER TABLE configuracion_combustible ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE configuracion_combustible SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE configuracion_combustible ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='configuracion_combustible'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE configuracion_combustible DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE configuracion_combustible ADD CONSTRAINT configuracion_combustible_vigencia_instante
    EXCLUDE USING gist (tsrange(vigente_desde,vigente_hasta,'[)') WITH &&);

ALTER TABLE configuracion_viatico ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE configuracion_viatico SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE configuracion_viatico ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='configuracion_viatico'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE configuracion_viatico DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE configuracion_viatico ADD CONSTRAINT configuracion_viatico_vigencia_instante
    EXCLUDE USING gist (tsrange(vigente_desde,vigente_hasta,'[)') WITH &&);

ALTER TABLE configuracion_remuneracion ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE configuracion_remuneracion SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE configuracion_remuneracion ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='configuracion_remuneracion'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE configuracion_remuneracion DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE configuracion_remuneracion ADD CONSTRAINT configuracion_remuneracion_vigencia_instante
    EXCLUDE USING gist (tsrange(vigente_desde,vigente_hasta,'[)') WITH &&);

ALTER TABLE tarifa ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE tarifa SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE tarifa ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='tarifa'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE tarifa DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE tarifa ADD CONSTRAINT tarifa_vigencia_instante
    EXCLUDE USING gist (id_gasolinera WITH =, id_terminal WITH =, tsrange(vigente_desde,vigente_hasta,'[)') WITH &&);

ALTER TABLE tarifa_capacidad ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE tarifa_capacidad SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE tarifa_capacidad ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='tarifa_capacidad'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE tarifa_capacidad DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE tarifa_capacidad ADD CONSTRAINT tarifa_capacidad_vigencia_instante
    EXCLUDE USING gist (id_gasolinera WITH =, capacidad_galones WITH =, tsrange(vigente_desde,vigente_hasta,'[)') WITH &&) WHERE (estado);

ALTER TABLE modalidad_tarifa_gasolinera ADD COLUMN vigente_desde TIMESTAMP, ADD COLUMN vigente_hasta TIMESTAMP;
UPDATE modalidad_tarifa_gasolinera SET vigente_desde=fecha_inicio::timestamp,
    vigente_hasta=(fecha_fin+1)::timestamp;
ALTER TABLE modalidad_tarifa_gasolinera ALTER COLUMN vigente_desde SET NOT NULL;
DO $$ DECLARE restriccion text; BEGIN
    FOR restriccion IN SELECT conname FROM pg_constraint
        WHERE conrelid='modalidad_tarifa_gasolinera'::regclass AND contype='x'
    LOOP EXECUTE format('ALTER TABLE modalidad_tarifa_gasolinera DROP CONSTRAINT %I',restriccion); END LOOP;
END $$;
ALTER TABLE modalidad_tarifa_gasolinera ADD CONSTRAINT modalidad_tarifa_gasolinera_vigencia_instante
    EXCLUDE USING gist (id_gasolinera WITH =, tsrange(vigente_desde,vigente_hasta,'[)') WITH &&);

-- Viaje.fecha_inicio es DATE desde la evolución de fecha única.
-- No convertir la fecha operativa en una hora ficticia. Guardar solo el instante de
-- selección de configuraciones para nuevas operaciones; los viajes existentes quedan NULL.
ALTER TABLE viaje ADD COLUMN instante_configuracion TIMESTAMP;
ALTER TABLE viaje ADD CONSTRAINT viaje_instante_configuracion_fecha
    CHECK (instante_configuracion IS NULL OR instante_configuracion::date=fecha_inicio);

CREATE FUNCTION instante_para_fecha(p_fecha DATE) RETURNS TIMESTAMP
LANGUAGE sql VOLATILE AS $$
    SELECT CASE WHEN p_fecha=timezone('America/Guayaquil',clock_timestamp())::date
        THEN timezone('America/Guayaquil',clock_timestamp())
        ELSE (p_fecha+1)::timestamp-interval '1 microsecond' END;
$$;

CREATE FUNCTION preparar_instante_configuracion_viaje() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP='INSERT' THEN
        IF NEW.instante_configuracion IS NULL THEN
            NEW.instante_configuracion := instante_para_fecha(NEW.fecha_inicio);
        END IF;
    ELSIF NEW.fecha_inicio IS DISTINCT FROM OLD.fecha_inicio THEN
        IF NEW.instante_configuracion IS NOT DISTINCT FROM OLD.instante_configuracion OR NEW.instante_configuracion IS NULL THEN
            NEW.instante_configuracion := instante_para_fecha(NEW.fecha_inicio);
        END IF;
    ELSIF NEW.instante_configuracion IS DISTINCT FROM OLD.instante_configuracion THEN
        RAISE EXCEPTION 'No se puede modificar el instante de referencia sin cambiar la fecha del viaje'
            USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER a00_viaje_instante_configuracion BEFORE INSERT OR UPDATE OF fecha_inicio,instante_configuracion ON viaje
    FOR EACH ROW EXECUTE FUNCTION preparar_instante_configuracion_viaje();

-- En un viaje antiguo no se conoce el instante original: verificar que su referencia
-- histórica cubra alguna parte de ese día, sin reasignar importes ni afirmar una hora.
CREATE FUNCTION vigencia_aplica_viaje(p_desde TIMESTAMP,p_hasta TIMESTAMP,p_fecha DATE,p_instante TIMESTAMP)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN p_instante IS NULL
        THEN tsrange(p_desde,p_hasta,'[)') && tsrange(p_fecha::timestamp,(p_fecha+1)::timestamp,'[)')
        ELSE tsrange(p_desde,p_hasta,'[)') @> p_instante END;
$$;

CREATE OR REPLACE FUNCTION proteger_historial_tarifa() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF EXISTS (SELECT 1 FROM detalle_viaje WHERE id_tarifa = OLD.id_tarifa) THEN
        IF NEW.id_gasolinera IS DISTINCT FROM OLD.id_gasolinera
            OR NEW.id_terminal IS DISTINCT FROM OLD.id_terminal
            OR NEW.valor_por_galon IS DISTINCT FROM OLD.valor_por_galon
            OR EXISTS (
                SELECT 1 FROM detalle_viaje d JOIN viaje v USING (id_viaje)
                WHERE d.id_tarifa = OLD.id_tarifa
                AND (NOT vigencia_aplica_viaje(NEW.vigente_desde,NEW.vigente_hasta,v.fecha_inicio,v.instante_configuracion))
            ) THEN
            RAISE EXCEPTION 'La modificación altera el historial de viajes'
                USING ERRCODE = '23514', CONSTRAINT = 'tarifa_historial';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION proteger_historial_modalidad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        IF EXISTS(SELECT 1 FROM detalle_viaje WHERE id_modalidad_tarifa=OLD.id_modalidad_tarifa) THEN
            RAISE EXCEPTION 'La modalidad tiene viajes asociados' USING ERRCODE='23514',CONSTRAINT='modalidad_historial';
        END IF;
        RETURN OLD;
    END IF;
    IF EXISTS(SELECT 1 FROM detalle_viaje d JOIN viaje v USING(id_viaje)
        WHERE d.id_modalidad_tarifa=OLD.id_modalidad_tarifa AND
        (NEW.id_gasolinera<>OLD.id_gasolinera OR NEW.modalidad<>OLD.modalidad
        OR NOT vigencia_aplica_viaje(NEW.vigente_desde,NEW.vigente_hasta,v.fecha_inicio,v.instante_configuracion))) THEN
        RAISE EXCEPTION 'El cambio de modalidad excluiría viajes ya registrados; elija otra fecha'
        USING ERRCODE='23514',CONSTRAINT='modalidad_historial';
    END IF;
    RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION proteger_historial_tarifa_capacidad() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF EXISTS(SELECT 1 FROM detalle_viaje d JOIN viaje v USING(id_viaje)
        WHERE d.id_tarifa_capacidad=OLD.id_tarifa_capacidad AND
        (NEW.id_gasolinera<>OLD.id_gasolinera OR NEW.capacidad_galones<>OLD.capacidad_galones
        OR NEW.valor_por_galon<>OLD.valor_por_galon OR NEW.estado<>OLD.estado
        OR NOT vigencia_aplica_viaje(NEW.vigente_desde,NEW.vigente_hasta,v.fecha_inicio,v.instante_configuracion))) THEN
        RAISE EXCEPTION 'La modificación altera el historial de viajes'
        USING ERRCODE='23514',CONSTRAINT='tarifa_capacidad_historial';
    END IF;
    RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION proteger_configuracion_remuneracion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    IF EXISTS (SELECT 1 FROM remuneracion_chofer WHERE id_configuracion_remuneracion=OLD.id_configuracion_remuneracion
        AND (NEW.importe_diario<>OLD.importe_diario OR NEW.adicional_dia_especial<>OLD.adicional_dia_especial
            OR NEW.vigente_desde IS DISTINCT FROM OLD.vigente_desde OR fecha<NEW.fecha_inicio OR fecha>NEW.fecha_fin)) THEN
        RAISE EXCEPTION 'La configuración ya se utilizó: cree una nueva vigencia para cambiar los importes'
            USING ERRCODE='23514', CONSTRAINT='remuneracion_historial';
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION proteger_configuracion_costos() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE usada BOOLEAN; fuera BOOLEAN; cambio BOOLEAN;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN RETURN NEW; END IF;
    IF TG_TABLE_NAME='configuracion_combustible' THEN
        SELECT EXISTS(SELECT 1 FROM costo_viaje WHERE id_configuracion_combustible=OLD.id_configuracion_combustible) INTO usada;
        IF TG_OP='UPDATE' THEN
            cambio := NEW.consumo_galones_km<>OLD.consumo_galones_km OR NEW.precio_por_galon<>OLD.precio_por_galon;
            SELECT EXISTS(SELECT 1 FROM costo_viaje c JOIN viaje v USING(id_viaje)
                WHERE c.id_configuracion_combustible=OLD.id_configuracion_combustible
                AND (NOT vigencia_aplica_viaje(NEW.vigente_desde,NEW.vigente_hasta,v.fecha_inicio,v.instante_configuracion))) INTO fuera;
        END IF;
    ELSIF TG_TABLE_NAME='configuracion_viatico' THEN
        SELECT EXISTS(SELECT 1 FROM viatico_chofer WHERE id_configuracion_viatico=OLD.id_configuracion_viatico) INTO usada;
        IF TG_OP='UPDATE' THEN
            cambio := NEW.importe_diario<>OLD.importe_diario OR NEW.vigente_desde IS DISTINCT FROM OLD.vigente_desde;
            SELECT EXISTS(SELECT 1 FROM viatico_chofer WHERE id_configuracion_viatico=OLD.id_configuracion_viatico
                AND (fecha<NEW.fecha_inicio OR fecha>NEW.fecha_fin)) INTO fuera;
        END IF;
    ELSE
        SELECT EXISTS(SELECT 1 FROM tramo_viaje WHERE id_configuracion_peaje_trayecto=OLD.id_configuracion_peaje_trayecto) INTO usada;
        IF TG_OP='UPDATE' THEN
            cambio := NEW.importe<>OLD.importe OR NEW.id_trayecto<>OLD.id_trayecto;
            SELECT EXISTS(SELECT 1 FROM tramo_viaje t JOIN viaje v USING(id_viaje)
                WHERE t.id_configuracion_peaje_trayecto=OLD.id_configuracion_peaje_trayecto
                AND (NOT vigencia_aplica_viaje(NEW.vigente_desde,NEW.vigente_hasta,v.fecha_inicio,v.instante_configuracion))) INTO fuera;
        END IF;
    END IF;
    IF usada AND (TG_OP='DELETE' OR cambio OR fuera) THEN
        RAISE EXCEPTION 'La configuración ya fue utilizada; conserve sus importes y las fechas históricas'
            USING ERRCODE='23514', CONSTRAINT='costos_configuracion_historial';
    END IF;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION preparar_modalidad_entrega() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE fecha TIMESTAMP; dia DATE; referencia TIMESTAMP;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT fecha_inicio,instante_configuracion INTO dia,referencia FROM viaje WHERE id_viaje=NEW.id_viaje FOR UPDATE;
    fecha := COALESCE(referencia,instante_para_fecha(dia));
    IF NEW.id_tarifa IS NOT NULL THEN
        SELECT id_gasolinera,id_terminal INTO NEW.id_gasolinera,NEW.id_terminal
        FROM tarifa WHERE id_tarifa=NEW.id_tarifa FOR UPDATE;
    ELSE
        SELECT id_gasolinera INTO NEW.id_gasolinera FROM tarifa_capacidad
        WHERE id_tarifa_capacidad=NEW.id_tarifa_capacidad FOR UPDATE;
    END IF;
    -- Conservar la modalidad original de entregas antiguas si sigue siendo válida.
    IF TG_OP='UPDATE' THEN
        IF NEW.id_viaje=OLD.id_viaje AND EXISTS (
            SELECT 1 FROM modalidad_tarifa_gasolinera m
            WHERE m.id_modalidad_tarifa=OLD.id_modalidad_tarifa AND m.id_gasolinera=NEW.id_gasolinera
                AND vigencia_aplica_viaje(m.vigente_desde,m.vigente_hasta,dia,referencia)
        ) THEN
            NEW.id_modalidad_tarifa := OLD.id_modalidad_tarifa;
            RETURN NEW;
        END IF;
    END IF;
    SELECT id_modalidad_tarifa INTO NEW.id_modalidad_tarifa FROM modalidad_tarifa_gasolinera
    WHERE id_gasolinera=NEW.id_gasolinera AND tsrange(vigente_desde,vigente_hasta,'[)') @> fecha FOR SHARE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe modalidad vigente para la gasolinera y fecha'
        USING ERRCODE='23514',CONSTRAINT='modalidad_no_vigente';
    END IF;
    RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION validar_tarifas_viaje_final() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE registro RECORD; fecha DATE; referencia TIMESTAMP; capacidad NUMERIC;
BEGIN
    SELECT v.fecha_inicio,v.instante_configuracion,veh.capacidad_transporte INTO fecha,referencia,capacidad
    FROM viaje v JOIN vehiculo veh USING(id_vehiculo) WHERE v.id_viaje=NEW.id_viaje FOR UPDATE OF v;
    FOR registro IN SELECT d.*,m.modalidad,m.vigente_desde mi,m.vigente_hasta mf,
        COALESCE(t.vigente_desde,c.vigente_desde) ti,COALESCE(t.vigente_hasta,c.vigente_hasta) tf,
        c.capacidad_galones capacidad_tarifa,c.estado capacidad_activa
        FROM detalle_viaje d JOIN modalidad_tarifa_gasolinera m USING(id_modalidad_tarifa)
        LEFT JOIN tarifa t USING(id_tarifa) LEFT JOIN tarifa_capacidad c USING(id_tarifa_capacidad)
        WHERE d.id_viaje=NEW.id_viaje
    LOOP
        IF NOT vigencia_aplica_viaje(registro.mi,registro.mf,fecha,referencia) OR NOT vigencia_aplica_viaje(registro.ti,registro.tf,fecha,referencia)
            OR (registro.modalidad='POR_TERMINAL' AND registro.id_tarifa IS NULL)
            OR (registro.modalidad='POR_CAPACIDAD' AND (registro.id_tarifa_capacidad IS NULL
                OR registro.capacidad_tarifa<>capacidad OR NOT registro.capacidad_activa)) THEN
            RAISE EXCEPTION 'La modalidad o tarifa no corresponde a la fecha y capacidad del viaje'
            USING ERRCODE='23514',CONSTRAINT='viaje_modalidad_tarifa';
        END IF;
    END LOOP;
    RETURN NULL;
END; $$;

-- Instante de referencia de un nuevo costo diario; nunca sustituye una referencia ya guardada.
CREATE FUNCTION instante_costo_diario(p_chofer INTEGER,p_fecha DATE) RETURNS TIMESTAMP
LANGUAGE sql VOLATILE AS $$
    SELECT COALESCE((SELECT min(instante_configuracion) FROM viaje
        WHERE id_chofer=p_chofer AND fecha_inicio=p_fecha AND estado='REGISTRADO'),
        instante_para_fecha(p_fecha));
$$;

CREATE OR REPLACE FUNCTION recalcular_remuneracion(p_chofer INTEGER, p_fecha DATE) RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE r remuneracion_chofer%ROWTYPE;
        c configuracion_remuneracion%ROWTYPE;
        modalidad TEXT;
        feriado_id INTEGER;
        trabajado BOOLEAN;
        domingo BOOLEAN;
        base NUMERIC(12,2);
        adicional NUMERIC(12,2);
        inicio DATE;
        fin DATE;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT tipo_remuneracion,fecha_inicio_trabajo,fecha_fin_trabajo INTO modalidad,inicio,fin FROM chofer WHERE id_chofer=p_chofer FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El chofer no existe' USING ERRCODE='23514', CONSTRAINT='remuneracion_chofer_invalido';
    END IF;
    SELECT * INTO r FROM remuneracion_chofer WHERE id_chofer=p_chofer AND fecha=p_fecha FOR UPDATE;
    IF FOUND THEN
        SELECT * INTO c FROM configuracion_remuneracion WHERE id_configuracion_remuneracion=r.id_configuracion_remuneracion FOR SHARE;
        modalidad := r.tipo_remuneracion_aplicado;
        feriado_id := r.id_feriado;
    ELSE
        SELECT * INTO c FROM configuracion_remuneracion
            WHERE tsrange(vigente_desde,vigente_hasta,'[)') @> instante_costo_diario(p_chofer,p_fecha) FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'No existe configuración de remuneración vigente para %',p_fecha
                USING ERRCODE='23514', CONSTRAINT='remuneracion_sin_configuracion';
        END IF;
        SELECT id_feriado INTO feriado_id FROM feriado WHERE fecha=p_fecha;
    END IF;
    domingo := EXTRACT(DOW FROM p_fecha)=0;
    trabajado := EXISTS (SELECT 1 FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND estado='REGISTRADO');
    base := CASE WHEN trabajado OR (modalidad='DIARIO_FIJO' AND NOT domingo) THEN c.importe_diario ELSE 0 END;
    adicional := CASE WHEN trabajado AND (domingo OR feriado_id IS NOT NULL) THEN c.adicional_dia_especial ELSE 0 END;
    IF inicio IS NOT NULL AND (p_fecha < inicio OR (fin IS NOT NULL AND p_fecha > fin)) THEN
        base := 0;
        adicional := 0;
    END IF;
    IF r.id_remuneracion_chofer IS NULL THEN
        INSERT INTO remuneracion_chofer(id_chofer,id_configuracion_remuneracion,id_feriado,fecha,
            tipo_remuneracion_aplicado,trabajo_realizado,es_domingo,importe_base,importe_adicional,total)
        VALUES(p_chofer,c.id_configuracion_remuneracion,feriado_id,p_fecha,modalidad,trabajado,domingo,base,adicional,base+adicional)
        RETURNING * INTO r;
    ELSE
        UPDATE remuneracion_chofer SET trabajo_realizado=trabajado,importe_base=base,importe_adicional=adicional,total=base+adicional
            WHERE id_remuneracion_chofer=r.id_remuneracion_chofer RETURNING * INTO r;
    END IF;
    -- Los costos son asignaciones del total diario, no pagos adicionales.
    DELETE FROM costo_viaje cv USING viaje v WHERE cv.id_viaje=v.id_viaje
        AND cv.id_remuneracion_chofer=r.id_remuneracion_chofer AND v.estado='ANULADO';
    INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion,id_remuneracion_chofer)
    SELECT id_viaje,'CHOFER',
        (div(r.total*100,n) + CASE WHEN posicion<=mod(r.total*100,n) THEN 1 ELSE 0 END)/100,
        'Asignación de la remuneración diaria',r.id_remuneracion_chofer
    FROM (SELECT id_viaje,COUNT(*) OVER () AS n,ROW_NUMBER() OVER (ORDER BY id_viaje) AS posicion
        FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND estado='REGISTRADO') viajes
    ON CONFLICT (id_viaje,id_remuneracion_chofer) DO UPDATE SET valor=EXCLUDED.valor;
    RETURN r.id_remuneracion_chofer;
END;
$$;

-- Las fechas de presentación son proyecciones del intervalo real.
-- INSERT sin fecha_inicio ni vigente_desde = alta ordinaria automática.
-- INSERT con fecha_inicio o vigente_desde = carga histórica explícita (sin cierre implícito).
-- La API del paso 2 no deberá aceptar estas columnas desde el usuario.
CREATE FUNCTION gestionar_vigencia_instante() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE instante TIMESTAMP; filtro TEXT := ''; clave TEXT; modo_auto BOOLEAN;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='INSERT' THEN
        modo_auto := NEW.fecha_inicio IS NULL AND NEW.vigente_desde IS NULL;
        IF modo_auto THEN
            IF NEW.fecha_fin IS NOT NULL OR NEW.vigente_hasta IS NOT NULL THEN
                RAISE EXCEPTION 'Una nueva vigencia automática debe quedar abierta' USING ERRCODE='23514';
            END IF;
            instante := timezone('America/Guayaquil',clock_timestamp());
            FOREACH clave IN ARRAY COALESCE(TG_ARGV, ARRAY[]::TEXT[]) LOOP
                filtro := filtro || format(' AND to_jsonb(t)->%L = $2->%L',clave,clave);
            END LOOP;
            IF TG_TABLE_NAME='tarifa_capacidad' THEN
                IF NOT NEW.estado THEN
                    RAISE EXCEPTION 'La nueva tarifa automática debe estar activa' USING ERRCODE='23514';
                END IF;
                filtro := filtro || ' AND t.estado';
            END IF;
            EXECUTE format('UPDATE %I.%I t SET vigente_hasta=$1 WHERE tsrange(t.vigente_desde,t.vigente_hasta,''[)'') @> $1 %s',
                TG_TABLE_SCHEMA,TG_TABLE_NAME,filtro) USING instante,to_jsonb(NEW);
            NEW.vigente_desde := instante;
        ELSE
            IF NEW.vigente_desde IS NULL THEN NEW.vigente_desde := NEW.fecha_inicio::timestamp; END IF;
            IF NEW.vigente_hasta IS NULL AND NEW.fecha_fin IS NOT NULL THEN
                NEW.vigente_hasta := (NEW.fecha_fin+1)::timestamp;
            END IF;
        END IF;
    ELSE
        -- Compatibilidad con cargas antiguas que todavía escriben fechas de calendario.
        IF NEW.vigente_desde IS NOT DISTINCT FROM OLD.vigente_desde AND NEW.fecha_inicio IS DISTINCT FROM OLD.fecha_inicio THEN
            NEW.vigente_desde := NEW.fecha_inicio::timestamp;
        END IF;
        IF NEW.vigente_hasta IS NOT DISTINCT FROM OLD.vigente_hasta AND NEW.fecha_fin IS DISTINCT FROM OLD.fecha_fin THEN
            NEW.vigente_hasta := (NEW.fecha_fin+1)::timestamp;
        END IF;
    END IF;
    IF NEW.vigente_desde IS NULL OR (NEW.vigente_hasta IS NOT NULL AND NEW.vigente_hasta<=NEW.vigente_desde) THEN
        RAISE EXCEPTION 'Intervalo de vigencia inválido' USING ERRCODE='23514';
    END IF;
    NEW.fecha_inicio := NEW.vigente_desde::date;
    NEW.fecha_fin := (NEW.vigente_hasta - interval '1 microsecond')::date;
    RETURN NEW;
END $$;

DROP TRIGGER peaje_vigencia ON configuracion_peaje_trayecto;
-- Normalizar las fechas visibles de peajes ya existentes sin alterar sus instantes.
-- El trigger histórico permanece activo: cualquier inconsistencia real aborta la migración.


CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_combustible
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante();
ALTER TABLE configuracion_combustible ADD CONSTRAINT configuracion_combustible_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE configuracion_combustible ADD CONSTRAINT configuracion_combustible_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_viatico
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante();
ALTER TABLE configuracion_viatico ADD CONSTRAINT configuracion_viatico_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE configuracion_viatico ADD CONSTRAINT configuracion_viatico_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_remuneracion
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante();
ALTER TABLE configuracion_remuneracion ADD CONSTRAINT configuracion_remuneracion_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE configuracion_remuneracion ADD CONSTRAINT configuracion_remuneracion_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON tarifa
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_gasolinera', 'id_terminal');
ALTER TABLE tarifa ADD CONSTRAINT tarifa_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE tarifa ADD CONSTRAINT tarifa_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON tarifa_capacidad
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_gasolinera', 'capacidad_galones');
ALTER TABLE tarifa_capacidad ADD CONSTRAINT tarifa_capacidad_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE tarifa_capacidad ADD CONSTRAINT tarifa_capacidad_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON modalidad_tarifa_gasolinera
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_gasolinera');
ALTER TABLE modalidad_tarifa_gasolinera ADD CONSTRAINT modalidad_tarifa_gasolinera_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE modalidad_tarifa_gasolinera ADD CONSTRAINT modalidad_tarifa_gasolinera_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

CREATE TRIGGER a00_vigencia_instante BEFORE INSERT OR UPDATE ON configuracion_peaje_trayecto
    FOR EACH ROW EXECUTE FUNCTION gestionar_vigencia_instante('id_trayecto');
UPDATE configuracion_peaje_trayecto
SET vigente_desde=vigente_desde, vigente_hasta=vigente_hasta
WHERE fecha_inicio IS DISTINCT FROM vigente_desde::date
   OR fecha_fin IS DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date;
ALTER TABLE configuracion_peaje_trayecto ADD CONSTRAINT configuracion_peaje_trayecto_intervalo_valido
    CHECK (vigente_hasta IS NULL OR vigente_hasta>vigente_desde);
ALTER TABLE configuracion_peaje_trayecto ADD CONSTRAINT configuracion_peaje_trayecto_fechas_proyectadas CHECK (
    fecha_inicio=vigente_desde::date AND fecha_fin IS NOT DISTINCT FROM (vigente_hasta-interval '1 microsecond')::date);

-- Una gasolinera nueva comienza con POR_TERMINAL desde su alta.
-- Solo la carga histórica habilita la modalidad inicial desde el origen del calendario.
CREATE OR REPLACE FUNCTION iniciar_modalidad_gasolinera() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF current_setting('capecomsil.carga_historica',true)='on' THEN
        INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera,modalidad,fecha_inicio)
        VALUES (NEW.id_gasolinera,'POR_TERMINAL','0001-01-01');
    ELSE
        INSERT INTO modalidad_tarifa_gasolinera(id_gasolinera,modalidad)
        VALUES (NEW.id_gasolinera,'POR_TERMINAL');
    END IF;
    RETURN NEW;
END; $$;

-- Migración 056: costos independientes de gasto.
-- Ejecutar completa dentro de una transacción, con escritores detenidos.
SELECT pg_advisory_xact_lock(72631,1);
LOCK TABLE gasto, costo_resolucion, abastecimiento_combustible, mantenimiento, pago_proveedor IN ACCESS EXCLUSIVE MODE;

-- Archivo de auditoría, no fuente contable. Conserva incluso filas anuladas.
CREATE TABLE migracion_056_gasto (
 id_gasto integer PRIMARY KEY, original jsonb NOT NULL,
 destino text, id_destino integer, migrado_en timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO migracion_056_gasto SELECT id_gasto,to_jsonb(g),NULL,NULL,clock_timestamp() FROM gasto g;

DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM costo_resolucion r JOIN gasto g USING(id_gasto)
   WHERE r.importe_real<>g.monto OR (r.estado='VIGENTE')<>(g.estado='REGISTRADO')
   OR r.id_viaje IS DISTINCT FROM g.id_viaje OR r.id_viatico_chofer IS DISTINCT FROM g.id_viatico_chofer) THEN
   RAISE EXCEPTION '056: resolución y gasto no concilian';
 END IF;
 IF EXISTS(SELECT 1 FROM gasto g JOIN pago_proveedor p USING(id_pago_proveedor)
   JOIN mantenimiento m ON m.id_mantenimiento=g.id_mantenimiento
   WHERE g.monto<>p.monto OR g.fecha<>p.fecha_pago OR g.estado<>p.estado
   OR m.id_factura_proveedor IS DISTINCT FROM p.id_factura_proveedor) THEN
   RAISE EXCEPTION '056: reflejo de pago de mantenimiento no concilia';
 END IF;
 IF EXISTS(SELECT 1 FROM gasto WHERE (origen='PEAJE' AND id_viaje IS NULL)
   OR (origen='VIATICO' AND id_viatico_chofer IS NULL)) THEN
   RAISE EXCEPTION '056: hay peajes/viáticos sin origen; conciliar antes de migrar';
 END IF;
 IF EXISTS(SELECT 1 FROM abastecimiento_combustible a JOIN gasto g USING(id_gasto)
   WHERE g.origen<>'COMBUSTIBLE' OR a.id_vehiculo IS DISTINCT FROM g.id_vehiculo)
 OR EXISTS(SELECT 1 FROM gasto g JOIN costo_resolucion r USING(id_gasto)
   WHERE g.origen NOT IN ('PEAJE','VIATICO')) THEN
   RAISE EXCEPTION '056: relaciones de gasto incompatibles';
 END IF;
END $$;

DROP TRIGGER pago_mantenimiento_reflejo ON pago_proveedor;
DROP FUNCTION reflejar_pago_mantenimiento();
DROP TRIGGER mantenimiento_pagos_iniciales ON mantenimiento;
DROP FUNCTION importar_pagos_mantenimiento();
DROP TRIGGER gasto_mantenimiento_guard ON gasto;
DROP FUNCTION proteger_pago_mantenimiento();

CREATE TABLE pago_mantenimiento_directo (
 id_pago_mantenimiento integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_mantenimiento integer NOT NULL REFERENCES mantenimiento,
 fecha date NOT NULL, monto numeric(14,2) NOT NULL CHECK(monto>0 AND monto<>'NaN'),
 numero_comprobante varchar(100), descripcion text, observacion text,
 estado text NOT NULL DEFAULT 'REGISTRADO' CHECK(estado IN ('REGISTRADO','ANULADO')),
 fecha_anulacion timestamp, motivo_anulacion text,
 CHECK((estado='REGISTRADO' AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
 OR (estado='ANULADO' AND fecha_anulacion IS NOT NULL AND NULLIF(btrim(motivo_anulacion),'') IS NOT NULL))
);
CREATE INDEX pago_directo_mantenimiento ON pago_mantenimiento_directo(id_mantenimiento);
DO $$ DECLARE g record; nuevo integer; BEGIN
 FOR g IN SELECT * FROM gasto WHERE origen='MANTENIMIENTO' LOOP
  IF g.id_pago_proveedor IS NOT NULL THEN
   UPDATE migracion_056_gasto SET destino='pago_proveedor',id_destino=g.id_pago_proveedor WHERE id_gasto=g.id_gasto;
  ELSE
   INSERT INTO pago_mantenimiento_directo(id_mantenimiento,fecha,monto,numero_comprobante,descripcion,observacion,estado,fecha_anulacion,motivo_anulacion)
   VALUES(g.id_mantenimiento,g.fecha,g.monto,g.numero_comprobante,g.descripcion,g.observacion,g.estado,g.fecha_anulacion,g.motivo_anulacion)
   RETURNING id_pago_mantenimiento INTO nuevo;
   UPDATE migracion_056_gasto SET destino='pago_mantenimiento_directo',id_destino=nuevo WHERE id_gasto=g.id_gasto;
  END IF;
 END LOOP;
END $$;

ALTER TABLE abastecimiento_combustible
 ADD COLUMN monto numeric(14,2), ADD COLUMN id_proveedor integer REFERENCES proveedor,
 ADD COLUMN numero_comprobante varchar(100), ADD COLUMN estado text,
 ADD COLUMN fecha_anulacion timestamp, ADD COLUMN motivo_anulacion text,
 ADD COLUMN descripcion text, ADD COLUMN observacion_economica text,
 ADD COLUMN pago_directo_historico boolean NOT NULL DEFAULT false;
UPDATE abastecimiento_combustible a SET monto=g.monto,id_proveedor=g.id_proveedor,
 numero_comprobante=g.numero_comprobante,estado=g.estado,fecha_anulacion=g.fecha_anulacion,
 motivo_anulacion=g.motivo_anulacion,descripcion=g.descripcion,observacion_economica=g.observacion,
 pago_directo_historico=NOT EXISTS(SELECT 1 FROM abastecimiento_factura af WHERE af.id_abastecimiento_combustible=a.id_abastecimiento_combustible)
 FROM gasto g WHERE g.id_gasto=a.id_gasto;
ALTER TABLE abastecimiento_combustible ALTER COLUMN monto SET NOT NULL,
 ALTER COLUMN estado SET NOT NULL, ALTER COLUMN estado SET DEFAULT 'REGISTRADO',
 ADD CHECK(monto>0 AND monto<>'NaN'), ADD CHECK(estado IN ('REGISTRADO','ANULADO')),
 ADD CHECK((estado='REGISTRADO' AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
 OR (estado='ANULADO' AND fecha_anulacion IS NOT NULL AND NULLIF(btrim(motivo_anulacion),'') IS NOT NULL));
UPDATE migracion_056_gasto h SET destino='abastecimiento_combustible',id_destino=a.id_abastecimiento_combustible
 FROM abastecimiento_combustible a WHERE a.id_gasto=h.id_gasto;

CREATE TABLE combustible_desembolso_historico (
 id_combustible_historico integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 origen text NOT NULL UNIQUE CHECK(btrim(origen)<>''), fecha date NOT NULL,
 monto numeric(14,2) NOT NULL CHECK(monto>0 AND monto<>'NaN'),
 id_vehiculo integer REFERENCES vehiculo, id_proveedor integer REFERENCES proveedor,
 numero_comprobante text, descripcion text, observacion text,
 estado text NOT NULL DEFAULT 'REGISTRADO' CHECK(estado IN ('REGISTRADO','ANULADO')),
 fecha_anulacion timestamp,motivo_anulacion text,
 CHECK((estado='REGISTRADO' AND fecha_anulacion IS NULL AND motivo_anulacion IS NULL)
 OR (estado='ANULADO' AND fecha_anulacion IS NOT NULL AND NULLIF(btrim(motivo_anulacion),'') IS NOT NULL))
);
INSERT INTO combustible_desembolso_historico(origen,fecha,monto,id_vehiculo,id_proveedor,numero_comprobante,descripcion,observacion,estado,fecha_anulacion,motivo_anulacion)
 SELECT 'gasto:'||g.id_gasto,g.fecha,g.monto,g.id_vehiculo,g.id_proveedor,g.numero_comprobante,g.descripcion,g.observacion,g.estado,g.fecha_anulacion,g.motivo_anulacion
 FROM gasto g WHERE g.origen='COMBUSTIBLE' AND NOT EXISTS(SELECT 1 FROM abastecimiento_combustible a WHERE a.id_gasto=g.id_gasto);
UPDATE migracion_056_gasto h SET destino='combustible_desembolso_historico',id_destino=c.id_combustible_historico
 FROM combustible_desembolso_historico c WHERE c.origen='gasto:'||h.id_gasto;

-- El CHECK antiguo tiene nombre generado: localizarlo por su columna dependiente.
DO $$ DECLARE c record; BEGIN
 FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='costo_resolucion'::regclass AND contype='c'
 AND pg_get_constraintdef(oid) LIKE '%id_gasto%' LOOP
 EXECUTE format('ALTER TABLE costo_resolucion DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE costo_resolucion ADD COLUMN historico boolean NOT NULL DEFAULT false,
 ADD COLUMN fecha_anulacion timestamp, ADD COLUMN motivo_anulacion text;
ALTER TABLE costo_resolucion ALTER COLUMN estimado DROP NOT NULL;
ALTER TABLE costo_resolucion ADD CONSTRAINT resolucion_importe_documento CHECK(
 (importe_real=0 AND id_factura_proveedor IS NULL AND NULLIF(btrim(motivo),'') IS NOT NULL)
 OR (importe_real>0 AND (id_factura_proveedor IS NOT NULL OR historico)));
ALTER TABLE costo_resolucion ADD CHECK(historico OR estimado IS NOT NULL);
CREATE TABLE costo_resolucion_legado (
 id_legado integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id_resolucion integer NOT NULL REFERENCES costo_resolucion,
 origen text NOT NULL UNIQUE, fecha date NOT NULL,
 monto numeric(14,2) NOT NULL CHECK(monto>0 AND monto<>'NaN'),
 id_vehiculo integer REFERENCES vehiculo,id_proveedor integer REFERENCES proveedor,
 numero_comprobante text,descripcion text,observacion text,
 estado text NOT NULL CHECK(estado IN ('REGISTRADO','ANULADO')),
 fecha_anulacion timestamp,motivo_anulacion text
);
UPDATE migracion_056_gasto h SET destino='costo_resolucion',id_destino=r.id_resolucion
 FROM costo_resolucion r WHERE r.id_gasto=h.id_gasto;
UPDATE costo_resolucion r SET fecha_anulacion=g.fecha_anulacion,motivo_anulacion=g.motivo_anulacion
 FROM gasto g WHERE r.id_gasto=g.id_gasto AND r.estado='ANULADA';
DO $$ DECLARE g record; rid integer; estimacion numeric; BEGIN
 FOR g IN SELECT src.* FROM gasto src WHERE origen IN ('PEAJE','VIATICO')
 AND NOT EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_gasto=src.id_gasto) ORDER BY src.id_gasto LOOP
  rid:=NULL;
  IF g.estado='REGISTRADO' THEN
   SELECT id_resolucion INTO rid FROM costo_resolucion
   WHERE estado='VIGENTE' AND (id_viaje=g.id_viaje OR id_viatico_chofer=g.id_viatico_chofer);
   IF rid IS NOT NULL AND NOT EXISTS(SELECT 1 FROM costo_resolucion WHERE id_resolucion=rid AND historico AND id_factura_proveedor IS NULL) THEN
    RAISE EXCEPTION '056: gasto % compite con resolución vigente; conciliar',g.id_gasto;
   END IF;
  END IF;
  IF rid IS NULL THEN
   IF g.origen='PEAJE' THEN SELECT sum(valor) INTO estimacion FROM costo_viaje WHERE id_viaje=g.id_viaje AND tipo_costo='PEAJE';
   ELSE SELECT total INTO estimacion FROM viatico_chofer WHERE id_viatico_chofer=g.id_viatico_chofer; END IF;
   INSERT INTO costo_resolucion(id_viaje,id_viatico_chofer,estimado,importe_real,historico,estado,motivo,fecha_anulacion,motivo_anulacion)
   VALUES(g.id_viaje,g.id_viatico_chofer,estimacion,g.monto,true,CASE WHEN g.estado='REGISTRADO' THEN 'VIGENTE' ELSE 'ANULADA' END,
    'Migración de desembolsos históricos; fecha de registro original no disponible',g.fecha_anulacion,g.motivo_anulacion) RETURNING id_resolucion INTO rid;
  ELSE UPDATE costo_resolucion SET importe_real=importe_real+g.monto WHERE id_resolucion=rid;
  END IF;
  INSERT INTO costo_resolucion_legado(id_resolucion,origen,fecha,monto,id_vehiculo,id_proveedor,numero_comprobante,descripcion,observacion,estado,fecha_anulacion,motivo_anulacion)
  VALUES(rid,'gasto:'||g.id_gasto,g.fecha,g.monto,g.id_vehiculo,g.id_proveedor,g.numero_comprobante,g.descripcion,g.observacion,g.estado,g.fecha_anulacion,g.motivo_anulacion);
  UPDATE migracion_056_gasto SET destino='costo_resolucion',id_destino=rid WHERE id_gasto=g.id_gasto;
 END LOOP;
END $$;
UPDATE migracion_056_gasto SET destino='gasto',id_destino=id_gasto WHERE original->>'origen'='OPERATIVO';
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM migracion_056_gasto WHERE destino IS NULL OR id_destino IS NULL) THEN
 RAISE EXCEPTION '056: filas sin destino; no se retiran datos'; END IF;
END $$;

-- La consulta unificada de pagos no materializa reflejos.
CREATE VIEW mantenimiento_pago AS
 SELECT 'DIRECTO:'||p.id_pago_mantenimiento clave,p.id_pago_mantenimiento,NULL::integer id_pago_proveedor,
 p.id_mantenimiento,p.fecha,p.monto,p.numero_comprobante,p.estado,p.fecha_anulacion,p.motivo_anulacion
 FROM pago_mantenimiento_directo p
 UNION ALL
 SELECT 'PROVEEDOR:'||p.id_pago_proveedor,NULL,p.id_pago_proveedor,m.id_mantenimiento,p.fecha_pago,p.monto,
 p.numero_comprobante,p.estado,p.fecha_anulacion,p.motivo_anulacion
 FROM mantenimiento m JOIN pago_proveedor p USING(id_factura_proveedor);

CREATE FUNCTION proteger_pago_directo_mantenimiento() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m mantenimiento%ROWTYPE; pagado numeric;
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 SELECT * INTO m FROM mantenimiento WHERE id_mantenimiento=NEW.id_mantenimiento FOR UPDATE;
 IF TG_OP='UPDATE' AND ((to_jsonb(NEW)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) IS DISTINCT FROM
 (to_jsonb(OLD)-ARRAY['estado','fecha_anulacion','motivo_anulacion']) OR OLD.estado='ANULADO') THEN
 RAISE EXCEPTION 'Un pago conserva su historial' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_historial'; END IF;
 IF NEW.estado='REGISTRADO' THEN
  IF m.estado<>'REGISTRADO' OR m.id_factura_proveedor IS NOT NULL OR NEW.fecha<m.fecha_inicio::date THEN
   RAISE EXCEPTION 'Pago directo incompatible con el mantenimiento' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_via'; END IF;
  SELECT COALESCE(sum(monto),0) INTO pagado FROM pago_mantenimiento_directo WHERE id_mantenimiento=m.id_mantenimiento
   AND estado='REGISTRADO' AND id_pago_mantenimiento<>NEW.id_pago_mantenimiento;
  IF pagado+NEW.monto>m.monto THEN RAISE EXCEPTION 'El pago supera el saldo' USING ERRCODE='23514',CONSTRAINT='mantenimiento_pago_saldo'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER pago_directo_guard BEFORE INSERT OR UPDATE ON pago_mantenimiento_directo FOR EACH ROW EXECUTE FUNCTION proteger_pago_directo_mantenimiento();

CREATE OR REPLACE FUNCTION anular_resoluciones_factura() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.estado='ANULADA' AND OLD.estado<>'ANULADA' THEN
  IF EXISTS(SELECT 1 FROM abastecimiento_factura af JOIN abastecimiento_combustible a USING(id_abastecimiento_combustible)
   WHERE af.id_factura_proveedor=NEW.id_factura_proveedor AND a.estado='REGISTRADO') THEN
   RAISE EXCEPTION 'Anule primero el abastecimiento asociado' USING ERRCODE='23514'; END IF;
  UPDATE costo_resolucion SET estado='ANULADA',fecha_anulacion=CURRENT_TIMESTAMP AT TIME ZONE 'America/Guayaquil',
   motivo_anulacion=NEW.motivo_anulacion WHERE id_factura_proveedor=NEW.id_factura_proveedor AND estado='VIGENTE';
 END IF;
 RETURN NEW;
END $$;

-- Sustituye solo la consulta de pagos de la función existente, conservando sus demás controles.
DO $$ DECLARE definicion text; BEGIN
 SELECT pg_get_functiondef('proteger_factura_mantenimiento()'::regprocedure) INTO definicion;
 IF position('FROM gasto WHERE id_mantenimiento' IN definicion)=0 THEN RAISE EXCEPTION '056: función de mantenimiento desconocida'; END IF;
 EXECUTE replace(definicion,'FROM gasto WHERE id_mantenimiento','FROM mantenimiento_pago WHERE id_mantenimiento');
END $$;
CREATE OR REPLACE VIEW combustible_movimiento AS
 SELECT c.id_vehiculo,c.fecha_inicio fecha,'APERTURA'::text tipo,c.id_vehiculo referencia,
 c.saldo_inicial::numeric galones,'Saldo inicial'::text descripcion FROM combustible_control c
 UNION ALL
 SELECT a.id_vehiculo,a.fecha_hora::date,'ABASTECIMIENTO',a.id_abastecimiento_combustible,
 a.galones,'Factura '||COALESCE(a.numero_comprobante,'—') FROM abastecimiento_combustible a
 JOIN combustible_control c ON c.id_vehiculo=a.id_vehiculo WHERE a.estado='REGISTRADO' AND a.fecha_hora>=c.fecha_inicio
 UNION ALL
 SELECT v.id_vehiculo,v.fecha_inicio::date,'CONSUMO ESTIMADO',v.id_viaje,-cv.galones_estimados,'Viaje '||v.id_viaje
 FROM viaje v JOIN costo_viaje cv USING(id_viaje) JOIN combustible_control c ON c.id_vehiculo=v.id_vehiculo
 WHERE v.estado='REGISTRADO' AND cv.tipo_costo='COMBUSTIBLE' AND v.fecha_inicio>=c.fecha_inicio
 UNION ALL SELECT a.id_vehiculo,a.fecha,'AJUSTE',a.id_ajuste,a.diferencia,a.motivo FROM combustible_ajuste a;

ALTER TABLE costo_resolucion DROP COLUMN id_gasto;
ALTER TABLE abastecimiento_combustible DROP COLUMN id_gasto;
DROP VIEW gasto_clasificado;
DELETE FROM gasto WHERE origen<>'OPERATIVO';
ALTER TABLE gasto DROP COLUMN origen,DROP COLUMN id_viaje,DROP COLUMN id_viatico_chofer,
 DROP COLUMN id_mantenimiento,DROP COLUMN id_pago_proveedor;

-- Proyecciones de lectura, no tablas duplicadas. Fechas económicas explícitas.
CREATE VIEW combustible_adquisicion AS
 SELECT id_vehiculo,fecha_hora fecha,monto,estado FROM abastecimiento_combustible
 UNION ALL SELECT id_vehiculo,fecha,monto,estado FROM combustible_desembolso_historico;
CREATE VIEW desembolso_directo AS
 SELECT 'ADICIONAL'::text concepto,fecha,monto,id_vehiculo FROM gasto WHERE estado='REGISTRADO'
 UNION ALL SELECT 'MANTENIMIENTO',p.fecha,p.monto,m.id_vehiculo FROM pago_mantenimiento_directo p JOIN mantenimiento m USING(id_mantenimiento) WHERE p.estado='REGISTRADO'
 UNION ALL SELECT 'COMBUSTIBLE',fecha,monto,id_vehiculo FROM combustible_desembolso_historico WHERE estado='REGISTRADO'
 UNION ALL SELECT 'COMBUSTIBLE',a.fecha_hora,a.monto,a.id_vehiculo FROM abastecimiento_combustible a
 WHERE a.estado='REGISTRADO' AND a.pago_directo_historico AND NOT EXISTS(SELECT 1 FROM abastecimiento_factura af WHERE af.id_abastecimiento_combustible=a.id_abastecimiento_combustible)
 UNION ALL SELECT CASE WHEN r.id_viaje IS NULL THEN 'VIATICO' ELSE 'PEAJE' END,l.fecha,l.monto,l.id_vehiculo
 FROM costo_resolucion_legado l JOIN costo_resolucion r USING(id_resolucion)
 WHERE l.estado='REGISTRADO' AND r.estado='VIGENTE' AND r.id_factura_proveedor IS NULL;

CREATE VIEW costo_real_operativo AS
 SELECT CASE WHEN r.id_viaje IS NULL THEN 'VIATICO' ELSE 'PEAJE' END tipo,
 COALESCE(v.fecha_inicio,vc.fecha) fecha,r.importe_real monto,v.id_vehiculo,r.id_viaje,r.id_viatico_chofer
 FROM costo_resolucion r LEFT JOIN viaje v USING(id_viaje) LEFT JOIN viatico_chofer vc USING(id_viatico_chofer)
 WHERE r.estado='VIGENTE'
 UNION ALL SELECT 'MANTENIMIENTO',fecha_inicio::date,monto,id_vehiculo,NULL,NULL FROM mantenimiento WHERE estado='REGISTRADO'
 UNION ALL SELECT 'COMBUSTIBLE',fecha,monto,id_vehiculo,NULL,NULL FROM combustible_adquisicion WHERE estado='REGISTRADO'
 UNION ALL SELECT 'OPERATIVO',fecha,monto,id_vehiculo,NULL,NULL FROM gasto WHERE estado='REGISTRADO';

CREATE FUNCTION validar_pago_forma_historica() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.forma_pago='NO_DOCUMENTADA' AND NOT EXISTS(SELECT 1 FROM factura_proveedor WHERE id_factura_proveedor=NEW.id_factura_proveedor AND historico) THEN
  RAISE EXCEPTION 'La forma no documentada solo se admite en pagos históricos' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER pago_forma_historica BEFORE INSERT OR UPDATE ON pago_proveedor FOR EACH ROW EXECUTE FUNCTION validar_pago_forma_historica();

-- Migración 057: anulación operativa independiente de los costos incurridos.
ALTER TABLE viaje ADD COLUMN conservar_costos boolean NOT NULL DEFAULT true,
 ADD COLUMN kilometraje_efectivo numeric(12,2),
 ADD CONSTRAINT viaje_kilometraje_efectivo CHECK(kilometraje_efectivo IS NULL OR
 (kilometraje_efectivo >= 0 AND kilometraje_efectivo <> 'NaN' AND conservar_costos));
-- No reconstruir importes diarios ya retirados por versiones anteriores.
-- Los anulados previos conservan sus filas actuales; los vacíos quedan sin costos.
UPDATE viaje v SET conservar_costos = EXISTS(SELECT 1 FROM costo_viaje c WHERE c.id_viaje=v.id_viaje)
 OR EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viaje=v.id_viaje AND r.estado='VIGENTE')
 OR EXISTS(SELECT 1 FROM viatico_chofer vc JOIN costo_resolucion r USING(id_viatico_chofer)
 WHERE vc.id_chofer=v.id_chofer AND vc.fecha=v.fecha_inicio AND r.estado='VIGENTE')
 WHERE estado='ANULADO';
-- Evidencia de la migración: no afirmar kilometraje efectivo en anulados previos.
CREATE TABLE migracion_057_viaje AS
 SELECT v.id_viaje,to_jsonb(v) original,
 COALESCE((SELECT jsonb_agg(to_jsonb(c)) FROM costo_viaje c WHERE c.id_viaje=v.id_viaje),'[]'::jsonb) costos_originales
 FROM viaje v WHERE v.estado='ANULADO';
DELETE FROM costo_viaje c USING viaje v WHERE c.id_viaje=v.id_viaje
 AND v.estado='ANULADO' AND c.tipo_costo='COMBUSTIBLE';
CREATE OR REPLACE FUNCTION instante_costo_diario(p_chofer INTEGER,p_fecha DATE) RETURNS TIMESTAMP
LANGUAGE sql VOLATILE AS $$
 SELECT COALESCE((SELECT min(instante_configuracion) FROM viaje
 WHERE id_chofer=p_chofer AND fecha_inicio=p_fecha AND (estado='REGISTRADO' OR conservar_costos)),instante_para_fecha(p_fecha));
$$;

CREATE OR REPLACE FUNCTION recalcular_remuneracion(p_chofer INTEGER, p_fecha DATE) RETURNS INTEGER LANGUAGE plpgsql AS $$
DECLARE r remuneracion_chofer%ROWTYPE;
        c configuracion_remuneracion%ROWTYPE;
        modalidad TEXT;
        feriado_id INTEGER;
        trabajado BOOLEAN;
        domingo BOOLEAN;
        base NUMERIC(12,2);
        adicional NUMERIC(12,2);
        inicio DATE;
        fin DATE;
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    SELECT tipo_remuneracion,fecha_inicio_trabajo,fecha_fin_trabajo INTO modalidad,inicio,fin FROM chofer WHERE id_chofer=p_chofer FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El chofer no existe' USING ERRCODE='23514', CONSTRAINT='remuneracion_chofer_invalido';
    END IF;
    SELECT * INTO r FROM remuneracion_chofer WHERE id_chofer=p_chofer AND fecha=p_fecha FOR UPDATE;
    IF FOUND THEN
        SELECT * INTO c FROM configuracion_remuneracion WHERE id_configuracion_remuneracion=r.id_configuracion_remuneracion FOR SHARE;
        modalidad := r.tipo_remuneracion_aplicado;
        feriado_id := r.id_feriado;
    ELSE
        SELECT * INTO c FROM configuracion_remuneracion
            WHERE tsrange(vigente_desde,vigente_hasta,'[)') @> instante_costo_diario(p_chofer,p_fecha) FOR SHARE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'No existe configuración de remuneración vigente para %',p_fecha
                USING ERRCODE='23514', CONSTRAINT='remuneracion_sin_configuracion';
        END IF;
        SELECT id_feriado INTO feriado_id FROM feriado WHERE fecha=p_fecha;
    END IF;
    domingo := EXTRACT(DOW FROM p_fecha)=0;
    trabajado := EXISTS (SELECT 1 FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND (estado='REGISTRADO' OR conservar_costos));
    base := CASE WHEN trabajado OR (modalidad='DIARIO_FIJO' AND NOT domingo) THEN c.importe_diario ELSE 0 END;
    adicional := CASE WHEN trabajado AND (domingo OR feriado_id IS NOT NULL) THEN c.adicional_dia_especial ELSE 0 END;
    IF inicio IS NOT NULL AND (p_fecha < inicio OR (fin IS NOT NULL AND p_fecha > fin)) THEN
        base := 0;
        adicional := 0;
    END IF;
    IF r.id_remuneracion_chofer IS NULL THEN
        INSERT INTO remuneracion_chofer(id_chofer,id_configuracion_remuneracion,id_feriado,fecha,
            tipo_remuneracion_aplicado,trabajo_realizado,es_domingo,importe_base,importe_adicional,total)
        VALUES(p_chofer,c.id_configuracion_remuneracion,feriado_id,p_fecha,modalidad,trabajado,domingo,base,adicional,base+adicional)
        RETURNING * INTO r;
    ELSE
        UPDATE remuneracion_chofer SET trabajo_realizado=trabajado,importe_base=base,importe_adicional=adicional,total=base+adicional
            WHERE id_remuneracion_chofer=r.id_remuneracion_chofer RETURNING * INTO r;
    END IF;
    -- Los costos son asignaciones del total diario, no pagos adicionales.
    DELETE FROM costo_viaje cv USING viaje v WHERE cv.id_viaje=v.id_viaje
        AND cv.id_remuneracion_chofer=r.id_remuneracion_chofer AND v.estado='ANULADO' AND NOT v.conservar_costos;
    INSERT INTO costo_viaje(id_viaje,tipo_costo,valor,descripcion,id_remuneracion_chofer)
    SELECT id_viaje,'CHOFER',
        (div(r.total*100,n) + CASE WHEN posicion<=mod(r.total*100,n) THEN 1 ELSE 0 END)/100,
        'Asignación de la remuneración diaria',r.id_remuneracion_chofer
    FROM (SELECT id_viaje,COUNT(*) OVER () AS n,ROW_NUMBER() OVER (ORDER BY id_viaje) AS posicion
        FROM viaje WHERE id_chofer=p_chofer AND fecha_inicio::date=p_fecha AND (estado='REGISTRADO' OR conservar_costos)) viajes
    ON CONFLICT (id_viaje,id_remuneracion_chofer) DO UPDATE SET valor=EXCLUDED.valor;
    RETURN r.id_remuneracion_chofer;
END;
$$;
CREATE OR REPLACE VIEW combustible_movimiento AS
 SELECT c.id_vehiculo,c.fecha_inicio fecha,'APERTURA'::text tipo,c.id_vehiculo referencia,
 c.saldo_inicial::numeric galones,'Saldo inicial'::text descripcion FROM combustible_control c
 UNION ALL
 SELECT a.id_vehiculo,a.fecha_hora::date,'ABASTECIMIENTO',a.id_abastecimiento_combustible,
 a.galones,'Factura '||COALESCE(a.numero_comprobante,'—') FROM abastecimiento_combustible a
 JOIN combustible_control c ON c.id_vehiculo=a.id_vehiculo WHERE a.estado='REGISTRADO' AND a.fecha_hora>=c.fecha_inicio
 UNION ALL
 SELECT v.id_vehiculo,v.fecha_inicio::date,'CONSUMO ESTIMADO',v.id_viaje,-cv.galones_estimados,'Viaje '||v.id_viaje
 FROM viaje v JOIN costo_viaje cv USING(id_viaje) JOIN combustible_control c ON c.id_vehiculo=v.id_vehiculo
 WHERE (v.estado='REGISTRADO' OR v.conservar_costos) AND cv.tipo_costo='COMBUSTIBLE' AND v.fecha_inicio>=c.fecha_inicio
 UNION ALL SELECT a.id_vehiculo,a.fecha,'AJUSTE',a.id_ajuste,a.diferencia,a.motivo FROM combustible_ajuste a;

CREATE FUNCTION proteger_costos_anulacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF NEW.estado='REGISTRADO' AND NOT NEW.conservar_costos THEN
  RAISE EXCEPTION 'Un viaje registrado conserva sus costos' USING ERRCODE='23514';
 END IF;
 IF NEW.estado='ANULADO' AND NOT NEW.conservar_costos AND (
 EXISTS(SELECT 1 FROM costo_resolucion r WHERE r.id_viaje=NEW.id_viaje AND r.estado='VIGENTE') OR
 (EXISTS(SELECT 1 FROM viatico_chofer vc JOIN costo_resolucion r USING(id_viatico_chofer)
 WHERE vc.id_chofer=NEW.id_chofer AND vc.fecha=NEW.fecha_inicio AND r.estado='VIGENTE')
 AND NOT EXISTS(SELECT 1 FROM viaje v WHERE v.id_viaje<>NEW.id_viaje AND v.id_chofer=NEW.id_chofer
 AND v.fecha_inicio=NEW.fecha_inicio AND (v.estado='REGISTRADO' OR v.conservar_costos)))) THEN
  RAISE EXCEPTION 'Corrija las resoluciones y documentos vigentes antes de retirar los costos'
  USING ERRCODE='23514',CONSTRAINT='viaje_costos_documentados';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER viaje_costos_guard BEFORE INSERT OR UPDATE OF estado,conservar_costos,kilometraje_efectivo ON viaje
 FOR EACH ROW EXECUTE FUNCTION proteger_costos_anulacion();
CREATE FUNCTION proteger_resolucion_viaje_anulado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF NEW.estado='VIGENTE' AND EXISTS(SELECT 1 FROM viaje WHERE id_viaje=NEW.id_viaje
 AND estado='ANULADO' AND NOT conservar_costos) THEN
  RAISE EXCEPTION 'El viaje fue declarado sin costos' USING ERRCODE='23514',CONSTRAINT='viaje_costos_documentados';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER resolucion_viaje_costos_guard BEFORE INSERT OR UPDATE ON costo_resolucion
 FOR EACH ROW EXECUTE FUNCTION proteger_resolucion_viaje_anulado();
CREATE FUNCTION proteger_estimacion_resuelta() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.tipo_costo='PEAJE' AND EXISTS(SELECT 1 FROM costo_resolucion WHERE id_viaje=OLD.id_viaje AND estado='VIGENTE')
 AND NOT EXISTS(SELECT 1 FROM costo_viaje WHERE id_viaje=OLD.id_viaje AND tipo_costo='PEAJE') THEN
  RAISE EXCEPTION 'No se puede eliminar el costo respaldado por una resolución vigente'
  USING ERRCODE='23514',CONSTRAINT='costo_resuelto_protegido';
 END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER costo_resuelto_guard AFTER DELETE OR UPDATE ON costo_viaje
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION proteger_estimacion_resuelta();

CREATE FUNCTION proteger_costo_sin_incurrir() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(72631,1);
 IF EXISTS(SELECT 1 FROM viaje WHERE id_viaje=NEW.id_viaje AND estado='ANULADO' AND NOT conservar_costos) THEN
  RAISE EXCEPTION 'El viaje fue declarado sin costos' USING ERRCODE='23514',CONSTRAINT='viaje_costos_documentados';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER costo_viaje_incurrido_guard BEFORE INSERT OR UPDATE ON costo_viaje
 FOR EACH ROW EXECUTE FUNCTION proteger_costo_sin_incurrir();
