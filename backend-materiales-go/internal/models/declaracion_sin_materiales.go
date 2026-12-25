// models/declaracion_sin_materiales.go
package models

import (
	"time"
)

// DeclaracionSinMateriales representa la declaración de que un trabajo no consumió materiales
type DeclaracionSinMateriales struct {
	ID            int       `gorm:"primaryKey;column:id_declaracion;autoIncrement" json:"id"`
	IDTrabajo     int       `gorm:"column:id_trabajo" json:"id_trabajo"`
	IDTrabajador  int       `gorm:"column:id_trabajador" json:"id_trabajador"`
	Observaciones string    `gorm:"column:observaciones" json:"observaciones"`
	IDCreadoPor   *int      `gorm:"column:id_creado_por" json:"id_creado_por,omitempty"`
	CreatedAt     time.Time `gorm:"column:created_at" json:"created_at"`
	UpdatedAt     time.Time `gorm:"column:updated_at" json:"updated_at"`
}

// TableName especifica el nombre de la tabla en la BD
func (DeclaracionSinMateriales) TableName() string {
	return "tb_declaraciones_sin_materiales"
}

// DeclaracionSinMaterialesRequest es el payload de entrada (sin id_queja persistido)
type DeclaracionSinMaterialesRequest struct {
	IDTrabajo     int    `json:"id_trabajo" binding:"required"`
	IDTrabajador  int    `json:"id_trabajador" binding:"required"`
	Observaciones string `json:"observaciones"`
	IDCreadoPor   *int   `json:"id_creado_por,omitempty"`
	// IDQueja es SOLO para callback al Gateway, NO se persiste en BD
	IDQueja *int `json:"id_queja,omitempty" gorm:"-"`
}