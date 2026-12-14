package services

import (
	"errors"
	"fmt"
	"sync"
	"time"

	"github.com/ybotet/SISGAD5_1.0/backend-materiales-go/internal/clients"
	"github.com/ybotet/SISGAD5_1.0/backend-materiales-go/internal/models"
	"github.com/ybotet/SISGAD5_1.0/backend-materiales-go/internal/repositories/postgres"
)

type ConsumoService struct {
	repo           *postgres.ConsumoRepository
	materialRepo   *postgres.MaterialRepository
	asignacionRepo *postgres.AsignacionRepository
	gatewayClient  *clients.GatewayClient
}

func NewConsumoService(
	repo *postgres.ConsumoRepository,
	materialRepo *postgres.MaterialRepository,
	asignacionRepo *postgres.AsignacionRepository,
) *ConsumoService {
	return &ConsumoService{
		repo:           repo,
		materialRepo:   materialRepo,
		asignacionRepo: asignacionRepo,
		gatewayClient:  clients.NewGatewayClient(),
	}
}

// CrearConsumo maneja la lógica de negocio para consumos (versión legacy, sin callback)
func (s *ConsumoService) CrearConsumo(consumo *models.Consumo) error {
	return s.crearConsumoInterno(consumo, nil)
}

// CrearConsumoConCallback crea un consumo y notifica al Gateway si hay id_queja
func (s *ConsumoService) CrearConsumoConCallback(req *models.ConsumoRequest) (*clients.NotificacionCompletacionResponse, error) {
	consumo := req.ToConsumo()
	if req.FechaConsumo != nil {
		consumo.FechaConsumo = *req.FechaConsumo
	} else {
		consumo.FechaConsumo = time.Now()
	}

	if err := s.crearConsumoInterno(consumo, nil); err != nil {
		return nil, err
	}

	// Callback al Gateway DESPUÉS del commit (fuera de la transacción)
	if req.IDQueja != nil && *req.IDQueja > 0 {
		return s.gatewayClient.NotificarCompletacionConResultado(consumo.IDTrabajo, *req.IDQueja, "materiales", "consumo"), nil
	}

	return &clients.NotificacionCompletacionResponse{
		Success:         true,
		QuejaCompletada: false,
	}, nil
}

func (s *ConsumoService) crearConsumoInterno(consumo *models.Consumo, _ *int) error {
	// Validaciones básicas
	if consumo.IDTrabajo <= 0 {
		return errors.New("el ID del trabajo es requerido")
	}
	if consumo.IDTrabajador <= 0 {
		return errors.New("el ID del trabajador es requerido")
	}
	if len(consumo.Detalles) == 0 {
		return errors.New("el consumo debe tener al menos un material")
	}

	// Validar cada detalle
	for i, detalle := range consumo.Detalles {
		if err := s.validarDetalleConsumo(&detalle); err != nil {
			return fmt.Errorf("detalle %d: %w", i+1, err)
		}
	}

	// Obtener precio del material y verificar stock en paralelo
	type res struct {
		idx    int
		precio float64
		err    error
	}

	ch := make(chan res, len(consumo.Detalles))
	var wg sync.WaitGroup
	for i := range consumo.Detalles {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			detalle := &consumo.Detalles[i]
			material, err := s.materialRepo.GetByID(detalle.IDMaterial)
			if err != nil {
				ch <- res{idx: i, err: fmt.Errorf("error obteniendo material %d: %w", detalle.IDMaterial, err)}
				return
			}
			if material == nil {
				ch <- res{idx: i, err: fmt.Errorf("material %d no encontrado", detalle.IDMaterial)}
				return
			}
			ch <- res{idx: i, precio: material.Precio, err: nil}
		}(i)
	}

	go func() {
		wg.Wait()
		close(ch)
	}()

	for r := range ch {
		if r.err != nil {
			return r.err
		}
		consumo.Detalles[r.idx].CostoUnitario = r.precio
	}

	// Guardar
	return s.repo.CrearConsumoConDetalles(consumo)
}

// validarDetalleConsumo valida un detalle individual
func (s *ConsumoService) validarDetalleConsumo(d *models.ConsumoDetalle) error {
    if d.IDMaterial <= 0 {
        return errors.New("ID de material inválido")
    }
    if d.Cantidad <= 0 {
        return errors.New("la cantidad debe ser mayor a cero")
    }
    return nil
}

// verificarStockAsignacion comprueba si el material está disponible en la asignación
func (s *ConsumoService) verificarStockAsignacion(asignacionID, materialID, cantidad int) error {
    _ = asignacionID // Placeholder: aquí iría la lógica para verificar el stock restante en la asignación.
    _ = materialID
    _ = cantidad

    // Obtener asignaciones del trabajador
    asignaciones, err := s.asignacionRepo.ObtenerAsignacionesPorTrabajador(0) // Necesitaríamos trabajadorID
    if err != nil {
        return fmt.Errorf("error verificando asignaciones: %w", err)
    }
    if asignaciones == nil {
        return errors.New("no se encontraron asignaciones para el trabajador")
    }
    
    // Este método requeriría más lógica: buscar la asignación específica,
    // calcular consumos previos, etc. Lo dejamos como placeholder por ahora.
    
    return nil
}

func (s *ConsumoService) ObtenerConsumosPorTrabajo(trabajoID int) ([]models.Consumo, error){
    if trabajoID <= 0 {
        return nil, errors.New("Id del trabajo invalido")
    }
    consumos, err := s.repo.ObtenerConsumosPorTrabajo(trabajoID)
    if err != nil {
        // 3. Manejar el error del repositorio
        return nil, fmt.Errorf("error obteniendo consumos del trabajo %d: %w", trabajoID, err)
    }
        // 4. Si no hay consumos, devolvemos un slice vacío (no nil)
    if consumos == nil {
        consumos = []models.Consumo{}
    }
    
    // 5. Devolver los consumos encontrados
    return consumos, nil
}

func (s *ConsumoService) ObtenerConsumosPorTrabajador(trabajadorID int, desde, hasta time.Time) ([]models.Consumo, error) {
    if trabajadorID <= 0 {
        return nil, errors.New("Id del trabajador invalido")
    }
    consumos, err := s.repo.ObtenerConsumosPorTrabajador(trabajadorID, desde, hasta)
    if err != nil {
        return nil, fmt.Errorf("error obteniendo consumos del trabajador %d: %w", trabajadorID, err)
    }
    if consumos == nil {
        consumos = []models.Consumo{}
    }
    return consumos, nil
}

// obtener Todos los consumos (para admin)
func (s *ConsumoService) ObtenerTodosConsumos() ([]models.Consumo, error) {
    consumos, err := s.repo.ObtenerTodosConsumos()
    if err != nil {
        return nil, fmt.Errorf("error obteniendo todos los consumos: %w", err)
    }
    if consumos == nil {
        consumos = []models.Consumo{}
    }
    return consumos, nil
}

// ObtenerConsumoPorID obtiene un consumo con sus detalles por su ID
func (s *ConsumoService) ObtenerConsumoPorID(id int) (*models.Consumo, error) {
    if id <= 0 {
        return nil, errors.New("id de consumo inválido")
    }

    consumo, err := s.repo.ObtenerConsumoPorID(id)
    if err != nil {
        return nil, fmt.Errorf("error obteniendo consumo %d: %w", id, err)
    }
    if consumo == nil {
        return nil, nil
    }
    return consumo, nil
}
    

// // ObtenerDashboardTrabajador genera el dashboard completo para un trabajador
// func (s *ConsumoService) ObtenerDashboardTrabajador(
//     trabajadorID int,
//     diasReferencia int,
//     umbral float64,
// ) (*models.DashboardTrabajador, error) {
    
//     // 1. Obtener promedios
//     promedios, err := s.repo.CalcularPromedioConsumoTrabajador(trabajadorID, diasReferencia)
//     if err != nil {
//         return nil, fmt.Errorf("error calculando promedios: %w", err)
//     }
    
//     // 2. Obtener stock actual
//     stocks, err := s.repo.ObtenerStockActualTrabajador(trabajadorID)
//     if err != nil {
//         return nil, fmt.Errorf("error calculando stock: %w", err)
//     }
    
//     // 3. Generar alertas
//     alertas, err := s.repo.ObtenerAlertasStockBajo(trabajadorID, diasReferencia, umbral)
//     if err != nil {
//         return nil, fmt.Errorf("error generando alertas: %w", err)
//     }
    
//     // 4. Calcular resumen adicional
//     totalMateriales := len(stocks)
//     materialesConStock := 0
//     for _, s := range stocks {
//         if s.StockRestante > 0 {
//             materialesConStock++
//         }
//     }
    
//     dashboard := &models.DashboardTrabajador{
//         TrabajadorID:      trabajadorID,
//         FechaResumen:      time.Now(),
//         DiasReferencia:    diasReferencia,
//         UmbralAutonomia:   umbral,
//         PromediosConsumo:  promedios,
//         StockActual:       stocks,
//         Alertas:           alertas,
//         TotalAlertas:      len(alertas),
//         TotalMateriales:   totalMateriales,
//         MaterialesConStock: materialesConStock,
//     }
    
//     return dashboard, nil
// }