# Millet Cafe

Campus food ordering for delivery or counter pickup. The Next.js app uses Supabase PostgreSQL and Auth. The Android client loads a hosted web deployment through Capacitor.

Customers order from the menu, track preparation and cancel before acceptance. Kitchens handle assigned outlets. Couriers go on duty, claim ready deliveries and confirm receipt with a six-digit customer code. Admins manage menus, coupons, location fees and opening hours.

Orders use cash on delivery. Online payment, payment reconciliation, refunds and payout transfers are outside this release. Courier earnings record ₹15 per completed delivery. The tracker polls every eight seconds while visible. Estimates use the outlet’s configured preparation and delivery minutes. There is no live GPS feed.

## Setup

Use Node.js 24 and a dedicated Supabase project. Copy .env.example to .env.local. Set the Supabase URL, anon key, server-only service role key and a random SESSION_SECRET (for example, generate with `openssl rand -hex 32`). Set ADMIN_USERNAME and ADMIN_PASSWORD for the separate administrator login. Use HTTPS for deployed checkout.

1. For a new database, run [schema.sql](supabase/schema.sql). Existing installations should skip this step.
2. Apply [order integrity](supabase/migrations/20261227064242_order_integrity.sql), [operations](supabase/migrations/20261227064244_operations.sql) and [push](supabase/migrations/20261227064247_push.sql) from this branch. Use the final versions of all three files. Only use [seed.sql](supabase/seed.sql) for demo data in a fresh development project.
3. Register staff through normal signup. In the database, assign the profile role restaurant_owner and add a restaurant_users row for each authorized outlet. For delivery_partner, create one delivery_partners row with the profile ID as user_id. Have staff sign in again.
4. Run `npm ci` and `npm run dev`. Open http://localhost:3000. Staff routes are /restaurant/dashboard, /delivery/dashboard and /admin/dashboard.

## Existing deployment

Back up the database and test on staging. Resolve duplicate delivery_partners rows for a single user before creating the unique index. Check legacy stock counts and settings JSON. Pause ordering while migrating and deploying the matching server and client. Old clients do not send retry IDs. Refresh existing sessions after changing SESSION_SECRET.

Check outstanding deliveries before reopening. An admin can return an unassigned in-transit order to the ready queue. Review opening hours before enabling enforcement per outlet. Hours use Asia/Kolkata, support overnight service and treat matching times as all day. Review the ₹15 fee, 5% tax and location fees before launch.

Verify with separate customer, kitchen and courier accounts. Place a delivery, accept it, prepare it, mark it ready, claim it, enter the code from customer tracking and verify history and earnings. Repeat with counter pickup and test cancellation. Check failed checkout preserves the bag.

## Checks

Run `npm run lint`, `npm run typecheck` and `npm run build`. The database suite writes fixtures. Use an empty disposable PostgreSQL instance with uuid-ossp available. Never run tests/bootstrap.sql on Supabase.

```sh
export TEST_DATABASE_URL=postgresql://localhost/millet_test
for file in tests/bootstrap.sql supabase/schema.sql supabase/migrations/*.sql supabase/seed.sql; do
  psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f "$file" || exit 1
done
npm test
```

The GitHub workflow runs these checks with PostgreSQL 16. The database suite covers transactions and concurrent requests. It does not exercise hosted Supabase Auth or device behavior.

## Android

Install the Android SDK and JDK 21. Set CAPACITOR_SERVER_URL to your HTTPS deployment before running `npm run cap:sync` and `npm run apk:debug`. The existing app ID and user-agent marker are retained for upgrade compatibility.

## Operating the cafe

- Kitchen tickets open on active work, oldest first. Filter by stage, search by ticket, name, roll number or building, or switch to History for completed and cancelled tickets.
- While the app is open, the order feed shows a brief notice for incoming tickets, deliveries ready to claim and changes to a customer's order. These notices use the visible page's refresh cycle. They do not run when the app is closed.
- The admin daily report uses the order placement date in India. Select a date and outlet and click Refresh to fetch the latest figures. Completed value includes delivery and tax, after discounts. The CSV includes all stages, including cancelled orders, so filter by status before calculating totals. Low stock is a current snapshot of dishes with five or fewer portions.

## Browser tests

Build without live credentials to use the demonstration catalog. Run `npx playwright install chromium` then `npm run test:browser`. Set CHROMIUM_PATH to use an installed Chromium executable. The suite starts a local production server on port 3786, checks mobile and desktop layouts, runs axe accessibility scans and tests cart totals and sign-in redirects. Staff interface tests use simulated order and report responses. The separate database suite tests the PostgreSQL routines.

## Connected deployment

The production project is separate from CI. In the deployment environment set the verified Supabase URL and publishable key (NEXT_PUBLIC_SUPABASE_ANON_KEY), SUPABASE_SERVICE_ROLE_KEY, SESSION_SECRET and admin credentials. For existing deployments without SESSION_SECRET, the server derives a separate signing key from the private Supabase service credential using HKDF. Changing that credential or setting SESSION_SECRET invalidates existing sessions. Never put service credentials in public variables or the repository. Review any duplicate legacy stock entries. Migration 001 imports the newest row per dish. Existing installs that ran the older migration should reconcile stock manually before rollout.

The Supabase staff journey workflow creates an isolated stack with real Auth and PostgREST. It signs in three separate browser sessions, creates an order with the app API, checks the kitchen and courier screens, retries checkout and completes a verified delivery. Run this against disposable data only. The browser suite with fixtures also runs independently.

### Background notifications

1. Register a web app and an Android app with package com.noirdelivery.app in one Firebase project. Enable the Cloud Messaging API. Set NEXT_PUBLIC_FIREBASE_CONFIG to the web configuration JSON, NEXT_PUBLIC_FIREBASE_VAPID_KEY to the public web push key, and FIREBASE_SERVICE_ACCOUNT_JSON to a server-only credential with messaging permission.
2. Put the Android configuration at android/app/google-services.json or store its base64 contents in the GitHub secret GOOGLE_SERVICES_BASE64. Run npm run cap:sync and build a fresh app. Enable NEXT_PUBLIC_PUSH_ENABLED=true in the hosted build and redeploy over HTTPS. Use a version of the Android app that includes the native plugin.
3. Sign in as a customer, kitchen owner or courier and select **Enable device alerts** above the footer. Grant permission. Background the app, advance an order from another session and confirm receipt. Test opt-out and logout. In-page notices remain available without Firebase.
4. The server sends after an order commit. Jobs are leased in batches of 30, retried up to five times and expire after 30 minutes. Alerts are best effort and may repeat. No handover codes, addresses or customer names are sent. Use the authenticated feed for current status.

### Operations and Android

- On main, GitHub checks /api/health every five minutes subject to runner delays. The original repository defaults to https://delivery-application-omega.vercel.app for health checks. Forks must set MILLET_URL. To enable push retries, explicitly set the repository variable MILLET_URL to your trusted HTTPS origin without a trailing slash and set CRON_SECRET to the same random value in the server environment and GitHub Actions secrets. Opt into failed-workflow notifications. Health checks verify database reads and required configuration. They do not validate Firebase delivery. Review server logs for readiness_failed, push_failed and push_dispatch_unavailable.
- Run npm run test:load with TEST_DATABASE_URL pointing to a disposable localhost database after setup. The test writes 200 orders using 40 customers and asserts retry, inventory and completion counts. These are database transaction timings, not end-to-end latency.
- Android CI produces a debug APK and instrumentation APK. To run on physical hardware after merging, enable Firebase Test Lab, set up GitHub workload identity federation for Test Lab, and set GCP_PROVIDER, TEST_LAB_SERVICE_ACCOUNT, FIREBASE_PROJECT and TEST_LAB_DEVICE (a supported physical model and OS from the Test Lab catalog). Run the Android workflow manually with physical enabled. This consumes quota and may incur charges. It opens the actual WebView and checks for the hosted menu over HTTPS. Test background delivery separately with two sessions.
