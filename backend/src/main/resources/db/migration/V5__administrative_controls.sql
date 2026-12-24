ALTER TABLE provider_profiles ADD COLUMN admin_restricted boolean NOT NULL DEFAULT false;

CREATE TABLE admin_audit_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor_id uuid NOT NULL REFERENCES users(id),
    action varchar(24) NOT NULL CHECK (action IN ('CHANGE_STATUS', 'RESTRICT_VISIBILITY', 'CREATE', 'UPDATE')),
    target_type varchar(16) NOT NULL CHECK (target_type IN ('USER', 'PROVIDER', 'CATEGORY')),
    target_id uuid NOT NULL,
    before_status varchar(16),
    after_status varchar(16),
    reason varchar(300),
    occurred_at timestamptz NOT NULL
);

CREATE INDEX admin_audit_events_recent_idx ON admin_audit_events(occurred_at DESC, id DESC);
CREATE INDEX users_created_idx ON users(created_at);
CREATE INDEX provider_profiles_created_idx ON provider_profiles(created_at);
CREATE INDEX bookings_created_idx ON bookings(created_at);
