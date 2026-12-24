CREATE TABLE reviews (
    id uuid PRIMARY KEY,
    booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id),
    rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
    title varchar(100) CHECK (title IS NULL OR btrim(title) <> ''),
    content varchar(2000) NOT NULL CHECK (btrim(content) <> ''),
    status varchar(16) NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PUBLISHED','HIDDEN','WITHDRAWN')),
    version integer NOT NULL DEFAULT 0 CHECK (version >= 0),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL CHECK (updated_at >= created_at)
);

CREATE INDEX reviews_status_recent_idx ON reviews(status, created_at DESC, id DESC);
CREATE INDEX reviews_recent_idx ON reviews(created_at DESC, id DESC);
CREATE INDEX reviews_public_rating_idx ON reviews(rating, booking_id) WHERE status='PUBLISHED';

ALTER TABLE admin_audit_events DROP CONSTRAINT admin_audit_events_target_type_check;
ALTER TABLE admin_audit_events ADD CONSTRAINT admin_audit_events_target_type_check
    CHECK (target_type IN ('USER','PROVIDER','CATEGORY','REVIEW'));
CREATE INDEX admin_audit_review_idx ON admin_audit_events(target_id, id DESC) WHERE target_type='REVIEW';
