CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 name TEXT NOT NULL,
 email TEXT NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK (role IN ('traveler','property_manager','support','admin')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS properties (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 name TEXT NOT NULL,
 destination TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 address TEXT NOT NULL DEFAULT '',
 rating NUMERIC(2,1) NOT NULL DEFAULT 4.5 CHECK (rating BETWEEN 0 AND 5),
 manager_id UUID REFERENCES users(id),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS room_types (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 description TEXT NOT NULL DEFAULT '',
 nightly_rate NUMERIC(12,2) NOT NULL CHECK (nightly_rate >= 0),
 currency CHAR(3) NOT NULL DEFAULT 'INR',
 capacity INT NOT NULL DEFAULT 2 CHECK (capacity > 0),
 total_rooms INT NOT NULL DEFAULT 1 CHECK (total_rooms > 0)
);
CREATE TABLE IF NOT EXISTS inventory_holds (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 room_type_id UUID NOT NULL REFERENCES room_types(id),
 user_id UUID NOT NULL REFERENCES users(id),
 date_range DATERANGE NOT NULL,
 status TEXT NOT NULL CHECK (status IN ('active','confirmed','expired','cancelled')),
 expires_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK (NOT isempty(date_range))
);
CREATE TABLE IF NOT EXISTS reservations (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 hold_id UUID UNIQUE REFERENCES inventory_holds(id),
 user_id UUID NOT NULL REFERENCES users(id),
 room_type_id UUID NOT NULL REFERENCES room_types(id),
 confirmation_code TEXT NOT NULL UNIQUE,
 date_range DATERANGE NOT NULL,
 status TEXT NOT NULL CHECK (status IN ('confirmed','cancelled')),
 total_amount NUMERIC(12,2) NOT NULL,
 currency CHAR(3) NOT NULL DEFAULT 'INR',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 cancelled_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS guests (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 reservation_id UUID NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
 full_name TEXT NOT NULL,
 email TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 reservation_id UUID NOT NULL REFERENCES reservations(id),
 provider_reference TEXT NOT NULL UNIQUE,
 amount NUMERIC(12,2) NOT NULL,
 currency CHAR(3) NOT NULL,
 status TEXT NOT NULL CHECK (status IN ('succeeded','failed','refunded')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS audit_logs (
 id BIGSERIAL PRIMARY KEY,
 actor_id UUID REFERENCES users(id),
 action TEXT NOT NULL,
 entity_type TEXT NOT NULL,
 entity_id UUID,
 metadata JSONB NOT NULL DEFAULT '{}',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A room type is inventory-count based. This exclusion constraint protects the
-- same room_type/date interval from duplicate active holds and confirmed stays.
-- For a production multi-room inventory model, allocate individual room units.
ALTER TABLE inventory_holds DROP CONSTRAINT IF EXISTS no_overlapping_active_holds;
ALTER TABLE inventory_holds ADD CONSTRAINT no_overlapping_active_holds
 EXCLUDE USING gist (room_type_id WITH =, date_range WITH &&)
 WHERE (status IN ('active','confirmed'));

CREATE INDEX IF NOT EXISTS idx_properties_destination ON properties(destination);
CREATE INDEX IF NOT EXISTS idx_room_property ON room_types(property_id);
CREATE INDEX IF NOT EXISTS idx_reservations_user ON reservations(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_holds_expiry ON inventory_holds(expires_at) WHERE status='active';

-- Seed users use a bcryptjs hash for TripSphere123!
INSERT INTO users(name,email,password_hash,role) VALUES
('Platform Admin','admin@tripsphere.local','$2a$10$PT8qWakj1hTgM8d45PAOUe8Rzg/pWQn.t0dAWti4rSrwLAnemOyyG','admin'),
('Demo Traveler','traveler@tripsphere.local','$2a$10$PT8qWakj1hTgM8d45PAOUe8Rzg/pWQn.t0dAWti4rSrwLAnemOyyG','traveler'),
('Property Manager','manager@tripsphere.local','$2a$10$PT8qWakj1hTgM8d45PAOUe8Rzg/pWQn.t0dAWti4rSrwLAnemOyyG','property_manager'),
('Booking Support','support@tripsphere.local','$2a$10$PT8qWakj1hTgM8d45PAOUe8Rzg/pWQn.t0dAWti4rSrwLAnemOyyG','support')
ON CONFLICT(email) DO NOTHING;

INSERT INTO properties(name,destination,description,address,rating,manager_id)
SELECT 'Palm Cove Retreat','Goa','A relaxed coastal stay with pool access and easy beach connections.','Candolim, Goa',4.7,id FROM users WHERE email='manager@tripsphere.local'
ON CONFLICT DO NOTHING;
INSERT INTO properties(name,destination,description,address,rating,manager_id)
SELECT 'City Garden Suites','Mumbai','Modern city accommodation for business and leisure trips.','Andheri East, Mumbai',4.4,id FROM users WHERE email='manager@tripsphere.local'
ON CONFLICT DO NOTHING;
INSERT INTO room_types(property_id,name,description,nightly_rate,currency,capacity,total_rooms)
SELECT p.id,'Deluxe King','King bed, Wi-Fi and breakfast option',5200,'INR',2,1 FROM properties p WHERE p.name='Palm Cove Retreat'
AND NOT EXISTS (SELECT 1 FROM room_types r WHERE r.property_id=p.id);
INSERT INTO room_types(property_id,name,description,nightly_rate,currency,capacity,total_rooms)
SELECT p.id,'Garden Family Room','Family room with two beds',7600,'INR',4,1 FROM properties p WHERE p.name='Palm Cove Retreat'
AND NOT EXISTS (SELECT 1 FROM room_types r WHERE r.property_id=p.id);
INSERT INTO room_types(property_id,name,description,nightly_rate,currency,capacity,total_rooms)
SELECT p.id,'Executive Queen','Queen bed and workspace',6100,'INR',2,1 FROM properties p WHERE p.name='City Garden Suites'
AND NOT EXISTS (SELECT 1 FROM room_types r WHERE r.property_id=p.id);
