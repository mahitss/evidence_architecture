package store

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/mahitss/evidence_architecture/backend-go/internal/models"
)

// CorrectionStore manages anonymous correction_requests submissions.
type CorrectionStore struct {
	pool  *pgxpool.Pool
	audit *AuditStore
}

// CreateCorrectionInput holds validated fields for POST /api/v1/corrections.
type CreateCorrectionInput struct {
	CaseSlug              string
	EvidenceID            *uuid.UUID
	RequestType           string
	RequesterContactEmail string
	Description           string
	SupportingCitation    *string
}

// Create persists a correction_requests row with status='OPEN' (per frozen DB CHECK constraint)
// and appends an ANONYMOUS audit_log record in the same transaction.
func (cs *CorrectionStore) Create(ctx context.Context, in CreateCorrectionInput) (*models.CorrectionRequest, error) {
	tx, err := cs.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin create correction tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var caseID *uuid.UUID
	slug := strings.TrimSpace(in.CaseSlug)
	if slug != "" {
		var foundID uuid.UUID
		err := tx.QueryRow(ctx, `SELECT id FROM cases WHERE slug = $1 AND status = 'PUBLISHED'`, slug).Scan(&foundID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("lookup case slug %q for correction: %w", slug, err)
		}
		if err == nil {
			caseID = &foundID
		}
	}

	reqType := strings.TrimSpace(in.RequestType)
	if reqType == "" {
		reqType = "factual_correction"
	}
	contactEmail := strings.TrimSpace(in.RequesterContactEmail)
	if contactEmail == "" {
		contactEmail = "anonymous@no-contact.invalid"
	}

	ticketID := generateTicketID()

	const insertQuery = `
		INSERT INTO correction_requests (
			ticket_id,
			case_id,
			evidence_id,
			request_type,
			requester_contact_email,
			description,
			supporting_citation,
			status
		) VALUES ($1, $2, $3, $4, $5, $6, $7, 'OPEN')
		RETURNING
			id,
			ticket_id,
			case_id,
			evidence_id,
			request_type,
			requester_contact_email,
			description,
			supporting_citation,
			status,
			created_at
	`

	var rec models.CorrectionRequest
	if err := tx.QueryRow(
		ctx,
		insertQuery,
		ticketID,
		caseID,
		in.EvidenceID,
		reqType,
		contactEmail,
		strings.TrimSpace(in.Description),
		in.SupportingCitation,
	).Scan(
		&rec.ID,
		&rec.TicketID,
		&rec.CaseID,
		&rec.EvidenceID,
		&rec.RequestType,
		&rec.RequesterContactEmail,
		&rec.Description,
		&rec.SupportingCitation,
		&rec.Status,
		&rec.CreatedAt,
	); err != nil {
		return nil, fmt.Errorf("insert correction_requests: %w", err)
	}

	targetID := rec.ID
	if err := cs.audit.Append(ctx, tx, AuditEntry{
		Action:     "correction.submitted",
		ActorRole:  "ANONYMOUS",
		TargetType: "correction_request",
		TargetID:   &targetID,
		Metadata: map[string]any{
			"ticket_id":    rec.TicketID,
			"request_type": rec.RequestType,
			"has_case":     rec.CaseID != nil,
		},
	}); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit create correction tx: %w", err)
	}
	return &rec, nil
}

// List returns paginated correction_requests joined with optional case slug/title.
// Accepts both API convenience filter aliases ("RESOLVED", "DISMISSED") and native DB statuses.
func (cs *CorrectionStore) List(
	ctx context.Context,
	statusFilter string,
	limit, offset int,
) ([]models.CorrectionRequest, int, error) {
	if limit <= 0 {
		limit = 20
	}
	if limit > 100 {
		limit = 100
	}
	if offset < 0 {
		offset = 0
	}

	statuses, err := expandCorrectionStatusFilter(statusFilter)
	if err != nil {
		return nil, 0, err
	}

	var (
		total int
		rows  pgx.Rows
	)

	if len(statuses) == 0 {
		if err := cs.pool.QueryRow(ctx, `SELECT COUNT(*) FROM correction_requests`).Scan(&total); err != nil {
			return nil, 0, fmt.Errorf("count correction_requests: %w", err)
		}
		rows, err = cs.pool.Query(ctx, `
			SELECT
				cr.id,
				cr.ticket_id,
				cr.case_id,
				COALESCE(c.slug, ''),
				COALESCE(c.title, ''),
				cr.evidence_id,
				cr.request_type,
				cr.requester_contact_email,
				cr.description,
				cr.supporting_citation,
				cr.status,
				cr.resolution_note,
				cr.triaged_by,
				cr.triaged_at,
				cr.created_at
			FROM correction_requests cr
			LEFT JOIN cases c ON c.id = cr.case_id
			ORDER BY cr.created_at DESC
			LIMIT $1 OFFSET $2
		`, limit, offset)
	} else {
		if err := cs.pool.QueryRow(
			ctx,
			`SELECT COUNT(*) FROM correction_requests WHERE status = ANY($1)`,
			statuses,
		).Scan(&total); err != nil {
			return nil, 0, fmt.Errorf("count filtered correction_requests: %w", err)
		}
		rows, err = cs.pool.Query(ctx, `
			SELECT
				cr.id,
				cr.ticket_id,
				cr.case_id,
				COALESCE(c.slug, ''),
				COALESCE(c.title, ''),
				cr.evidence_id,
				cr.request_type,
				cr.requester_contact_email,
				cr.description,
				cr.supporting_citation,
				cr.status,
				cr.resolution_note,
				cr.triaged_by,
				cr.triaged_at,
				cr.created_at
			FROM correction_requests cr
			LEFT JOIN cases c ON c.id = cr.case_id
			WHERE cr.status = ANY($1)
			ORDER BY cr.created_at DESC
			LIMIT $2 OFFSET $3
		`, statuses, limit, offset)
	}
	if err != nil {
		return nil, 0, fmt.Errorf("list correction_requests: %w", err)
	}
	defer rows.Close()

	items := make([]models.CorrectionRequest, 0, limit)
	for rows.Next() {
		var rec models.CorrectionRequest
		if err := rows.Scan(
			&rec.ID,
			&rec.TicketID,
			&rec.CaseID,
			&rec.CaseSlug,
			&rec.CaseTitle,
			&rec.EvidenceID,
			&rec.RequestType,
			&rec.RequesterContactEmail,
			&rec.Description,
			&rec.SupportingCitation,
			&rec.Status,
			&rec.ResolutionNote,
			&rec.TriagedBy,
			&rec.TriagedAt,
			&rec.CreatedAt,
		); err != nil {
			return nil, 0, fmt.Errorf("scan correction_requests row: %w", err)
		}
		items = append(items, rec)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("iterate correction_requests: %w", err)
	}
	return items, total, nil
}

// UpdateStatus triages a correction request (RESOLVED/DISMISSED or native DB status),
// records resolution notes and admin actor, and appends an audit_log entry atomically.
func (cs *CorrectionStore) UpdateStatus(
	ctx context.Context,
	id uuid.UUID,
	actorID uuid.UUID,
	status string,
	notes string,
) (*models.CorrectionRequest, error) {
	dbStatus, err := mapCorrectionUpdateStatus(status)
	if err != nil {
		return nil, err
	}

	tx, err := cs.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin update correction tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	const updateQuery = `
		UPDATE correction_requests cr
		SET
			status = $2,
			resolution_note = $3,
			triaged_by = $4,
			triaged_at = NOW()
		WHERE cr.id = $1
		RETURNING
			cr.id,
			cr.ticket_id,
			cr.case_id,
			COALESCE((SELECT slug FROM cases WHERE id = cr.case_id), ''),
			COALESCE((SELECT title FROM cases WHERE id = cr.case_id), ''),
			cr.evidence_id,
			cr.request_type,
			cr.requester_contact_email,
			cr.description,
			cr.supporting_citation,
			cr.status,
			cr.resolution_note,
			cr.triaged_by,
			cr.triaged_at,
			cr.created_at
	`

	trimmedNotes := strings.TrimSpace(notes)
	var rec models.CorrectionRequest
	if err := tx.QueryRow(ctx, updateQuery, id, dbStatus, trimmedNotes, actorID).Scan(
		&rec.ID,
		&rec.TicketID,
		&rec.CaseID,
		&rec.CaseSlug,
		&rec.CaseTitle,
		&rec.EvidenceID,
		&rec.RequestType,
		&rec.RequesterContactEmail,
		&rec.Description,
		&rec.SupportingCitation,
		&rec.Status,
		&rec.ResolutionNote,
		&rec.TriagedBy,
		&rec.TriagedAt,
		&rec.CreatedAt,
	); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, fmt.Errorf("correction %s: %w", id, ErrNotFound)
		}
		return nil, fmt.Errorf("update correction %s: %w", id, err)
	}

	targetID := rec.ID
	if err := cs.audit.Append(ctx, tx, AuditEntry{
		Action:     "correction.triaged",
		ActorID:    &actorID,
		ActorRole:  "ADMIN",
		TargetType: "correction_request",
		TargetID:   &targetID,
		Metadata: map[string]any{
			"ticket_id": rec.TicketID,
			"status":    rec.Status,
			"notes":     trimmedNotes,
		},
	}); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit update correction tx: %w", err)
	}
	return &rec, nil
}

func expandCorrectionStatusFilter(raw string) ([]string, error) {
	norm := strings.ToUpper(strings.TrimSpace(raw))
	switch norm {
	case "", "ALL":
		return nil, nil
	case "OPEN":
		return []string{"OPEN"}, nil
	case "UNDER_REVIEW":
		return []string{"UNDER_REVIEW"}, nil
	case "RESOLVED":
		return []string{"RESOLVED_UPDATED", "RESOLVED_NO_CHANGE"}, nil
	case "RESOLVED_UPDATED":
		return []string{"RESOLVED_UPDATED"}, nil
	case "RESOLVED_NO_CHANGE":
		return []string{"RESOLVED_NO_CHANGE"}, nil
	case "DISMISSED", "SPAM_DISMISSED":
		return []string{"SPAM_DISMISSED"}, nil
	default:
		return nil, fmt.Errorf("invalid correction status filter %q", raw)
	}
}

func mapCorrectionUpdateStatus(raw string) (string, error) {
	norm := strings.ToUpper(strings.TrimSpace(raw))
	switch norm {
	case "RESOLVED", "RESOLVED_UPDATED":
		return "RESOLVED_UPDATED", nil
	case "RESOLVED_NO_CHANGE":
		return "RESOLVED_NO_CHANGE", nil
	case "DISMISSED", "SPAM_DISMISSED":
		return "SPAM_DISMISSED", nil
	case "UNDER_REVIEW":
		return "UNDER_REVIEW", nil
	default:
		return "", fmt.Errorf("invalid correction status %q: must be RESOLVED or DISMISSED", raw)
	}
}

func generateTicketID() string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return fmt.Sprintf("COR-%s-%s", time.Now().UTC().Format("20060102"), strings.ToUpper(hex.EncodeToString(b)))
}
