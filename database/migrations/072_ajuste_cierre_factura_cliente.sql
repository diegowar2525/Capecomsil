BEGIN;

ALTER TABLE factura
    ADD COLUMN importe_ajuste_cierre numeric(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN fecha_ajuste_cierre timestamptz,
    ADD COLUMN motivo_ajuste_cierre varchar(150),
    ADD COLUMN usuario_ajuste_cierre integer,
    ADD CONSTRAINT factura_usuario_ajuste_cierre_fkey FOREIGN KEY (usuario_ajuste_cierre) REFERENCES usuario(id_usuario),
    ADD CONSTRAINT factura_ajuste_cierre_check CHECK (
        (importe_ajuste_cierre = 0 AND fecha_ajuste_cierre IS NULL
            AND motivo_ajuste_cierre IS NULL AND usuario_ajuste_cierre IS NULL)
        OR (importe_ajuste_cierre > 0 AND importe_ajuste_cierre * 20 < valor_neto
            AND fecha_ajuste_cierre IS NOT NULL AND NULLIF(btrim(motivo_ajuste_cierre), '') IS NOT NULL
            AND usuario_ajuste_cierre IS NOT NULL)
    );

CREATE OR REPLACE FUNCTION proteger_factura_cliente() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM pg_advisory_xact_lock(72631,1);
    IF TG_OP='DELETE' THEN
        RAISE EXCEPTION 'Las facturas se anulan, no se eliminan' USING ERRCODE='23514', CONSTRAINT='factura_cliente_historial';
    END IF;
    IF TG_OP='INSERT' AND NEW.importe_ajuste_cierre <> 0 THEN
        RAISE EXCEPTION 'El ajuste se registra después de emitir la factura' USING ERRCODE='23514', CONSTRAINT='factura_ajuste_cierre_check';
    END IF;
    IF TG_OP='UPDATE' AND OLD.estado='REGISTRADA' AND OLD.importe_ajuste_cierre=0
        AND NEW.importe_ajuste_cierre > 0
        AND (to_jsonb(NEW)-ARRAY['importe_ajuste_cierre','fecha_ajuste_cierre','motivo_ajuste_cierre','usuario_ajuste_cierre']) IS NOT DISTINCT FROM
            (to_jsonb(OLD)-ARRAY['importe_ajuste_cierre','fecha_ajuste_cierre','motivo_ajuste_cierre','usuario_ajuste_cierre']) THEN
        IF NEW.importe_ajuste_cierre <> OLD.valor_neto - OLD.importe_pagado_previo -
            COALESCE((SELECT SUM(monto) FROM pago WHERE id_factura=OLD.id_factura AND estado='REGISTRADO'),0) THEN
            RAISE EXCEPTION 'El ajuste debe coincidir con el saldo pendiente' USING ERRCODE='23514', CONSTRAINT='factura_ajuste_cierre_check';
        END IF;
        RETURN NEW;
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

COMMIT;
