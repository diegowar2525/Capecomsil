ALTER TABLE costo_resolucion
 ADD COLUMN motivo_reapertura text,
 ADD COLUMN fecha_reapertura timestamptz,
 ADD COLUMN id_usuario_reapertura integer REFERENCES usuario(id_usuario);
