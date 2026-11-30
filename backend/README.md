# CareLoop Backend — Spring Boot 3

Production-quality Spring Boot 3 backend for CareLoop hospital care-continuity platform.

## Tech Stack
- Java 21
- Spring Boot 3.2.5
- Spring Web, Spring Security 6, Spring Data JPA
- PostgreSQL & Flyway Migrations
- SpringDoc OpenAPI / Swagger UI
- JUnit 5 & Testcontainers

## Running with Docker & Maven
1. Start PostgreSQL using Docker Compose:
   ```bash
   docker-compose up -d
   ```
2. Run the application with the `dev` profile:
   ```bash
   mvn spring-boot:run -Dspring-boot.run.profiles=dev
   ```
3. Access Swagger UI at `http://localhost:3000/swagger-ui.html` (or `http://localhost:8080/swagger-ui.html` depending on port config).

## Environment Variables (Prod Profile)
- `DB_URL`
- `DB_USER`
- `DB_PASSWORD`
- `JWT_SECRET`
