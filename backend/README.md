# Taleo API
Initial Java 21 / Spring Boot foundation. No user-facing API is enabled yet. Health is public; all other routes are denied until authentication is implemented.

Set DATABASE_PASSWORD in your shell, then run from backend:
- docker compose up -d
- mvn spring-boot:run
- GET http://localhost:8080/actuator/health

Database migrations run on startup. Do not commit credentials. PostgreSQL is bound to loopback for development. GitHub Pages serves only the frontend; deploy the API separately before integration.

Next: account registration, verified identities, session security, profile privacy, group membership and messaging authorization. Redis, WebSocket, media storage and notifications are not yet configured.
