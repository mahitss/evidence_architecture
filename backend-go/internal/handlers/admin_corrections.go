package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/mahitss/evidence_architecture/backend-go/internal/models"
	"github.com/mahitss/evidence_architecture/backend-go/internal/server/middleware"
	"github.com/mahitss/evidence_architecture/backend-go/internal/store"
)

// AdminCorrectionStore defines persistence operations for admin correction triage endpoints.
type AdminCorrectionStore interface {
	List(ctx context.Context, statusFilter string, limit, offset int) ([]models.CorrectionRequest, int, error)
	UpdateStatus(ctx context.Context, id, actorID uuid.UUID, status, notes string) (*models.CorrectionRequest, error)
}

// AdminAuditReader defines read-only access to recent audit_log entries.
type AdminAuditReader interface {
	ListRecent(ctx context.Context, limit int) ([]models.AuditLogItem, error)
}

// AdminCorrectionsHandler serves GET /api/v1/admin/corrections and PUT /api/v1/admin/corrections/{id}.
type AdminCorrectionsHandler struct {
	corrections AdminCorrectionStore
}

// NewAdminCorrectionsHandler constructs an AdminCorrectionsHandler.
func NewAdminCorrectionsHandler(corrections AdminCorrectionStore) *AdminCorrectionsHandler {
	return &AdminCorrectionsHandler{corrections: corrections}
}

type adminCorrectionsListResponse struct {
	Items  []models.CorrectionRequest `json:"items"`
	Total  int                        `json:"total"`
	Limit  int                        `json:"limit"`
	Offset int                        `json:"offset"`
}

var validCorrectionQueryStatuses = map[string]struct{}{
	"":                   {},
	"ALL":                {},
	"OPEN":               {},
	"UNDER_REVIEW":       {},
	"RESOLVED":           {},
	"RESOLVED_UPDATED":   {},
	"RESOLVED_NO_CHANGE": {},
	"DISMISSED":          {},
	"SPAM_DISMISSED":     {},
}

// List handles GET /api/v1/admin/corrections (JWT-authenticated, paginated, status-filterable).
func (h *AdminCorrectionsHandler) List(w http.ResponseWriter, r *http.Request) {
	if _, ok := adminActorIDFromRequest(w, r); !ok {
		return
	}

	statusParam := strings.ToUpper(strings.TrimSpace(r.URL.Query().Get("status")))
	if _, ok := validCorrectionQueryStatuses[statusParam]; !ok {
		middleware.WriteError(w, r, http.StatusBadRequest, "BAD_REQUEST", "invalid status filter")
		return
	}

	limit, offset := parsePagination(r, 20, 100)

	items, total, err := h.corrections.List(r.Context(), statusParam, limit, offset)
	if err != nil {
		middleware.WriteError(w, r, http.StatusServiceUnavailable, "SERVICE_UNAVAILABLE", "failed to list corrections")
		return
	}
	if items == nil {
		items = make([]models.CorrectionRequest, 0)
	}

	writeJSON(w, http.StatusOK, adminCorrectionsListResponse{
		Items:  items,
		Total:  total,
		Limit:  limit,
		Offset: offset,
	})
}

type updateCorrectionRequest struct {
	Status string `json:"status"`
	Notes  string `json:"notes"`
}

// Update handles PUT /api/v1/admin/corrections/{id} (JWT + Idempotency-Key).
// Updates status (RESOLVED or DISMISSED) + resolution notes and appends an audit_log entry.
func (h *AdminCorrectionsHandler) Update(w http.ResponseWriter, r *http.Request) {
	actorID, ok := adminActorIDFromRequest(w, r)
	if !ok {
		return
	}

	correctionID, err := uuid.Parse(chi.URLParam(r, "id"))
	if err != nil {
		middleware.WriteError(w, r, http.StatusBadRequest, "BAD_REQUEST", "invalid correction id")
		return
	}

	var req updateCorrectionRequest
	dec := json.NewDecoder(io.LimitReader(r.Body, maxAdminJSONBodyBytes))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&req); err != nil {
		middleware.WriteError(w, r, http.StatusBadRequest, "BAD_REQUEST", "invalid JSON request body")
		return
	}

	status := strings.ToUpper(strings.TrimSpace(req.Status))
	switch status {
	case "RESOLVED", "RESOLVED_UPDATED", "RESOLVED_NO_CHANGE", "DISMISSED", "SPAM_DISMISSED", "UNDER_REVIEW":
	default:
		middleware.WriteError(w, r, http.StatusBadRequest, "BAD_REQUEST", "status must be RESOLVED or DISMISSED")
		return
	}

	notes := strings.TrimSpace(req.Notes)
	if notes == "" {
		middleware.WriteError(w, r, http.StatusBadRequest, "BAD_REQUEST", "notes are required when resolving or dismissing a correction")
		return
	}

	updated, err := h.corrections.UpdateStatus(r.Context(), correctionID, actorID, status, notes)
	if err != nil {
		if errors.Is(err, store.ErrNotFound) {
			middleware.WriteError(w, r, http.StatusNotFound, "NOT_FOUND", "correction request not found")
			return
		}
		middleware.WriteError(w, r, http.StatusServiceUnavailable, "SERVICE_UNAVAILABLE", "failed to update correction request")
		return
	}

	writeJSON(w, http.StatusOK, updated)
}

// AdminAuditHandler serves GET /api/v1/admin/audit for the dashboard recent activity feed.
type AdminAuditHandler struct {
	audit AdminAuditReader
}

// NewAdminAuditHandler constructs an AdminAuditHandler.
func NewAdminAuditHandler(audit AdminAuditReader) *AdminAuditHandler {
	return &AdminAuditHandler{audit: audit}
}

type adminAuditListResponse struct {
	Items []models.AuditLogItem `json:"items"`
	Total int                   `json:"total"`
}

// ListRecent handles GET /api/v1/admin/audit.
func (h *AdminAuditHandler) ListRecent(w http.ResponseWriter, r *http.Request) {
	if _, ok := adminActorIDFromRequest(w, r); !ok {
		return
	}

	limit, _ := parsePagination(r, 5, 50)
	items, err := h.audit.ListRecent(r.Context(), limit)
	if err != nil {
		middleware.WriteError(w, r, http.StatusServiceUnavailable, "SERVICE_UNAVAILABLE", "failed to list audit log")
		return
	}
	if items == nil {
		items = make([]models.AuditLogItem, 0)
	}

	writeJSON(w, http.StatusOK, adminAuditListResponse{
		Items: items,
		Total: len(items),
	})
}

func parsePagination(r *http.Request, defaultLimit, maxLimit int) (int, int) {
	limit := defaultLimit
	if raw := strings.TrimSpace(r.URL.Query().Get("limit")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed > 0 {
			limit = parsed
		}
	}
	if limit > maxLimit {
		limit = maxLimit
	}
	offset := 0
	if raw := strings.TrimSpace(r.URL.Query().Get("offset")); raw != "" {
		if parsed, err := strconv.Atoi(raw); err == nil && parsed >= 0 {
			offset = parsed
		}
	}
	return limit, offset
}
