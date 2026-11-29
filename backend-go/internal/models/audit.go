package models

import (
	"time"

	"github.com/google/uuid"
)

// AuditLogItem represents a read-only projection of an audit_log entry for the admin dashboard.
type AuditLogItem struct {
	ID         uuid.UUID  `json:"id"`
	ActorID    *uuid.UUID `json:"actor_id"`
	ActorRole  string     `json:"actor_role"`
	Action     string     `json:"action"`
	EntityType string     `json:"entity_type"`
	EntityID   *uuid.UUID `json:"entity_id"`
	CreatedAt  time.Time  `json:"created_at"`
}
