CREATE TABLE ai_conversations (
    id uuid PRIMARY KEY,
    customer_id uuid NOT NULL REFERENCES users(id),
    title varchar(100) NOT NULL,
    created_at timestamptz NOT NULL,
    activity_at timestamptz NOT NULL,
    next_sequence bigint NOT NULL DEFAULT 1 CHECK (next_sequence > 0),
    pending_request uuid,
    lease_until timestamptz,
    CHECK ((pending_request IS NULL) = (lease_until IS NULL))
);
CREATE INDEX ai_conversations_owner_idx ON ai_conversations(customer_id, activity_at DESC, id DESC);

CREATE TABLE ai_messages (
    conversation_id uuid NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
    sequence bigint NOT NULL CHECK (sequence > 0),
    request_id uuid NOT NULL,
    role varchar(10) NOT NULL CHECK (role IN ('USER','ASSISTANT')),
    status varchar(10) NOT NULL CHECK (status IN ('PENDING','COMPLETE','FAILED')),
    content varchar(6000) NOT NULL CHECK (length(content) > 0),
    metadata jsonb,
    created_at timestamptz NOT NULL,
    PRIMARY KEY (conversation_id, sequence),
    UNIQUE (conversation_id, request_id, role),
    CHECK (role='USER' OR status='COMPLETE')
);

CREATE TABLE ai_usage (
    scope varchar(60) NOT NULL,
    window_start timestamptz NOT NULL,
    count integer NOT NULL CHECK (count > 0),
    PRIMARY KEY (scope, window_start)
);
CREATE INDEX ai_usage_time_idx ON ai_usage(window_start);
