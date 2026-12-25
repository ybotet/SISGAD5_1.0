package postgres

import (
	"fmt"

	"github.com/ybotet/SISGAD5_1.0/backend-materiales-go/internal/models"
	"gorm.io/gorm"
)

type DeclaracionSinMaterialesRepository struct {
	db *gorm.DB
}

func NewDeclaracionSinMaterialesRepository() *DeclaracionSinMaterialesRepository {
	return &DeclaracionSinMaterialesRepository{db: DB}
}

// Crear guarda una declaración de "sin materiales"
func (r *DeclaracionSinMaterialesRepository) Crear(decl *models.DeclaracionSinMateriales) error {
	return r.db.Create(decl).Error
}

// ObtenerPorTrabajo busca si ya existe una declaración para un trabajo
func (r *DeclaracionSinMaterialesRepository) ObtenerPorTrabajo(trabajoID int) (*models.DeclaracionSinMateriales, error) {
	var decl models.DeclaracionSinMateriales
	err := r.db.Where("id_trabajo = ?", trabajoID).First(&decl).Error
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			return nil, nil
		}
		return nil, fmt.Errorf("error obteniendo declaración: %w", err)
	}
	return &decl, nil
}

// ObtenerPorTrabajos busca declaraciones para múltiples trabajos
func (r *DeclaracionSinMaterialesRepository) ObtenerPorTrabajos(trabajoIDs []int) ([]models.DeclaracionSinMateriales, error) {
	if len(trabajoIDs) == 0 {
		return []models.DeclaracionSinMateriales{}, nil
	}
	var declaraciones []models.DeclaracionSinMateriales
	err := r.db.Where("id_trabajo IN ?", trabajoIDs).Find(&declaraciones).Error
	if err != nil {
		return nil, fmt.Errorf("error obteniendo declaraciones: %w", err)
	}
	return declaraciones, nil
}