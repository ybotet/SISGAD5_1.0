-- Migración: Crear tabla de declaraciones "sin materiales"
-- Fecha: 2026-12-11
-- Descripción: Tabla para registrar que un trabajo no requirió consumo de materiales

CREATE TABLE IF NOT EXISTS tb_declaraciones_sin_materiales (
    id_declaracion      SERIAL PRIMARY KEY,
    id_trabajo          INTEGER NOT NULL,
    id_trabajador       INTEGER NOT NULL,
    observaciones       TEXT,
    id_creado_por       INTEGER,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índice para consultas rápidas por trabajo
CREATE INDEX IF NOT EXISTS idx_declaraciones_sin_materiales_trabajo 
    ON tb_declaraciones_sin_materiales (id_trabajo);

-- Índice para consultas por trabajador
CREATE INDEX IF NOT EXISTS idx_declaraciones_sin_materiales_trabajador 
    ON tb_declaraciones_sin_materiales (id_trabajador);

-- Comentario de la tabla
COMMENT ON TABLE tb_declaraciones_sin_materiales IS 'Registro declarativo de trabajos que no consumieron materiales';
COMMENT ON COLUMN tb_declaraciones_sin_materiales.id_trabajo IS 'FK a tb_trabajo (dominio MP)';
COMMENT ON COLUMN tb_declaraciones_sin_materiales.id_trabajador IS 'Técnico que declara sin materiales';
COMMENT ON COLUMN tb_declaraciones_sin_materiales.id_creado_por IS 'Usuario que crea el registro (auditoría)';