package clients

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/ybotet/SISGAD5_1.0/backend-materiales-go/internal/config"
)

type GatewayClient struct {
	httpClient *http.Client
	baseURL    string
	serviceJWT string
}

type NotificacionCompletacionRequest struct {
	IDQueja int    `json:"id_queja"`
	Origen  string `json:"origen"`  // "materiales"
	Tipo    string `json:"tipo"`    // "consumo" | "sin_materiales"
}

type NotificacionCompletacionResponse struct {
	Success        bool   `json:"success"`
	QuejaCompletada bool  `json:"queja_completada"`
	Advertencia    string `json:"advertencia,omitempty"`
}

func NewGatewayClient() *GatewayClient {
	return &GatewayClient{
		httpClient: &http.Client{
			Timeout: 5 * time.Second,
		},
		baseURL:    config.GetGatewayURL(),
		serviceJWT: config.GetServiceJWTSecret(),
	}
}

// NotificarCompletacion llama al Gateway para notificar que un trabajo ha finalizado su consumo/declaración
func (c *GatewayClient) NotificarCompletacion(idTrabajo int, idQueja int, origen string, tipo string) error {
	if idQueja <= 0 {
		return nil // No hay queja asociada, no hacer callback
	}

	url := fmt.Sprintf("%s/api/mp/queja/completar-por-trabajo/%d", c.baseURL, idTrabajo)

	reqBody := NotificacionCompletacionRequest{
		IDQueja: idQueja,
		Origen:  origen,
		Tipo:    tipo,
	}

	jsonBody, err := json.Marshal(reqBody)
	if err != nil {
		return fmt.Errorf("error serializando request: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, "PATCH", url, bytes.NewBuffer(jsonBody))
	if err != nil {
		return fmt.Errorf("error creando request: %w", err)
	}

	req.Header.Set("Content-Type", "application/json")
	if c.serviceJWT != "" {
		req.Header.Set("Authorization", "Bearer "+c.serviceJWT)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("error de red llamando al Gateway: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 500 {
		return fmt.Errorf("Gateway error HTTP %d", resp.StatusCode)
	}

	if resp.StatusCode == 409 {
		// Queja no está en estado Cerrada - no es error de red, pero informamos
		return fmt.Errorf("queja no completable (estado incorrecto): HTTP 409")
	}

	if resp.StatusCode >= 400 {
		return fmt.Errorf("Gateway error HTTP %d", resp.StatusCode)
	}

	return nil
}

// NotificarCompletacionConResultado llama al Gateway y devuelve información detallada del resultado
func (c *GatewayClient) NotificarCompletacionConResultado(idTrabajo int, idQueja int, origen string, tipo string) *NotificacionCompletacionResponse {
	err := c.NotificarCompletacion(idTrabajo, idQueja, origen, tipo)
	if err != nil {
		return &NotificacionCompletacionResponse{
			Success:        true, // El consumo/declaración sí se registró
			QuejaCompletada: false,
			Advertencia:    "El consumo se registró pero no se pudo completar la queja automáticamente: " + err.Error(),
		}
	}
	return &NotificacionCompletacionResponse{
		Success:         true,
		QuejaCompletada: true,
	}
}