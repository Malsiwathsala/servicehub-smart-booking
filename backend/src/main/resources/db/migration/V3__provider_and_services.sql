CREATE TABLE provider_profiles (
    id uuid PRIMARY KEY,
    user_id uuid NOT NULL UNIQUE REFERENCES users(id),
    business_name varchar(150) NOT NULL CHECK (btrim(business_name) <> ''),
    description varchar(2000) NOT NULL CHECK (btrim(description) <> ''),
    public_email varchar(254),
    public_phone varchar(40),
    city varchar(100) NOT NULL CHECK (btrim(city) <> ''),
    service_location varchar(200) NOT NULL CHECK (btrim(service_location) <> ''),
    status varchar(16) NOT NULL CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
);

CREATE TABLE service_categories (
    id uuid PRIMARY KEY,
    name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
    description varchar(1000) NOT NULL CHECK (btrim(description) <> ''),
    slug varchar(100) NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    active boolean NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL
);

CREATE TABLE services (
    id uuid PRIMARY KEY,
    provider_id uuid NOT NULL REFERENCES provider_profiles(id),
    category_id uuid NOT NULL REFERENCES service_categories(id),
    name varchar(150) NOT NULL CHECK (btrim(name) <> ''),
    description varchar(2000) NOT NULL CHECK (btrim(description) <> ''),
    price numeric(12,2) NOT NULL CHECK (price > 0 AND price <> 'NaN'::numeric),
    currency varchar(3) NOT NULL DEFAULT 'LKR' CHECK (currency ~ '^[A-Z]{3}$'),
    duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440),
    delivery_mode varchar(16) NOT NULL CHECK (delivery_mode IN ('ON_SITE', 'AT_PROVIDER', 'ONLINE')),
    service_location varchar(200),
    status varchar(16) NOT NULL CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')),
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CHECK (delivery_mode = 'ONLINE' OR (service_location IS NOT NULL AND btrim(service_location) <> ''))
);

CREATE INDEX services_provider_idx ON services(provider_id, created_at DESC, id);
CREATE INDEX services_category_idx ON services(category_id);
CREATE INDEX services_active_price_idx ON services(price, id) WHERE status = 'ACTIVE';
CREATE INDEX services_active_created_idx ON services(created_at, id) WHERE status = 'ACTIVE';
CREATE INDEX services_active_name_idx ON services(lower(name), id) WHERE status = 'ACTIVE';
CREATE INDEX services_name_trgm_idx ON services USING gin (lower(name) gin_trgm_ops) WHERE status = 'ACTIVE';
CREATE INDEX services_description_trgm_idx ON services USING gin (lower(description) gin_trgm_ops) WHERE status = 'ACTIVE';
CREATE INDEX services_location_trgm_idx ON services USING gin (lower(service_location) gin_trgm_ops) WHERE status = 'ACTIVE';

INSERT INTO service_categories (id, name, description, slug, active, created_at, updated_at) VALUES
    ('33000000-0000-4000-8000-000000000001', 'Home Cleaning', 'Residential cleaning and household support.', 'home-cleaning', true, now(), now()),
    ('33000000-0000-4000-8000-000000000002', 'Beauty and Wellness', 'Personal care, beauty and wellness services.', 'beauty-and-wellness', true, now(), now()),
    ('33000000-0000-4000-8000-000000000003', 'Vehicle Maintenance', 'Vehicle servicing and maintenance.', 'vehicle-maintenance', true, now(), now()),
    ('33000000-0000-4000-8000-000000000004', 'Electrical Services', 'Electrical installation and repair.', 'electrical-services', true, now(), now()),
    ('33000000-0000-4000-8000-000000000005', 'Plumbing', 'Plumbing installation and repair.', 'plumbing', true, now(), now()),
    ('33000000-0000-4000-8000-000000000006', 'Professional Consultations', 'Professional advice and consultations.', 'professional-consultations', true, now(), now()),
    ('33000000-0000-4000-8000-000000000007', 'IT and Technical Support', 'Technology assistance and technical support.', 'it-and-technical-support', true, now(), now());
