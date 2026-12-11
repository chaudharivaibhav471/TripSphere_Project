# Architecture

```mermaid
flowchart LR
 Browser[Next.js browser app] --> API[Express REST API]
 API --> PG[(PostgreSQL system of record)]
 API --> Redis[(Redis cache / future jobs)]
 API --> Pricing[FastAPI pricing service]
 API --> Sandbox[Sandbox payment adapter]
```

PostgreSQL owns users, properties, room types, holds, reservations, guests, payments and audit history. Express owns business transactions and authorization. FastAPI owns stateless quote calculations. The browser never writes directly to the database.

## Reservation integrity
- Dates are represented as half-open PostgreSQL dateranges `[check-in, check-out)`.
- A GiST exclusion constraint prevents two active/confirmed holds for the same room type from overlapping. This starter models each seeded room type as one allocatable unit (`total_rooms = 1`) so the range exclusion constraint is strict and reliable. To support multiple physical rooms per room type, introduce individual room-unit allocation or a locked per-date inventory ledger before increasing inventory counts.
- Hold and confirm operations use database transactions and row locks.
- Payment success is simulated. A failed sandbox payment releases the hold.
- Expired holds are transitioned to `expired` before availability checks. A scheduled worker is a production extension.

## Trade-offs
The sample UI uses CSS-generated property artwork and synthetic listings. Payment, refunds, maps, email and external hotel inventory are not live integrations.
