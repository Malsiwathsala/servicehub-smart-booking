CREATE TABLE ai_action_proposals (
    id uuid PRIMARY KEY,
    conversation_id uuid NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
    type varchar(12) NOT NULL CHECK (type IN ('CREATE','CANCEL','RESCHEDULE')),
    status varchar(10) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','EXECUTED','DISMISSED')),
    booking_id uuid REFERENCES bookings(id),
    service_id uuid NOT NULL REFERENCES services(id),
    starts_at timestamptz,
    snapshot jsonb NOT NULL,
    result jsonb,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL CHECK (expires_at > created_at),
    CHECK ((type='CREATE') = (booking_id IS NULL)),
    CHECK ((type='CANCEL') = (starts_at IS NULL)),
    CHECK ((status='EXECUTED') = (result IS NOT NULL))
);
CREATE INDEX ai_action_proposals_conversation_idx ON ai_action_proposals(conversation_id);
