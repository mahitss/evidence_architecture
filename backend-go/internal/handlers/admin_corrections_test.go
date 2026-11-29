package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"github.com/mahitss/evidence_architecture/backend-go/internal/auth"
	"github.com/mahitss/evidence_architecture/backend-go/internal/models"
	"github.com/mahitss/evidence_architecture/backend-go/internal/server/middleware"
	"github.com/mahitss/evidence_architecture/backend-go/internal/store"
)

type stubAdminCorrectionStore struct {
	listItems   []models.CorrectionRequest
	listTotal   int
	listErr     error
	lastStatus  string
	lastLimit   int
	lastOffset  int
	updateResp  *models.CorrectionRequest
	updateErr   error
	lastUpdID   uuid.UUID
	lastActorID uuid.UUID
	lastUpdStat string
	lastNotes   string
}

func (s *stubAdminCorrectionStore) List(
	_ context.Context,
	statusFilter string,
	limit, offset int,
) ([]models.CorrectionRequest, int, error) {
	s.lastStatus = statusFilter
	s.lastLimit = limit
	s.lastOffset = offset
	return s.listItems, s.listTotal, s.listErr
}

func (s *stubAdminCorrectionStore) UpdateStatus(
	_ context.Context,
	id, actorID uuid.UUID,
	status, notes string,
) (*models.CorrectionRequest, error) {
	s.lastUpdID = id
	s.lastActorID = actorID
	s.lastUpdStat = status
	s.lastNotes = notes
	if s.updateErr != nil {
		return nil, s.updateErr
	}
	return s.updateResp, nil
}

type stubAdminAuditReader struct {
	items     []models.AuditLogItem
	lastLimit int
	err       error
}

func (s *stubAdminAuditReader) ListRecent(_ context.Context, limit int) ([]models.AuditLogItem, error) {
	s.lastLimit = limit
	return s.items, s.err
}

func withAdminAuthContext(r *http.Request, actorID uuid.UUID) *http.Request {
	claims := auth.Claims{
		Subject: actorID.String(),
	}
	return r.WithContext(middleware.WithClaims(r.Context(), claims))
}

func TestAdminCorrectionsList_SuccessAndStatusFilter(t *testing.T) {
	actorID := uuid.New()
	caseID := uuid.New()
	corID := uuid.New()

	st := &stubAdminCorrectionStore{
		listItems: []models.CorrectionRequest{
			{
				ID:          corID,
				TicketID:    "COR-20260306-ABCD",
				CaseID:      &caseID,
				CaseSlug:    "enron-2001",
				RequestType: "FACTUAL_ERROR",
				Description: "Wrong exhibit date.",
				Status:      "OPEN",
				CreatedAt:   time.Now().UTC(),
			},
		},
		listTotal: 1,
	}

	h := NewAdminCorrectionsHandler(st)
	req := httptest.NewRequest(http.MethodGet, "/api/v1/admin/corrections?status=open&limit=10&offset=5", nil)
	req = withAdminAuthContext(req, actorID)
	rec := httptest.NewRecorder()

	h.List(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	if st.lastStatus != "OPEN" || st.lastLimit != 10 || st.lastOffset != 5 {
		t.Fatalf("unexpected store params: status=%q limit=%d offset=%d", st.lastStatus, st.lastLimit, st.lastOffset)
	}

	var resp adminCorrectionsListResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if resp.Total != 1 || len(resp.Items) != 1 || resp.Items[0].CaseSlug != "enron-2001" {
		t.Fatalf("unexpected payload: %+v", resp)
	}
}

func TestAdminCorrectionsList_InvalidStatusReturns400(t *testing.T) {
	h := NewAdminCorrectionsHandler(&stubAdminCorrectionStore{})
	req := httptest.NewRequest(http.MethodGet, "/api/v1/admin/corrections?status=BOGUS", nil)
	req = withAdminAuthContext(req, uuid.New())
	rec := httptest.NewRecorder()

	h.List(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400, got %d", rec.Code)
	}
}

func TestAdminCorrectionsUpdate_ResolveAndDismiss(t *testing.T) {
	actorID := uuid.New()
	corID := uuid.New()
	note := "Updated docket citation."

	st := &stubAdminCorrectionStore{
		updateResp: &models.CorrectionRequest{
			ID:             corID,
			TicketID:       "COR-20260306-ABCD",
			Status:         "RESOLVED_UPDATED",
			ResolutionNote: &note,
			TriagedBy:      &actorID,
		},
	}

	h := NewAdminCorrectionsHandler(st)
	r := chi.NewRouter()
	r.Put("/api/v1/admin/corrections/{id}", h.Update)

	body := bytes.NewBufferString(`{"status":"RESOLVED","notes":"Updated docket citation."}`)
	req := httptest.NewRequest(http.MethodPut, "/api/v1/admin/corrections/"+corID.String(), body)
	req = withAdminAuthContext(req, actorID)
	rec := httptest.NewRecorder()

	r.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
	}
	if st.lastUpdID != corID || st.lastActorID != actorID || st.lastUpdStat != "RESOLVED" || st.lastNotes != note {
		t.Fatalf("unexpected update call: id=%s actor=%s status=%q notes=%q", st.lastUpdID, st.lastActorID, st.lastUpdStat, st.lastNotes)
	}
}

func TestAdminCorrectionsUpdate_ValidationAndNotFound(t *testing.T) {
	actorID := uuid.New()
	corID := uuid.New()
	st := &stubAdminCorrectionStore{updateErr: store.ErrNotFound}
	h := NewAdminCorrectionsHandler(st)

	r := chi.NewRouter()
	r.Put("/api/v1/admin/corrections/{id}", h.Update)

	// Missing notes -> 400
	req := httptest.NewRequest(
		http.MethodPut,
		"/api/v1/admin/corrections/"+corID.String(),
		bytes.NewBufferString(`{"status":"DISMISSED","notes":"   "}`),
	)
	req = withAdminAuthContext(req, actorID)
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, req)
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for empty notes, got %d", rec.Code)
	}

	// Valid request but not found -> 404
	req2 := httptest.NewRequest(
		http.MethodPut,
		"/api/v1/admin/corrections/"+corID.String(),
		bytes.NewBufferString(`{"status":"DISMISSED","notes":"Spam submission."}`),
	)
	req2 = withAdminAuthContext(req2, actorID)
	rec2 := httptest.NewRecorder()
	r.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for unknown correction, got %d", rec2.Code)
	}
}

func TestAdminAuditListRecent(t *testing.T) {
	actorID := uuid.New()
	auditReader := &stubAdminAuditReader{
		items: []models.AuditLogItem{
			{
				ID:         uuid.New(),
				ActorID:    &actorID,
				ActorRole:  "ADMIN",
				Action:     "case.created",
				EntityType: "case",
				CreatedAt:  time.Now().UTC(),
			},
		},
	}

	h := NewAdminAuditHandler(auditReader)
	req := httptest.NewRequest(http.MethodGet, "/api/v1/admin/audit?limit=5", nil)
	req = withAdminAuthContext(req, actorID)
	rec := httptest.NewRecorder()

	h.ListRecent(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if auditReader.lastLimit != 5 {
		t.Fatalf("expected limit 5, got %d", auditReader.lastLimit)
	}
}
