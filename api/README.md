# Golast API

## Development

```sh
npm ci
npm run dev
```

The API listens on `http://localhost:4000`. In development, an empty database gets an `admin` account (`admin` / `password123`). Production does not create a default account. To bootstrap the first production administrator, set both `BOOTSTRAP_ADMIN_USERNAME` and `BOOTSTRAP_ADMIN_PASSWORD` before the first start; use a unique password of at least 12 characters, then remove those variables after the account has been created. Set a strong `JWT_SECRET` and `NODE_ENV=production` before deployment.

The JSON database defaults to `db.json`; Golast Desktop stores it in the current user's application-data directory. Runtime data, including password hashes, is stored in this file. Uploaded UGC is stored separately under `GOLAST_DATA_DIR/ugc-assets` (or `api/data/ugc-assets` when the setting is unset).

The web Studio publishes scene data with game listings. Scene objects are limited to validated blocks and spheres with bounded transforms and colors. Profiles, interface themes, R6/R15 avatar colors and outfits, friends, presence, friend-only private messages, public groups, notifications, and community activity are stored per account. Users can block accounts to remove friendships and prevent new requests or messages. Group owners can create and delete groups; members can join or leave them. The activity feed is limited to the signed-in user and their friends.

Community routes include `GET /api/groups` (optional bearer token and `?search=`), `GET /api/groups/:id`, `GET /api/groups/mine`, `POST /api/groups`, `POST /api/groups/:id/join`, `DELETE /api/groups/:id/membership`, and `DELETE /api/groups/:id`. `GET /api/notifications` and `POST /api/notifications/read` manage the signed-in account's notifications; `GET /api/activity` returns recent activity for that account and its friends. Friend requests, accepted requests, direct messages, group joins, world publishes, and forks generate notifications or activity entries as appropriate.

Golast Desktop can set `GOLAST_DATA_DIR` to keep its local database outside the installed application, and `WEB_DIST_DIR` to serve the built React client from the same local API origin.

## UGC and moderation

Authenticated creators can submit decals/images (PNG, JPEG, or WebP up to 8 MiB), static GLB models (up to 25 MiB, glTF 2.0, embedded resources only), and Lua 5.5 or Luau text scripts (up to 64 KiB). Uploads have file-signature checks, bounded size/complexity, per-account rate limits, and pending-submission limits. Only approved items appear in the public catalog; unverified creators may keep up to three submissions pending, versus ten for verified creators.

Administrators manually verify creators and can grant moderator access. Staff review links contain a random token stored only as a hash, expire after 24 hours, are revoked when replaced, and can record one approval/rejection. A valid link still requires an authenticated moderator or administrator account. Configure `WEB_ORIGIN` so generated links use the deployed client origin.

Goa scripts are stored and served as text downloads. The API and browser never execute uploaded scripts. The native Goa VM strips operating-system, filesystem, dynamic-loading, debug, and coroutine access and enforces source, memory, and instruction budgets; script execution remains a native-client action rather than a server-side service. GLB models are attached to avatar previews only after approval and are restricted to embedded resources.

## Moderation and security reports

The API stores account bans and user-submitted security reports in its JSON database. Moderators can ban or unban accounts through the `/api/admin/users/:id/ban` endpoints; these require an authenticated `admin` account. Authenticated users can submit rate-limited reports to `POST /api/security/reports`. Reports are queued for human review and do not automatically ban an account.

Email alerts are optional. Copy `.env.example` to `.env` and set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, and `MODERATION_ALERT_TO`. The recipient is configuration, not hard-coded. Reports intentionally do not collect hardware IDs or client IP addresses. Luau scripts are not executed by the API and receive no database service.
