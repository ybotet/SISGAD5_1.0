package config

import (
	"fmt"
	"os"
)

// GetJWTSecret retorna el secreto JWT desde las variables de entorno.
func GetJWTSecret() string {
	return os.Getenv("JWT_SECRET")
}

// GetGatewayURL retorna la URL base del API Gateway.
func GetGatewayURL() string {
	url := os.Getenv("GATEWAY_URL")
	if url == "" {
		return "http://localhost:5000"
	}
	return url
}

// GetServiceJWTSecret retorna el secreto JWT para comunicación servicio-a-servicio.
func GetServiceJWTSecret() string {
	return os.Getenv("SERVICE_JWT_SECRET")
}

// ValidarEnv verifica que las variables de entorno críticas estén definidas
// y cumplan con los requisitos mínimos de seguridad.
// Falla al arranque si JWT_SECRET falta o tiene menos de 32 caracteres.
func ValidarEnv() error {
	jwtSecret := GetJWTSecret()
	if jwtSecret == "" {
		return fmt.Errorf("JWT_SECRET no está definida en las variables de entorno")
	}
	if len(jwtSecret) < 32 {
		return fmt.Errorf("JWT_SECRET debe tener al menos 32 caracteres (tiene %d)", len(jwtSecret))
	}
	return nil
}
