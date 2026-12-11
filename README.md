# TripSphere – Travel Search, Hotel Inventory & Reservation Platform

Educational full-stack travel reservation platform aligned to Project 11 handbook.

## Included
- Next.js App Router + TypeScript frontend
- Express REST API with JWT authentication and role checks
- PostgreSQL schema for properties, rooms, inventory holds, reservations, guests, payments and cancellations
- Atomic inventory hold/booking flow with overlap protection using PostgreSQL exclusion constraints
- FastAPI pricing service using Decimal currency arithmetic
- Redis service in Docker Compose (queue/cache extension point)
- OpenAPI specification, Postman collection, tests, GitHub Actions and operational docs

## Important scope disclosure
This is a runnable educational foundation, not a production travel marketplace. Payments, email, maps/geocoding and external hotel inventory are sandbox/mock adapters. Redis is provisioned; a production-grade worker queue is an extension point. Live provider credentials, cloud deployment, monitoring and backup/restore validation must be configured separately. Do not use real payment credentials or personal data.

## Prerequisites
- Docker Desktop with Docker Compose
- Git
- Optional for running services outside Docker: Node.js 20+, Python 3.11+

## Quick start (Windows PowerShell)
```powershell
Copy-Item .env.example .env
docker compose up --build -d
docker compose ps
```
Open:
- Web: http://localhost:3020
- API health: http://localhost:4020/health
- API docs: http://localhost:4020/docs (OpenAPI JSON at /openapi.json)
- Pricing API: http://localhost:8020/docs

Demo credentials:
- Admin: `admin@tripsphere.local` / `TripSphere123!`
- Traveler: `traveler@tripsphere.local` / `TripSphere123!`
- Property manager: `manager@tripsphere.local` / `TripSphere123!`
- Support: `support@tripsphere.local` / `TripSphere123!`

The seed script initializes sample properties and users on first database creation. In local development, the API hashes and applies the documented demo password at startup; this behavior is disabled when `NODE_ENV=production`. If you change seed SQL after the volume already exists, `docker compose down -v` will delete local database data; use it only when you intentionally want a clean reset.

## Useful commands
```powershell
docker compose logs -f api
docker compose logs -f web
docker compose exec postgres psql -U tripsphere -d tripsphere
docker compose down
```
Run API tests locally:
```powershell
cd apps/api
npm install
npm test
```
Run pricing tests locally:
```powershell
cd services/pricing
python -m pip install -r requirements.txt
pytest
```
Run web locally:
```powershell
cd apps/web
npm install
npm run dev
```

## Core reservation flow
1. Search properties and room types.
2. Create a temporary inventory hold for a room and date range.
3. Confirm the hold with a sandbox payment request.
4. A confirmed reservation occupies the selected room/date range.
5. Cancellation changes reservation state and releases the room dates.
6. Expired holds are ignored by the overlap constraint only after the cleanup job marks them expired; the API includes a cleanup endpoint for demonstration.

## API overview
- `POST /api/v1/auth/login`
- `GET /api/v1/properties`
- `GET /api/v1/properties/:id/rooms`
- `POST /api/v1/holds`
- `POST /api/v1/holds/:id/confirm`
- `GET /api/v1/reservations`
- `POST /api/v1/reservations/:id/cancel`
- `POST /api/v1/admin/holds/expire` (admin)

All business rules are enforced server-side. The database uses `btree_gist` and an exclusion constraint to prevent overlapping active room reservations/holds.

## Project assessment mapping
See `docs/ASSESSMENT-MAP.md` for the 15 mandatory assessments and current implementation/evidence status.
