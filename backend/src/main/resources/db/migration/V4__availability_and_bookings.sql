CREATE TABLE provider_availability_settings (
    provider_id uuid PRIMARY KEY REFERENCES provider_profiles(id) ON DELETE CASCADE,
    time_zone varchar(100) NOT NULL DEFAULT 'Asia/Colombo',
    updated_at timestamptz NOT NULL
);

CREATE TABLE provider_working_hours (
    id uuid PRIMARY KEY,
    provider_id uuid NOT NULL REFERENCES provider_profiles(id) ON DELETE CASCADE,
    day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    start_minute smallint NOT NULL CHECK (start_minute BETWEEN 0 AND 1439),
    end_minute smallint NOT NULL CHECK (end_minute BETWEEN 1 AND 1440 AND end_minute > start_minute),
    CONSTRAINT working_hours_no_overlap EXCLUDE USING gist
        (provider_id WITH =, day_of_week WITH =, int4range(start_minute, end_minute, '[)') WITH &&)
);
CREATE INDEX working_hours_provider_idx ON provider_working_hours(provider_id, day_of_week, start_minute);

CREATE TABLE provider_availability_exceptions (
    id uuid PRIMARY KEY,
    provider_id uuid NOT NULL REFERENCES provider_profiles(id) ON DELETE CASCADE,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
    reason varchar(500),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT availability_exceptions_no_overlap EXCLUDE USING gist
        (provider_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
);
CREATE INDEX availability_exceptions_provider_idx ON provider_availability_exceptions(provider_id, starts_at);

-- Ensure a booking's service belongs to its recorded provider.
ALTER TABLE services ADD CONSTRAINT services_id_provider_unique UNIQUE (id, provider_id);

CREATE TABLE bookings (
    id uuid PRIMARY KEY,
    customer_id uuid NOT NULL REFERENCES users(id),
    provider_id uuid NOT NULL REFERENCES provider_profiles(id),
    service_id uuid NOT NULL,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
    status varchar(16) NOT NULL CHECK (status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED')),
    pending_expires_at timestamptz,
    service_name varchar(150) NOT NULL,
    price numeric(12,2) NOT NULL CHECK (price > 0 AND price <> 'NaN'::numeric),
    currency varchar(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440),
    delivery_mode varchar(16) NOT NULL CHECK (delivery_mode IN ('ON_SITE', 'AT_PROVIDER', 'ONLINE')),
    service_location varchar(200),
    customer_address varchar(500),
    customer_notes varchar(1000),
    reason varchar(500),
    idempotency_key varchar(100),
    request_hash char(64),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT bookings_service_provider_fk FOREIGN KEY (service_id, provider_id) REFERENCES services(id, provider_id),
    CONSTRAINT bookings_duration_matches CHECK (ends_at = starts_at + duration_minutes * interval '1 minute'),
    CONSTRAINT bookings_pending_expiry CHECK ((status = 'PENDING') = (pending_expires_at IS NOT NULL)),
    CONSTRAINT bookings_expiry_before_start CHECK (pending_expires_at IS NULL OR pending_expires_at <= starts_at),
    CONSTRAINT bookings_idempotency_pair CHECK ((idempotency_key IS NULL) = (request_hash IS NULL)),
    CONSTRAINT bookings_customer_idempotency_unique UNIQUE (customer_id, idempotency_key),
    CONSTRAINT bookings_provider_no_overlap EXCLUDE USING gist
        (provider_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
        WHERE (status IN ('PENDING', 'CONFIRMED'))
);
CREATE INDEX bookings_customer_idx ON bookings(customer_id, starts_at, id);
CREATE INDEX bookings_provider_idx ON bookings(provider_id, starts_at, id);
CREATE INDEX bookings_start_idx ON bookings(starts_at, id);
CREATE INDEX bookings_pending_expiry_idx ON bookings(pending_expires_at, provider_id) WHERE status = 'PENDING';
CREATE INDEX bookings_service_idx ON bookings(service_id);

CREATE TABLE booking_events (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id uuid NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
    event_type varchar(20) NOT NULL CHECK (event_type IN ('CREATED', 'STATUS_CHANGED', 'RESCHEDULED', 'EXPIRED')),
    actor_id uuid REFERENCES users(id),
    actor_role varchar(16) NOT NULL CHECK (actor_role IN ('CUSTOMER', 'PROVIDER', 'SYSTEM')),
    previous_status varchar(16) CHECK (previous_status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED')),
    new_status varchar(16) NOT NULL CHECK (new_status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED')),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
    service_name varchar(150) NOT NULL,
    price numeric(12,2) NOT NULL,
    currency varchar(3) NOT NULL,
    duration_minutes integer NOT NULL,
    delivery_mode varchar(16) NOT NULL,
    reason varchar(500),
    occurred_at timestamptz NOT NULL,
    CHECK ((actor_role = 'SYSTEM') = (actor_id IS NULL))
);
CREATE INDEX booking_events_booking_idx ON booking_events(booking_id, id);
