# Golast API

## Development

```sh
npm ci
npm run dev
```

The API listens on `http://localhost:4000`. In development, the first run seeds an `admin` account (`admin` / `password123`) and two published starter scenes. Production mode seeds the example scenes without a default account, so users must register. Set a strong `JWT_SECRET` and `NODE_ENV=production` before deployment.

The JSON database defaults to `db.json`; Golast Desktop stores it in the current user's application-data directory. New development databases get the `admin` account and example scenes, while production databases get only the example scenes. Runtime data, including password hashes, is stored in this file.

The web Studio publishes scene data with game listings. Scene objects are limited to validated blocks and spheres with bounded transforms and colors; user-supplied scripts are not executed.

Golast Desktop can set `GOLAST_DATA_DIR` to keep its local database outside the installed application, and `WEB_DIST_DIR` to serve the built React client from the same local API origin.

## Moderation and security reports

The API stores account bans and user-submitted security reports in its JSON database. Moderators can ban or unban accounts through the `/api/admin/users/:id/ban` endpoints; these require an authenticated `admin` account. Authenticated users can submit rate-limited reports to `POST /api/security/reports`. Reports are queued for human review and do not automatically ban an account.

Email alerts are optional. Copy `.env.example` to `.env` and set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and `MODERATION_ALERT_TO`. The recipient is configuration, not hard-coded. Reports intentionally do not collect hardware IDs or client IP addresses. Luau scripts are not executed by the API and receive no database service.
