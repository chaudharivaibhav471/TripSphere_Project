# Security notes
- JWT authentication and role middleware are enforced in Express.
- Reservation listing is scoped to the signed-in traveler; support/admin can view all.
- Cancellation verifies ownership unless support/admin.
- Zod validates login and hold payloads; FastAPI validates quote inputs with Pydantic.
- Helmet and request rate limiting are enabled.
- Never commit `.env`; replace development secrets before any hosted environment.
- Demo password and database credentials are for local educational use only.
- Production requirements still include HTTPS, secure refresh-token lifecycle, CSRF strategy where cookies are used, secrets management, audit review, dependency scanning, backup/restore tests and privacy/legal review.
