package handlers

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"

	"github.com/gorilla/mux"
	"github.com/ybotet/SISGAD5_1.0/backend-materiales-go/internal/models"
	"github.com/ybotet/SISGAD5_1.0/backend-materiales-go/internal/services"
)

type DeclaracionSinMaterialesHandler struct {
	service *services.DeclaracionSinMaterialesService
}

func NewDeclaracionSinMaterialesHandler(service *services.DeclaracionSinMaterialesService) *DeclaracionSinMaterialesHandler {
	return &DeclaracionSinMaterialesHandler{service: service}
}

// CrearDeclaracion godoc
// @Summary Declara que un trabajo no consumió materiales
// @Tags Declaraciones Sin Materiales
// @Accept json
// @Param id path int true "ID del trabajo"
// @Param declaracion body models.DeclaracionSinMaterialesRequest true "Datos de la declaración"
// @Success 201 {object} map[string]interface{} "Declaración creada + resultado callback"
// @Failure 400 {string} string "Error de validación"
// @Failure 409 {string} string "Ya existe declaración para este trabajo"
// @Failure 500 {string} string "Error interno"
// @Router /trabajos/{id}/sin-materiales [post]
func (h *DeclaracionSinMaterialesHandler) CrearDeclaracion(w http.ResponseWriter, r *http.Request) {
	vars := mux.Vars(r)
	trabajoID, err := strconv.Atoi(vars["id"])
	if err != nil {
		http.Error(w, "ID de trabajo inválido", http.StatusBadRequest)
		return
	}

	var req models.DeclaracionSinMaterialesRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "JSON inválido: "+err.Error(), http.StatusBadRequest)
		return
	}

	// Sobrescribir id_trabajo con el de la URL (seguridad)
	req.IDTrabajo = trabajoID

	decl, result, err := h.service.CrearDeclaracionConCallback(&req)
	if err != nil {
		status := http.StatusInternalServerError
		if err.Error() == "id_trabajo es requerido y debe ser > 0" ||
			err.Error() == "id_trabajador es requerido y debe ser > 0" {
			status = http.StatusBadRequest
		} else if err.Error() == "ya existe una declaración 'sin materiales' para este trabajo" {
			status = http.StatusConflict
		}
		http.Error(w, err.Error(), status)
		return
	}

	// Responder con la declaración creada + resultado del callback
	response := map[string]interface{}{
		"id_declaracion":    decl.ID,
		"id_trabajo":        decl.IDTrabajo,
		"id_trabajador":     decl.IDTrabajador,
		"observaciones":     decl.Observaciones,
		"created_at":        decl.CreatedAt,
		"queja_completada":  result.QuejaCompletada,
	}
	if result.Advertencia != "" {
		response["advertencia"] = result.Advertencia
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(response)
}

// ObtenerDeclaracionesPorTrabajos godoc
// @Summary Obtiene declaraciones "sin materiales" para múltiples trabajos
// @Tags Declaraciones Sin Materiales
// @Param trabajo_ids query string true "Lista de IDs de trabajo separados por coma"
// @Success 200 {array} models.DeclaracionSinMateriales
// @Failure 400 {string} string "trabajo_ids requerido"
// @Failure 500 {string} string "Error interno"
// @Router /trabajos/sin-materiales [get]
func (h *DeclaracionSinMaterialesHandler) ObtenerDeclaracionesPorTrabajos(w http.ResponseWriter, r *http.Request) {
	trabajoIDsStr := r.URL.Query().Get("trabajo_ids")
	if trabajoIDsStr == "" {
		http.Error(w, "trabajo_ids es requerido (ej: ?trabajo_ids=1,2,3)", http.StatusBadRequest)
		return
	}

	var trabajoIDs []int
	for _, idStr := range strings.Split(trabajoIDsStr, ",") {
		idStr = strings.TrimSpace(idStr)
		if idStr == "" {
			continue
		}
		id, err := strconv.Atoi(idStr)
		if err != nil {
			http.Error(w, "ID de trabajo inválido en lista: "+idStr, http.StatusBadRequest)
			return
		}
		trabajoIDs = append(trabajoIDs, id)
	}

	declaraciones, err := h.service.ObtenerDeclaracionesPorTrabajos(trabajoIDs)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(declaraciones)
}