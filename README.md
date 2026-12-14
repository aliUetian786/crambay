# NootLoop

Notes marketplace for students. Seniors upload and sell their study notes; juniors browse, preview and buy them; an admin controls payments, access and all content.

- **Web app** (`apps/web`): Next.js 15 (App Router) + Tailwind 4. Buyers, sellers and the admin panel.
- **Mobile app** (`apps/mobile`): Expo (React Native) + expo-router. Buyer and seller flows with a protected reader.
- **API** (`apps/api`): NestJS + Prisma + PostgreSQL. One backend for both apps.
- **Shared** (`packages/shared`): types, enums, constants and Zod validation schemas used by all three.

The full product spec and the build log are in [app.md](app.md).

---

## Requirements

- Node.js 20.12+ (tested on Node 26) and npm 10+
- PostgreSQL 14+ (or Docker to run the bundled `docker-compose.yml`)
- For real deployments: a Supabase project (private Storage buckets), a Resend account, and Google OAuth client IDs

## 1. Install

```bash
npm install                 # installs packages/shared, apps/api, apps/web (npm workspaces)
cd apps/mobile && npm install && npx expo install --fix && cd ../..   # mobile is installed separately
```

> The mobile app is not part of the npm workspaces on purpose. Expo pins exact React / React Native
> versions that would otherwise clash with the web app's React when npm hoists them. It still uses
> `packages/shared` through a `file:` dependency and `metro.config.js`.

## 2. Configure

```bash
cp apps/api/.env.example apps/api/.env          # then set secrets (see comments in the file)
cp apps/web/.env.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env
```

Generate the two API secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Key settings:

| Variable | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | api | PostgreSQL connection string |
| `JWT_ACCESS_SECRET`, `FILE_TOKEN_SECRET` | api | Signing secrets (32+ chars) |
| `STORAGE_DRIVER` | api | `local` (dev, files in `apps/api/storage`) or `supabase` (private buckets) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | api | Only for `STORAGE_DRIVER=supabase`. Buckets are created private automatically |
| `RESEND_API_KEY`, `MAIL_FROM` | api | Emails. Empty = emails are printed in the API console |
| `GOOGLE_CLIENT_IDS` | api | Comma-separated web/android/ios client IDs accepted as Google ID-token audiences |
| `CORS_ORIGINS` | api | Web app origin(s) |
| `NEXT_PUBLIC_API_URL` | web | e.g. `http://localhost:4000/api` |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | web | Google web client ID (button hidden if empty) |
| `EXPO_PUBLIC_API_URL` | mobile | API URL reachable from the phone (LAN IP, or `10.0.2.2` on the Android emulator) |
| `EXPO_PUBLIC_GOOGLE_*_CLIENT_ID` | mobile | Google client IDs (button hidden if empty) |

## 3. Database

**This dev machine (Windows) already has PostgreSQL 16 installed system-wide** as the Windows service
`postgresql-16` (starts automatically on boot, port 5432, superuser `postgres` / `postgres`), with the
`nootloop` user and database created and migrated. Nothing to do here: just run the API.

On a new machine, either install PostgreSQL 16 natively and create the user/database once:

```powershell
winget install --id PostgreSQL.PostgreSQL.16 --exact
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -h localhost -c "CREATE ROLE nootloop WITH LOGIN PASSWORD 'nootloop' CREATEDB;" -c "CREATE DATABASE nootloop OWNER nootloop;"
```

or use Docker (`npm run db:up`). Both match the default `DATABASE_URL`. Then:

```bash
npm run db:migrate   # applies migrations (prisma migrate dev)
npm run db:seed      # admin + universities/departments/subjects + demo data
```

Seeded accounts:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@nootloop.app` (`SEED_ADMIN_EMAIL`) | `Admin12345` (`SEED_ADMIN_PASSWORD`) |
| Demo seller | `seller@nootloop.app` | `Demo12345` |
| Demo buyer | `buyer@nootloop.app` | `Demo12345` |

Demo users and 3 sample notes are only created outside production (or with `SEED_DEMO=true`).

## 4. Run

```bash
npm run dev:api      # http://localhost:4000/api   (health: /api/health)
npm run dev:web      # http://localhost:3000
cd apps/mobile && npx expo start                    # scan the QR code with Expo Go, or press a / i
```

`expo-screen-capture` works in Expo Go. For production builds use EAS (`eas build`).

## 5. Test & type-check

```bash
npm test             # API unit tests (PDF preview slicing/watermark, access durations)
npm run typecheck    # shared + api + web
cd apps/mobile && npx tsc --noEmit
```

---

## How the important parts work

### Colours & themes (project rule)
Only three colours (Neutral, Primary indigo, Accent coral), each with a light and a softened dark value. They are defined once in `packages/shared/src/theme.ts`, mirrored as CSS variables in `apps/web/src/app/globals.css` (where Tailwind's default palette is disabled), and read through `useTheme()` on mobile. Users pick Light / Dark / System (navbar toggle on web, Profile screen on mobile). Don't add hues: map new states onto primary (success/info), accent (error/warning) or neutral (pending/idle).

### Content protection
1. PDFs live in a **private** bucket. No client ever gets a storage URL for a note.
2. `GET /api/notes/:id/viewer` checks login, role and active access, then returns a **short-lived signed URL** (JWT, 2 min) for `GET /api/viewer/stream/:token`.
3. The stream endpoint requires that token **and** the user's own Bearer token, re-checks access in the DB, and returns a freshly generated PDF that
   - contains **only the preview pages** for non-buyers (the rest never leaves the server), and
   - has a **diagonal watermark (name + email + date) baked into every page**.
4. Clients render pages to `<canvas>` with PDF.js, draw a second watermark, and block right-click, selection, drag, Ctrl+P/S/C and printing. Content blurs when the tab or app loses focus.
5. Mobile blocks screenshots and screen recording on the reader (`FLAG_SECURE` on Android, secure layer on iOS), detects iOS screenshots, and hides content in the app switcher.

### Payments (manual, admin-approved, order numbers)
1. When a buyer opens a note they get an **order number** (`NL-7K3P9Q`), shown with the price and the admin's accounts (JazzCash / Easypaisa / bank). It stays the same until the order is approved or rejected.
2. The buyer pays outside the app, then confirms **in the app** (transaction ID + screenshot) **or on WhatsApp**: the button opens WhatsApp with the order number, note, price, name and account email already written; the buyer attaches the screenshot and sends. The WhatsApp number is set in **Admin → Settings** (empty = option hidden).
3. The admin opens **Admin → Payments**, searches the order number (or opens the buyer from **Users → N orders**), checks the payment and approves with a duration. Orders the buyer never confirmed in the app are under **Awaiting payment** and can be approved too.

Statuses: `AWAITING_PAYMENT` → `PENDING` → `APPROVED` / `REJECTED` (`REVOKED` later if an admin takes access away). The purchase is **Pending** until an admin approves it with an access duration (1 day / 2 weeks / 1 month / 4 months / custom) or rejects it with a reason. The buyer is notified in-app and by email. Access ends automatically at `accessEnd`: it is checked on every request, and a job notifies buyers when it expires. Payment providers sit behind a `PaymentProvider` interface (`apps/api/src/purchases/payment-provider.ts`) so an online gateway can be added later.

### Device limit
A buyer or seller account works on **at most 2 devices** at a time (admins are exempt). To use a third device, sign out on one of the two (log out there, or **Profile → Your devices → Sign out**). After two devices have been used, a **brand-new** device can only be added **24 hours after the previous new device**; a device used before can sign back in without waiting. **Admin → Users → (user) → Reset devices** signs someone out everywhere and lifts the wait (lost phone). Each browser/app sends a random `X-Device-Id`; the device id is inside the tokens and checked on every request, so a signed-out device stops working immediately.

### Auth
Email/password (bcrypt) and Google (ID token verified by the API). Access tokens are JWTs (15 min). Refresh tokens are random, stored hashed, and rotated on every use; reuse of an old token revokes every session. The web gets the refresh token as an httpOnly cookie, mobile keeps it in SecureStore. Blocked or deleted users are rejected on every request.

### Future university-email restriction
Set `University.emailDomains` (admin catalog / seed) and `ENFORCE_UNIVERSITY_EMAIL=true`. All checks go through `EmailPolicyService`.

## API overview

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/google`, `/auth/complete-profile`, `/auth/refresh`, `/auth/logout`, `/auth/verify-email`, `/auth/resend-verification`, `GET /auth/me` |
| Profile | `GET/PATCH /users/me`, `POST /users/me/avatar`, `POST /users/me/password` |
| Catalog | `GET /catalog/universities`, `/catalog/departments?universityId=`, `/catalog/subjects?departmentId=`, `/catalog/featured-subjects`, `/catalog/config` |
| Notes | `GET /notes` (browse + filters), `GET /notes/home`, `GET /notes/:id`, `GET /notes/:id/viewer`, `GET /viewer/stream/:token` |
| Seller | `GET/POST /seller/notes`, `GET/PATCH/DELETE /seller/notes/:id`, `GET /seller/stats`, `GET /seller/history` |
| Purchases | `GET /purchases/payment-info`, `POST /purchases/orders` (order number), `POST /purchases` (in-app proof), `POST /purchases/:id/whatsapp`, `GET /purchases/mine`, `GET /purchases/:id/proof` |
| Devices | `GET /users/me/devices`, `DELETE /users/me/devices/:id` |
| Notifications | `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `POST /notifications/read-all` |
| Admin | `GET /admin/stats`, users (`GET/PATCH/DELETE /admin/users/:id`, `GET /admin/users/:id/devices`, `POST /admin/users/:id/devices/reset`), notes (`GET/PATCH/DELETE /admin/notes/:id`, `POST .../approve`, `POST .../reject`), purchases (`GET /admin/purchases`, `POST /admin/purchases/:id/approve`, `/reject`, `/extend`, `/revoke`), `GET/PUT /admin/settings`, catalog CRUD (`/admin/universities`, `/admin/departments`, `/admin/subjects`) |

All routes are prefixed with `/api`.

## Deployment notes

- **API**: any Node host (Render, Railway, Fly, a VPS). Set `NODE_ENV=production`, `STORAGE_DRIVER=supabase`, `COOKIE_SECURE=true`, run `npm run build -w @nootloop/api` and `npm run prisma:deploy -w @nootloop/api`, then `node apps/api/dist/main.js`. Put it behind HTTPS.
- **Web**: Vercel or any Node host (`npm run build -w @nootloop/web`). Set `NEXT_PUBLIC_API_URL`. Serve web and API from the same parent domain (e.g. `nootloop.app` and `api.nootloop.app`) so the refresh cookie stays first-party.
- **Mobile**: `eas build` for Android/iOS. Set the `EXPO_PUBLIC_*` variables in EAS.
- **Database**: Supabase Postgres or any managed PostgreSQL. Run migrations on each deploy.
