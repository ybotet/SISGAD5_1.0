package services

import (
	"errors"

	"github.com/ybotet/SISGAD5_1.0/backend-materiales-go/internal/clients"
	"github.com/ybotet/SISGAD5_1.0/backend-materiales-go/internal/models"
	"github.com/ybotet/SISGAD5_1.0/backend-materiales-go/internal/repositories/postgres"
)

type DeclaracionSinMaterialesService struct {
	repo          *postgres.DeclaracionSinMaterialesRepository
	gatewayClient *clients.GatewayClient
}

func NewDeclaracionSinMaterialesService(repo *postgres.DeclaracionSinMaterialesRepository) *DeclaracionSinMaterialesService {
	return &DeclaracionSinMaterialesService{
		repo:          repo,
		gatewayClient: clients.NewGatewayClient(),
	}
}

// CrearDeclaracion registra que un trabajo no necesitó materiales
func (s *DeclaracionSinMaterialesService) CrearDeclaracion(req *models.DeclaracionSinMaterialesRequest) (*models.DeclaracionSinMateriales, error) {
	// Validaciones
	if req.IDTrabajo <= 0 {
		return nil, errors.New("id_trabajo es requerido y debe ser > 0")
	}
	if req.IDTrabajador <= 0 {
		return nil, errors.New("id_trabajador es requerido y debe ser > 0")
	}

	// Verificar si ya existe declaración para este trabajo
	existente, err := s.repo.ObtenerPorTrabajo(req.IDTrabajo)
	if err != nil {
		return nil, err
	}
	if existente != nil {
		return nil, errors.New("ya existe una declaración 'sin materiales' para este trabajo")
	}

	decl := &models.DeclaracionSinMateriales{
		IDTrabajo:     req.IDTrabajo,
		IDTrabajador:  req.IDTrabajador,
		Observaciones: req.Observaciones,
		IDCreadoPor:   req.IDCreadoPor,
	}

	if err := s.repo.Crear(decl); err != nil {
		return nil, err
	}

	return decl, nil
}

// CrearDeclaracionConCallback crea la declaración y notifica al Gateway si hay id_queja
func (s *DeclaracionSinMaterialesService) CrearDeclaracionConCallback(req *models.DeclaracionSinMaterialesRequest) (*models.DeclaracionSinMateriales, *clients.NotificacionCompletacionResponse, error) {
	decl, err := s.CrearDeclaracion(req)
	if err != nil {
		return nil, nil, err
	}

	// Callback al Gateway DESPUÉS del commit (fuera de la transacción)
	if req.IDQueja != nil && *req.IDQueja > 0 {
		result := s.gatewayClient.NotificarCompletacionConResultado(req.IDTrabajo, *req.IDQueja, "materiales", "sin_materiales")
		return decl, result, nil
	}

	return decl, &clients.NotificacionCompletacionResponse{
		Success:         true,
		QuejaCompletada: false,
	}, nil
}

// ObtenerDeclaracionesPorTrabajos busca declaraciones para una lista de trabajos
func (s *DeclaracionSinMaterialesService) ObtenerDeclaracionesPorTrabajos(trabajoIDs []int) ([]models.DeclaracionSinMateriales, error) {
	if len(trabajoIDs) == 0 {
		return []models.DeclaracionSinMateriales{}, nil
	}
	return s.repo.ObtenerPorTrabajos(trabajoIDs)
}