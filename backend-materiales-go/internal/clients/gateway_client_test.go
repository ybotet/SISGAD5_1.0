package clients

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestGatewayClient_NotificarCompletacion_Success(t *testing.T) {
	// Servidor mock que responde 200
	mockServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "PATCH" {
			t.Errorf("Expected PATCH method, got %s", r.Method)
		}
		var req NotificacionCompletacionRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			t.Errorf("Error decoding request: %v", err)
		}
		if req.IDQueja != 123 {
			t.Errorf("Expected id_queja=123, got %d", req.IDQueja)
		}
		if req.Origen != "materiales" {
			t.Errorf("Expected origen=materiales, got %s", req.Origen)
		}
		if req.Tipo != "consumo" {
			t.Errorf("Expected tipo=consumo, got %s", req.Tipo)
		}
		w.WriteHeader(http.StatusOK)
		w.Write([]byte(`{"success":true,"queja_completada":true}`))
	}))
	defer mockServer.Close()

	// Cliente apuntando al mock server
	client := &GatewayClient{
		httpClient: &http.Client{Timeout: 5 * time.Second},
		baseURL:    mockServer.URL,
		serviceJWT: "",
	}

	err := client.NotificarCompletacion(456, 123, "materiales", "consumo")
	if err != nil {
		t.Errorf("Expected no error, got: %v", err)
	}
}

func TestGatewayClient_NotificarCompletacion_GatewayError(t *testing.T) {
	// Servidor mock que responde 500
	mockServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
	}))
	defer mockServer.Close()

	client := &GatewayClient{
		httpClient: &http.Client{Timeout: 5 * time.Second},
		baseURL:    mockServer.URL,
		serviceJWT: "",
	}

	err := client.NotificarCompletacion(456, 123, "materiales", "consumo")
	if err == nil {
		t.Error("Expected error for 500 response, got nil")
	}
}

func TestGatewayClient_NotificarCompletacion_QuejaNoCompletable(t *testing.T) {
	// Servidor mock que responde 409
	mockServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusConflict)
	}))
	defer mockServer.Close()

	client := &GatewayClient{
		httpClient: &http.Client{Timeout: 5 * time.Second},
		baseURL:    mockServer.URL,
		serviceJWT: "",
	}

	err := client.NotificarCompletacion(456, 123, "materiales", "consumo")
	if err == nil {
		t.Error("Expected error for 409 response, got nil")
	}
}

func TestGatewayClient_NotificarCompletacion_NoIdQueja(t *testing.T) {
	// No debe hacer ninguna llamada si id_queja <= 0
	client := &GatewayClient{
		httpClient: &http.Client{Timeout: 5 * time.Second},
		baseURL:    "http://invalid-url-that-should-not-be-called",
		serviceJWT: "",
	}

	err := client.NotificarCompletacion(456, 0, "materiales", "consumo")
	if err != nil {
		t.Errorf("Expected no error when id_queja=0, got: %v", err)
	}

	err = client.NotificarCompletacion(456, -1, "materiales", "consumo")
	if err != nil {
		t.Errorf("Expected no error when id_queja=-1, got: %v", err)
	}
}

func TestGatewayClient_NotificarCompletacionConResultado(t *testing.T) {
	// Test del wrapper que devuelve respuesta detallada
	mockServer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	}))
	defer mockServer.Close()

	client := &GatewayClient{
		httpClient: &http.Client{Timeout: 5 * time.Second},
		baseURL:    mockServer.URL,
		serviceJWT: "",
	}

	result := client.NotificarCompletacionConResultado(456, 123, "materiales", "consumo")
	if !result.Success {
		t.Error("Expected Success=true")
	}
	if !result.QuejaCompletada {
		t.Error("Expected QuejaCompletada=true")
	}
	if result.Advertencia != "" {
		t.Errorf("Expected empty Advertencia, got: %s", result.Advertencia)
	}

	// Test con error
	client2 := &GatewayClient{
		httpClient: &http.Client{Timeout: 5 * time.Second},
		baseURL:    "http://invalid-url",
		serviceJWT: "",
	}

	result2 := client2.NotificarCompletacionConResultado(456, 123, "materiales", "consumo")
	if !result2.Success {
		t.Error("Expected Success=true even on callback failure")
	}
	if result2.QuejaCompletada {
		t.Error("Expected QuejaCompletada=false on callback failure")
	}
	if result2.Advertencia == "" {
		t.Error("Expected Advertencia to be set on callback failure")
	}
}