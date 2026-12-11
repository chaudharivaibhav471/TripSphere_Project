# Database design

Core entities: users, properties, room_types, inventory_holds, reservations, guests, payments, audit_logs.

A reservation references its originating hold. `daterange` uses `[)` semantics so a guest checking out on the same date another guest checks in does not create an overlap. The exclusion constraint is intentionally conservative for a room type; a scalable multi-room design should allocate concrete room units or use per-date inventory counters with serializable/locked updates.
