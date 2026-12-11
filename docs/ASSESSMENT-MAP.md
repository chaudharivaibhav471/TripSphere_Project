# Assessment map – Project 11 TripSphere

| # | Assessment | Included foundation / evidence | Remaining work |
|---|---|---|---|
| 01 | Travel frontend | Next.js destination search, property cards, dates, room selection, sign-in and reservation panel | Full traveler and property-manager portals, accessibility/E2E polish |
| 02 | Booking backend APIs | Express login, property search, holds, confirm, list and cancel APIs | Pagination, richer filters, full CRUD and contract tests |
| 03 | Reservation database | PostgreSQL users, properties, rooms, holds, reservations, guests, payments and audit tables | Formal migration tooling and ERD |
| 04 | Booking security | JWT, RBAC middleware, reservation ownership checks, rate limiting, input validation | Refresh-token rotation, password reset, deeper security review |
| 05 | Python pricing engine | FastAPI Decimal quote calculation with occupancy uplift, discount and tax | Configurable persisted rules, benchmark |
| 06 | FastAPI search/recommendation | Separate pricing service and health endpoint | Search aggregation/ranking and destination analytics endpoint |
| 07 | Reservation consistency | Transactional hold/confirm/cancel, PostgreSQL range exclusion constraint | Load-tested multi-room unit inventory and worker-based expiry |
| 08 | Travel integrations | Sandbox payment/refund adapter; service boundaries documented | Real sandbox provider, maps, email and hotel API adapters |
| 09 | Docker travel stack | Compose for web, API, pricing, PostgreSQL, Redis; persistent volumes and health checks | Dedicated background worker |
| 10 | Git collaboration | Repository structure and branch guidance | Learner must create branches, PRs, review and tags in GitHub |
| 11 | Travel CI/CD | GitHub Actions workflow | Add deployment secrets and release approvals |
| 12 | Reservation testing | API and pricing test foundations | Concurrency, timezone, expired hold, duplicate callback and browser E2E tests |
| 13 | API documentation | OpenAPI JSON and Postman collection | Expand schemas/examples for all endpoints |
| 14 | Production deployment | Deployment checklist | Deploy API/database/services, HTTPS, backups and monitoring |
| 15 | Incident simulation | Incident runbook scenarios | Execute drills and attach logs, RCA and regression test evidence |

**Honesty note:** The table distinguishes implemented foundations from outstanding assessment evidence. Do not claim every assessment complete merely because the scaffold contains its documentation.
