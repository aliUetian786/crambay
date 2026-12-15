# Project Prompt: Notes Marketplace App

Build a full-stack platform (**mobile app + web app sharing one backend**) where **senior students (sellers)** upload and sell their study notes, and **junior students (buyers)** browse, preview and buy them. An **admin** controls payments, access and all content.

Work step by step. Before writing code, propose the folder structure and database schema and wait for my confirmation. After each major module, stop and let me review before moving on.

---

## 1. Tech Stack

- **Mobile app:** React Native (Expo), TypeScript
- **Web app:** Next.js (latest, App Router) + TypeScript + Tailwind CSS, responsive design
- **Backend:** NestJS (TypeScript) REST API, **one shared backend for both the app and the web**
- **Database:** PostgreSQL with Prisma ORM
- **File storage:** Supabase Storage, private buckets only. PDFs must never be publicly accessible
- **Auth:** Handled in the NestJS backend with JWT (access + refresh tokens). Email/password (bcrypt-hashed) + Google OAuth (Google Sign-In on mobile, Google OAuth on web, verified by the backend)
- **Email:** Any email address is allowed at sign-up (no university-email restriction for now; the user selects their university separately). Use a transactional email service (e.g. Resend) for email verification and notifications. Design it so a university-email restriction can be added later
- **PDF viewer:** In-app viewer that renders pages without exposing a download link (react-native-pdf or page images on mobile, PDF.js / react-pdf on web)
- **Monorepo (suggested):** `apps/mobile`, `apps/web`, `apps/api`, `packages/shared` (shared types and validation schemas)

---

## 2. User Roles

| Role | Description |
|---|---|
| **Seller** | Senior student who uploads and sells notes |
| **Buyer** | Junior student who previews and buys notes |
| **Admin** | Full control over users, notes, prices, payments and access |

---

## 3. Authentication

### Sign Up
Two options:
1. **Sign up with Google**
2. **Sign up with Email**

Required fields:
- Full name
- Email
- Password (email sign-up only)
- Role: Seller or Buyer
- University
- Department (dropdown)
- Subject name(s): required, multi-select (user can pick one or more subjects)

For **Google sign-up**: name and email are taken from Google. Then show a short "Complete your profile" screen to collect role, university, department and subject.

### Login
- Email + password
- Or "Continue with Google"

---

## 4. Seller Features

After login, the seller sees their **dashboard**:
- **Profile page:** name, university, department, subjects, profile picture
- **Upload notes:** PDF file, title, subject/course, department, semester, description, price
- **Number of preview pages:** default first 1–2 pages
- **My notes:** list of all uploaded notes (edit, delete, view status: pending / approved / rejected)
- **History:** past uploads and activity
- **Sales stats:** how many people bought each note. **Only visible if the admin has enabled it** for that seller
- **Set price** for each note (admin can override)

---

## 5. Buyer Features

- **Profile page:** name, university, department, subjects
- **Browse notes** with filters:
  - University → Department → Course/Subject (cascading filters)
  - Search by title or subject
- Show suggested/featured subjects on the home page
- **Preview:** first 1–2 pages of the PDF, viewable only inside the app
- **Buy button** → payment flow (see Section 7)
- **My purchases:** list of approved notes with remaining access time
- **Purchase history**

---

## 6. Content Protection (Very Important)

- PDFs are **view-only**. No download button, no direct file URL
- Serve files only through the backend using **short-lived signed URLs** after checking that the user has access
- Disable right-click, text selection, print (Ctrl+P), save (Ctrl+S) and drag in the viewer
- Render pages as images/canvas instead of exposing the raw PDF where possible
- **Dynamic watermark** on every page: buyer's name + email + date (diagonal, semi-transparent). This makes leaked screenshots traceable
- Blur/hide content when the browser tab loses focus or visibility changes
- Screenshot / screen-recording blocking:
  - **Mobile app:** block screenshots and screen recording on note-viewing screens (e.g. `expo-screen-capture`; `FLAG_SECURE` on Android). On iOS, detect screen capture/recording and hide or blur the content
  - **Web:** browsers cannot fully block screenshots, so rely on watermarking + the deterrents above

---

## 7. Payment Flow (Manual, Admin-Approved)

1. Buyer clicks **Buy** on a note
2. App shows **payment details** (e.g. bank account / JazzCash / Easypaisa number set by admin) and the price
3. Buyer pays outside the app, then submits **payment proof**: transaction ID + screenshot upload
4. Purchase status becomes **Pending**
5. **Admin reviews** the proof and clicks **Approve** or **Reject**
6. On approval, the admin selects an **access duration**, and the buyer can view the full PDF for that period
7. Buyer gets a notification (in-app, optionally email) on approval/rejection
8. When access expires, the note locks again automatically (scheduled job / check on each request)

Design the payment module so an online gateway can be added later.

---

## 8. Admin Panel

The admin has **full control**:
- **Dashboard:** total users, sellers, buyers, notes, pending payments, revenue
- **Users:** view all sellers and buyers, edit, block/unblock, delete
- **Notes:** view all notes (including full PDFs), approve/reject uploads, edit, delete
- **Pricing:** set or override the price of any note
- **Payments:** view pending payment proofs, approve/reject
- **Access control:** set how long a buyer can view a PDF. Options:
  - 1 day
  - 2 weeks
  - 1 month
  - 4 months
  - Custom duration
- Extend or revoke any buyer's access at any time
- **Permissions:** toggle whether a seller can see their sales stats
- **Settings:** payment account details shown to buyers, number of preview pages, universities/departments/courses lists

---

## 9. Core Database Entities (suggested)

- **User:** id, name, email, passwordHash, authProvider (email/google), role (SELLER/BUYER/ADMIN), universityId, departmentId, subjects, profilePic, isBlocked, canViewSalesStats, createdAt
- **University, Department, Course/Subject:** hierarchical lookup tables
- **Note:** id, sellerId, title, description, subjectId, departmentId, universityId, semester, price, fileKey, previewPages, status (PENDING/APPROVED/REJECTED), createdAt
- **Purchase:** id, buyerId, noteId, amount, transactionId, proofImageKey, status (PENDING/APPROVED/REJECTED), approvedBy, accessStart, accessEnd, createdAt
- **Notification:** id, userId, message, read, createdAt

---

## 10. Business Rules

1. Only approved notes are visible to buyers
2. Buyers can see only the preview pages until their purchase is approved
3. Full access is valid only between `accessStart` and `accessEnd`
4. Every file request must check authentication + role + active access on the backend (never trust the frontend)
5. Sellers can only edit/delete their own notes
6. Admin price overrides seller price
7. Sales stats are hidden from sellers unless the admin enables them
8. Blocked users cannot log in

---

## 11. Non-Functional Requirements

- Clean, modern, mobile-friendly UI
- **Colour rule (owner requirement):** only **three colours** — Neutral, Primary, Accent — and both a **light and a dark theme**. Colours must never irritate in either theme; they should complement it (dark mode uses softened, lower-glare versions of the same three colours). Status colours map onto the three (success → primary, error/warning → accent, pending → neutral); no extra hues
- Input validation on frontend and backend (e.g. Zod)
- Proper error handling and loading states
- Environment variables for all secrets (`.env.example` included)
- Seed script with one admin account and sample universities/departments
- README with setup and run instructions

---

## 12. Build Order

1. Monorepo setup, database schema, seed data
2. NestJS backend: auth (email + Google), roles, all core APIs
3. Mobile app (React Native): auth, profile completion, seller and buyer flows, protected viewer
4. Purchase + manual payment proof flow
5. Admin panel (web, Next.js): users, notes, payments, access duration, pricing, permissions
6. Web app (Next.js) for sellers and buyers, using the same APIs
7. Access expiry, notifications, watermarking
8. Testing, polish, deployment notes

---
---

# Build Log & Status (maintained by Claude)

_Last updated: 2026-12-15_

This section records what has been built, the decisions taken, and what is left. The spec above is unchanged.

## A. Decisions & deviations from the spec

| Topic | Decision | Why |
|---|---|---|
| "Stop for confirmation" steps | Skipped at the owner's request ("just read it and develop it"). The proposed structure and schema are documented below so they can still be reviewed. | Owner asked for a full build in one go |
| Monorepo tool | npm workspaces (`packages/shared`, `apps/api`, `apps/web`). `apps/mobile` is installed separately and uses `packages/shared` via `file:` + `metro.config.js` | Expo pins exact React/RN versions; sharing one hoisted React with Next.js causes duplicate-React bugs |
| Versions | NestJS 11, Prisma 6, Next.js 15, Tailwind 4, React 19, Expo SDK 58 (React Native 0.88, React 19.3; upgraded from 54 on 2026-12-11 to match Expo Go), Zod 3, PDF.js 4 | Stable majors with well-known APIs. Run `npx expo install --fix` in `apps/mobile` to align Expo package versions |
| Admin panel | Web only (per build order step 5). Mobile shows a note to admins | Spec puts the admin panel on Next.js |
| Prices | Whole PKR integers. Minimum price 1 | Avoids float issues; no free-note flow in the spec |
| Preview pages | Always at least one page stays locked (`preview = min(requested, pageCount - 1)`), so notes must have ≥ 2 pages | A 1-page note would otherwise be given away by its preview |
| Effective price | `Note.price` stores `adminPrice ?? sellerPrice` (kept in sync by the API) so browse can sort by price | Business rule 6 + correct sorting |
| Deleting | Notes and users are **soft-deleted**. Deleted notes disappear from browse but buyers with active access keep reading until expiry. Deleted users can't log in; their email is released | Keeps payment/sales records intact and doesn't cheat paying buyers |
| Seller edits | Changing title/description/subject/semester sends an approved note back to PENDING review; price/preview changes don't | Prevents bait-and-switch after approval |
| Who can buy | Only BUYER accounts (sellers browse but can't buy) | Matches the role table |
| Email verification | Users can log in unverified, but must verify before **uploading** or **buying**. Google accounts are verified automatically | Low-friction sign-up, still protects the money flows |
| Sale notifications to sellers | Only sent if the seller has `canViewSalesStats` | Business rule 7 |
| Web token storage | Access token in memory; refresh token in an httpOnly cookie (`X-Client: web`). Mobile keeps the refresh token in SecureStore | Refresh token is never readable by page JS |
| Payment flow (owner change, 2026-12-11) | Every buyer gets an **order number** (e.g. `NL-7K3P9Q`) as soon as they open/preview a note, shown with the price and the admin's payment accounts. After paying outside the app they confirm **either** in the app (transaction ID + screenshot) **or on WhatsApp** (button opens WhatsApp with order number, note, price, name and account email pre-filled; the admin's number is set in Admin → Settings). The admin searches the order number (or opens the buyer from Users → "orders"), checks the payment and approves with an access duration. Statuses: `AWAITING_PAYMENT` (number issued) → `PENDING` (buyer confirmed) → `APPROVED`/`REJECTED`. Admins can approve straight from `AWAITING_PAYMENT` when the buyer only messaged on WhatsApp | No payment gateway at launch |
| Device limit (owner rule, 2026-12-11) | A non-admin account works on **max 2 devices** at once. To use a 3rd, sign out on one (logout, or Profile → Devices). The freed slot can be used **immediately** by any device, new or old (the 24 h new-device wait was removed on 2026-12-14 at the owner's request). Admin → Users → Reset devices (lost phone) signs out everywhere. Devices unused for 30 days (refresh-token lifetime) free their slot. Each browser/phone sends a random `X-Device-Id`; signing a device out kills its sessions immediately | Stops account sharing of paid notes |
| PDF delivery | Not raw Supabase signed URLs: the API streams a **server-generated** PDF (preview pages only + baked-in watermark) behind a 2-minute signed token **plus** the user's Bearer token | Stronger than a bare signed URL: the preview never contains locked pages, and an intercepted file is still traceable |

## A2. Design system — the three-colour rule

Owner rule: **three colours only, light + dark themes, colours complement the theme and never irritate.**

| Colour | Role | Light | Dark (softened) |
|---|---|---|---|
| **Neutral** (ink & paper) | backgrounds, surfaces, text, borders, pending/expired states | canvas `#F6F6F9`, surface `#FFFFFF`, line `#E2E2EA`, ink `#17171F`, muted `#5D5D6E` | canvas `#0F0F14`, surface `#17171E`, line `#2A2A35`, ink `#E8E8EE`, muted `#A3A3B2` |
| **Primary** (indigo) | actions, links, selection, success/approved/active, info | `#4F46E5` (soft `#EDEBFD`) | `#8F8AF7` (soft `#24234A`) |
| **Accent** (coral) | errors, rejections, destructive actions, warnings | `#CC4B3F` (soft `#FCECE9`) | `#F08C7F` (soft `#3A2220`) |

How it is enforced:
- **Single source of truth:** `packages/shared/src/theme.ts` (`palette.light`, `palette.dark`, plus `toneOf(status)`, which maps every status to primary, accent or neutral).
- **Web:** `apps/web/src/app/globals.css` defines the tokens as CSS variables for `:root` and `.dark` and **removes Tailwind's default palette** (`--color-*: initial`), so a raw colour such as `bg-red-500` can't even compile. Components use only `bg-canvas / bg-surface / bg-subtle / border-line / text-ink / text-ink-muted / bg-primary / text-on-primary / bg-primary-soft / bg-accent / bg-accent-soft / text-accent-ink`.
- **Web theme switching:** `ThemeProvider` + navbar toggle (Light → Dark → System). The choice is saved in localStorage, and an inline script applies it before first paint, so there is no white flash. The Google button and the browser `theme-color` follow the theme.
- **Mobile:** `apps/mobile/src/lib/theme.tsx` follows the phone's setting (`userInterfaceStyle: automatic`), with a Light / Dark / System switch on the Profile screen saved in SecureStore. Every component reads colours from `useTheme().c`; the navigation bar, status bar and keyboard follow the theme.
- **Documents:** PDF pages stay white (they are paper) but are dimmed in dark mode (`brightness .86`) so they don't glare. Watermarks use the neutral ink.
- The colourful per-subject gradients on note cards and the multi-colour hero were replaced with the soft primary tint.

## B. Folder structure

```
NoteLoop/
├─ app.md                    ← spec + this log
├─ README.md                 ← setup / run / deploy instructions
├─ package.json              ← npm workspaces + root scripts
├─ docker-compose.yml        ← local PostgreSQL
├─ packages/shared/src/      ← enums, constants (access durations, formatters), Zod schemas, API DTO types
├─ apps/api/                 ← NestJS REST API
│  ├─ prisma/schema.prisma, seed.ts
│  └─ src/
│     ├─ main.ts, app.module.ts, load-env.ts, config/env.ts (Zod-validated env)
│     ├─ common/             ← global AuthGuard, decorators (@Public @Roles @RequireVerified), ZodPipe, error filter, file checks
│     ├─ auth/               ← register/login/google/refresh/logout/verify-email, tokens, EmailPolicyService
│     ├─ users/              ← profile, avatar, password
│     ├─ catalog/            ← universities/departments/subjects, featured subjects, app config
│     ├─ notes/              ← browse/detail, seller CRUD + stats + history, viewer session + PDF stream, PdfService
│     ├─ purchases/          ← manual payment flow, PaymentProvider interface, access-expiry cron job
│     ├─ access/             ← "is access active" rules (shared by notes + purchases)
│     ├─ admin/              ← stats, users, notes, purchases (approve/reject/extend/revoke), settings, catalog CRUD
│     ├─ notifications/, mail/ (Resend), storage/ (Supabase + local dev driver), settings/, activity/
├─ apps/web/src/             ← Next.js App Router
│  ├─ app/                   ← / browse notes/[id] (+buy, +view) purchases notifications profile
│  │                            login signup complete-profile verify-email
│  │                            seller/ (dashboard, notes, notes/[id], upload, history)
│  │                            admin/ (dashboard, payments, access, notes, notes/[id], users, catalog, settings)
│  ├─ components/            ← ui kit, ProtectedViewer (PDF.js canvas), CatalogFields, NoteForm, modals…
│  └─ lib/                   ← api client (auto refresh), auth context, queries, form helpers
└─ apps/mobile/              ← Expo + expo-router
   ├─ app/                   ← (auth)/login signup complete-profile, (tabs)/home purchases seller upload notifications profile,
   │                            note/[id] (+buy), viewer/[id], seller-note/[id]
   └─ src/                   ← api (SecureStore), auth, queries, ui kit, Picker, ProtectedViewer (WebView + PDF.js + screen-capture block)
```

## C. Database schema (Prisma, `apps/api/prisma/schema.prisma`)

- **User**: id, name, email (unique), passwordHash?, authProvider (EMAIL/GOOGLE), googleId?, role? (null until a Google user completes their profile), universityId, departmentId, profilePicKey, emailVerified, isBlocked, canViewSalesStats, deletedAt, timestamps. Subjects via **UserSubject** (many-to-many).
- **University** (name, emailDomains[] for a future email restriction) → **Department** → **Subject** (name, code).
- **Note**: sellerId, title, description, universityId/departmentId/subjectId, semester, sellerPrice, adminPrice?, price (effective), fileKey, fileSize, pageCount, previewPages, status (PENDING/APPROVED/REJECTED), rejectionReason, isFeatured, reviewedAt, deletedAt.
- **Purchase**: buyerId, noteId, amount, paymentMethod (MANUAL/GATEWAY), paymentAccountLabel, transactionId, proofImageKey, gatewayRef, status (PENDING/APPROVED/REJECTED/REVOKED), rejectionReason, approvedById, reviewedAt, accessStart, accessEnd, expiryNotifiedAt.
- **Notification**: userId, type, title, message, link, read.
- **RefreshToken** (hashed, rotated), **EmailVerificationToken** (hashed), **Setting** (key/JSON: payment accounts, instructions, default preview pages), **ActivityLog** (seller history + admin audit trail).

## D. What was built (by build-order step)

1. **Monorepo, schema, seed** ✅ npm workspaces, shared package, Prisma schema, seed (admin + 5 universities with departments/subjects + payment accounts + demo seller/buyer + 3 generated sample PDFs), docker-compose for Postgres.
2. **Backend** ✅
   - Auth: email/password (bcrypt 12), Google ID-token verification (`google-auth-library`), complete-profile, JWT access + rotating refresh tokens with reuse detection, email verification via Resend (console fallback in dev), rate limits on auth routes.
   - Global guard reloads the user on every request → blocked/deleted users are cut off immediately (rule 8); `@Roles`, `@RequireVerified`, profile-completion gate.
   - Catalog, profile, notes (browse with cascading filters + search + sort + pagination, home/featured/for-you), seller CRUD (rule 5), sales stats gated by admin (rule 7), history.
   - Validation with the shared Zod schemas on every body/query; normalised error format `{ statusCode, message, errors }`.
3. **Mobile app** ✅ auth (email + Google), complete profile, browse with filters + search + featured subjects, note detail, preview/full reader, buy flow with screenshot upload, my purchases (remaining time) + history, notifications, profile + avatar, seller dashboard (notes/status, sales if enabled, history), upload PDF, edit/delete notes.
4. **Purchase + manual payment proof** ✅ payment info from admin settings, transaction ID + screenshot (magic-byte checked), duplicate transaction-ID guard, one pending/active purchase per note, admin notified.
5. **Admin panel (web)** ✅ dashboard stats (users, sellers, buyers, notes, pending payments, revenue, 30-day revenue, active accesses), payments review with proof viewer + approve (1 day / 2 weeks / 1 month / 4 months / custom days) + reject with reason, access control (extend / revoke), notes (approve/reject, full PDF view, edit, price override, preview pages, featured, delete), users (search/filter, edit name/role, block/unblock, sales-stats permission toggle, delete), catalog CRUD, settings (payment accounts, instructions, default preview pages).
6. **Web app for sellers & buyers** ✅ landing/home, browse, note detail + preview, buy, reader, purchases, notifications, profile, seller dashboard/notes/upload/edit/history, verify-email banner.
7. **Access expiry, notifications, watermarking** ✅ access checked on every request; cron every 10 min sends "access expired" notifications; in-app notifications (+ email for approvals/rejections/extensions and note reviews); server-side watermark baked into every streamed page + client-side canvas watermark; web deterrents (no right-click/select/drag/copy/print/save, blur on tab hide/blur); mobile `usePreventScreenCapture`, iOS screenshot listener, hide on background.
9. **Order numbers + WhatsApp confirmation + 2-device limit** ✅ (owner request 2026-12-11) `Device` table + `DevicesService` (bind on login/sign-up/Google, release on logout, list/remove, admin reset), device id in access + refresh tokens and checked on every request; order numbers on `Purchase` (`orderCode`, nullable `transactionId`, `confirmChannel`, `submittedAt`), `POST /purchases/orders`, `POST /purchases/:id/whatsapp`, admin "Awaiting payment" tab + order-number search + per-buyer view, WhatsApp number setting; web + mobile screens (note page, buy page, purchases, profile devices, admin users/payments/settings). Unit tests for the device rules and the WhatsApp message.
8. **Testing, polish, deployment notes** 🟡 unit tests for PDF preview slicing/watermarking and access-duration maths; README with setup + deployment notes. See "Verification" below for what was actually run.

## E. Verification

Run on 2026-12-11 (Windows, Node 26, npm 11):

| Check | Result |
|---|---|
| `npm install` (workspaces) | ✅ 708 packages |
| `packages/shared` build (`tsc`) | ✅ |
| `prisma validate` + `prisma generate` | ✅ schema valid |
| API type-check (`tsc --noEmit`) | ✅ 0 errors (after fixing 2: a name clash in `AuthService` and a missing seller field) |
| API unit tests (`jest`) | ✅ 17/17 passed (preview slicing, watermark, access durations, **device limit rules** step by step, **WhatsApp message/link**, order-number format) |
| API build (`nest build`) + boot | ✅ every module initialised and every route mapped. Stopped at "can't reach database": no PostgreSQL/Docker on this machine |
| Web type-check | ✅ 0 errors |
| Web production build (`next build`) | ✅ 23 routes compiled |
| Colour rule in compiled web CSS | ✅ no Tailwind default palette colours; all utilities resolve to the theme variables |
| Mobile install (`apps/mobile`, separate from the workspaces) | ✅ 713 packages. Needed `react-dom@19.1.0` (matches Expo's React) and `react-native@0.81.5` (what `expo install --check` expects); now reports "Dependencies are up to date" |
| Upgrade to Expo SDK 58 (owner request 2026-12-11, Expo Go on the phone is SDK 58) | ✅ `expo@58.1.2` + `expo install --fix` (React Native 0.88.2, React 19.3, expo-router 58, TypeScript 6). Fixed 10 type errors from the newer typings (tab icon colour type, `RefreshControl.onRefresh` returning a promise, `ListFooterComponent` null), removed the obsolete `newArchEnabled` key (always on now), added `expo-font` (peer of `@expo/vector-icons`). `tsc` 0 errors, `expo-doctor` 20/20, `expo install --check` up to date, `expo export --platform android` bundles (3.6 MB). Not yet opened on a phone |
| Mobile type-check (`tsc --noEmit`) | ✅ 0 errors (fixed 1: `useSegments()` tuple typing in the root layout) |
| Mobile Android bundle (`expo export --platform android`) | ✅ Metro bundled the whole app (3.5 MB Hermes bytecode); the shared package, zod and all routes resolve |
| Expo Go "Something went wrong" + "Can't reach NoteLoop" (2026-12-12) | ✅ `expo@58.1.3`, `expo-router@58.1.0`; removed the separate `@react-navigation/native` (expo-router 58 ships its own; `ThemeProvider`/`DarkTheme`/`DefaultTheme` now imported from `expo-router`); `metro.config.js` maps `@noteloop/shared` via `extraNodeModules` (Metro does not follow the npm junction on Windows, bundle failed); `src/lib/api.ts` uses the Expo dev-server IP in dev so a changing LAN IP no longer breaks API calls. `tsc` 0 errors, `expo export --platform android` bundles |
| Mobile on a real device | ❌ not run. Screenshot blocking and Google sign-in need a phone or dev build |
| Re-check after the order/device changes | ✅ shared/api/web/mobile type-check, `npm run build` (API + 23 web routes), API boots with the new routes mapped (`/purchases/orders`, `/purchases/:id/whatsapp`, `/users/me/devices`, admin device reset) |
| PostgreSQL | ✅ (owner request 2026-12-11) PostgreSQL 16.16 installed **system-wide** as Windows service `postgresql-16` (auto-start on boot, port 5432, superuser `postgres`/`postgres`). Role + DB `noteloop`/`noteloop` (CREATEDB for Prisma's shadow DB). Docker option kept |
| First migration + seed | ✅ `prisma/migrations/20261210204443_init` created and applied; seed ran (5 universities, admin, demo seller/buyer, 3 sample notes) |
| End-to-end against the real database | ✅ API (`node dist/main.js`) on the live DB: logins (admin/seller/buyer, wrong password → 401), catalog, browse, home feed, preview viewer (PREVIEW, stream without Bearer → 401, watermarked PDF 9 KB), order number `CB-XXXXXX` stable on reopen, payment info, in-app proof (txn + PNG) → PENDING, admin finds it by order number, buyer → admin routes 403, admin opens proof, approve 2 weeks → APPROVED, My purchases, FULL viewer (43 KB > preview), notification, 2-device limit (3rd → 403 `DEVICE_LIMIT`), device list, admin reset kills old sessions (401) and lets a new device in, revoke → back to PREVIEW, seller notes, admin stats. Login rate limit (10/min) also confirmed (429) |
| Production deployment (2026-12-13) | ✅ **Web** https://noteloop-app.vercel.app (old https://nootloop-web.vercel.app still works) (Vercel `noteloop-web`, Mumbai `bom1`) proxies `/api` to the **API** https://noteloop-api.vercel.app (Vercel `noteloop-api`, serverless, Tokyo `hnd1` next to the database). **Supabase** project `gbazqctyaucbxnnumivh` (ap-northeast-1): migration applied (schema diff: none), seeded without demo data, all 14 tables have RLS on and no `anon`/`authenticated` grants (the app uses its own `noteloop_app` role with BYPASSRLS through the transaction pooler), buckets `notes`/`payment-proofs`/`avatars` private. Both Vercel projects are connected to GitHub (push to `main` deploys). Live smoke test: cold start 2.1 s, admin login via the web proxy (Secure HttpOnly first-party cookie), admin stats, avatar upload to Supabase + signed-URL read, public bucket URL refused, cron route 401 without secret, logout. Generated secrets and the admin password are in the gitignored `deploy.secrets.env`. Fixes needed on the way: `npm ci --include=dev` (Vercel exposes `NODE_ENV=production` to the build), explicit `prisma generate` (newer npm skips Prisma's install scripts), `.vercelignore` (the CLI ignores `.gitignore`), awaited bucket check (serverless freezes kill fire-and-forget requests) |
| Speed pass (2026-12-15) | `TtlCache` (TTL + LRU + single-flight) for catalog lists, featured subjects and settings (dropped on admin edits), 10 s cache for the shared home feeds; `SingleFlight` in the auth guard so parallel requests share one user lookup (nothing kept, so blocking still applies at once); home "for you" is one query and the feeds load in parallel; the viewer no longer queries the purchase twice; the PDF watermark skips tiles that fall off the page (100-page PDF: 731 ms → 289 ms, 316 KB → 106 KB); migration `20261215120000_perf_indexes` adds pg_trgm GIN indexes for search and feed/notification sort indexes; web `optimizePackageImports`. Password hashing was measured and left alone (scrypt at equal strength is no faster than bcrypt 12). Not machine learning: nothing here needs scikit-learn |
| Speed pass 2 (2026-12-15, owner asked for "scikit-learn and other algorithms") | Machine learning would not speed up a request/response app, so none was added. Measured from Pakistan: pages come from the Singapore edge cache, but every API call goes to the Tokyo function next to the Tokyo database (≈200–300 ms each), so the work cut **round trips**. (1) Prisma `relationJoins`: a read with relations is 1 SQL query instead of 5 (user + profile, browse page, note detail). (2) Session refresh (runs on every page load of a logged-in user): ~12 sequential DB/storage calls → 3 parallel stages; avatar signed URLs cached 1 h (signed for 2 h). (3) CDN stale-while-revalidate (`@EdgeCache`): catalog (2 min) and anonymous browse/home/note detail (30 s) are answered by the edge near the user; requests with a token are never stored (`Vary: Authorization`, `private, no-store`). (4) Web: public reads (catalog, browse, shared home feeds) are sent without the token so the CDN can answer them; "for you" is a separate `GET /notes/for-you`. (5) Web: a session hint in localStorage lets anonymous visitors skip the refresh call entirely, and an inline `<head>` script starts the refresh while the JS bundles download. Refresh-token rotation, reuse detection, device checks and blocking are unchanged. Trade-off: an admin change to a public note/catalog item can take up to ~30 s (notes) / 2 min (catalog) to show for anonymous visitors |

## F. What's next (suggested)

**Must do before launch**
- [x] ~~Create a Supabase project → set `STORAGE_DRIVER=supabase` + keys; confirm the three buckets are **private**~~ done 2026-12-13 (see "Deployment" in section E).
- [ ] Resend: verify the sending domain, set `RESEND_API_KEY` and `MAIL_FROM`.
- [ ] Google Cloud: create Web, Android and iOS OAuth client IDs; set `GOOGLE_CLIENT_IDS` (API), `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (web), `EXPO_PUBLIC_GOOGLE_*` (mobile).
- [x] ~~Run `npm run db:migrate` against a real Postgres to create the first migration~~ done 2026-12-11 (`apps/api/prisma/migrations/20261210204443_init`). Commit that folder with the first commit.
- [ ] Test the mobile app on a real Android and iOS device (`cd apps/mobile && npx expo start`; dependencies are already installed and aligned) (screen-capture blocking only works on devices / dev builds).
- [ ] Replace the seeded sample payment accounts **and the placeholder WhatsApp number** with real ones (Admin → Settings) and change the admin password.
- [ ] End-to-end test of the full money flow on **staging** (with real Resend + Supabase): sign up → verify email → buy → admin approve → read → expiry. (Done locally on 2026-12-11 with the demo accounts, local storage and console emails.)

**Should do**
- [ ] Forgot-password / reset-password flow (not in the spec; currently only "change password"). More important now that devices are limited.
- [ ] Integration (e2e) tests for the API with a test database (supertest) and Playwright tests for the web.
- [ ] Self-host the PDF.js build for the mobile WebView instead of loading it from jsDelivr.
- [ ] Rasterise pages server-side (e.g. pdfjs + @napi-rs/canvas) to send images instead of PDF bytes, so no PDF ever reaches the client.
- [ ] Email reminders a day before access expires.
- [ ] Admin audit-log page (data is already recorded in `ActivityLog`).
- [ ] Push notifications on mobile (expo-notifications) for approvals.
- [ ] Rate-limit storage with Redis when running more than one API instance (the throttler is in-memory today).

**Later / optional**
- [ ] Online payment gateway: implement `PaymentProvider` (`apps/api/src/purchases/payment-provider.ts`) plus a webhook controller.
- [ ] University-email restriction: fill `University.emailDomains` and set `ENFORCE_UNIVERSITY_EMAIL=true`.
- [ ] Ratings/reviews for notes, seller payouts/commission tracking, dark mode.
