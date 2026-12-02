# QueueLess

Install [Expo Go for SDK 58](https://expo.dev/go) and connect your phone and computer to the same Wi-Fi.

The Expo app for Android, iOS, and web lives in `frontend/`, and the Express API lives in `backend/`.

## Start the app

Open a terminal in the **Queless** folder. For a fresh copy, install Node.js and run `npm install`. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL` to the restricted `queueless_app` connection URL. If you’re starting with a new Supabase project, follow the database restore steps below first.

```powershell
.\run.cmd app
```

This starts Expo and the API. Keep the terminal open while using the app. On macOS or Linux, use `npm run app`.

To open QueueLess in a browser on the same computer, run `.\run.cmd web` on Windows or `npm run web` on macOS or Linux from the project folder. Open `http://localhost:8081` if Expo does not open it automatically. The command also starts the Express API. If you already ran `app`, press **Ctrl+C** in that terminal before switching to `web`.

In Supabase **Database → Tables**, select the **queueless** schema to see the app tables.

## Open on your phone

- **Android.** Open Expo Go, tap **Scan QR code**, and scan the QR code in the terminal.
- **iPhone or iPad.** Sign in to Expo Go and the computer with the same Expo account. In a second PowerShell terminal in the Queless folder, run `.\run.cmd expo:login` and finish signing in in your browser. Run `.\run.cmd expo:whoami` to check the account. Then scan the terminal QR code with the **Camera** app and tap the banner to open QueueLess. On macOS or Linux, use `npm run expo:login` and `npm run expo:whoami`. [Expo sign-in help](https://docs.expo.dev/troubleshooting/expo-go-sign-in-required/)

## Restore the database

Run these steps once on a new Supabase project. Place the supplied `queueless-demo.sql` next to this README and install the PostgreSQL `psql` client.

1. In the Supabase **Connect** dialog, copy the **Session pooler** host and project reference. From the project folder, connect as the database owner. Replace `POOLER_HOST` and `PROJECT_REF` and enter the owner password when prompted. [Supabase psql guide](https://supabase.com/docs/guides/database/psql)

   ```powershell
   psql -X -v ON_ERROR_STOP=1 -W "host=POOLER_HOST port=5432 dbname=postgres user=postgres.PROJECT_REF sslmode=verify-full sslrootcert=backend/certs/supabase-prod-ca-2021.crt"
   ```

2. In `psql`, create the application login and set its password. If the login already exists, reuse it and its password.

   ```sql
   CREATE ROLE queueless_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
   \password queueless_app
   ```

3. In the same owner `psql` session, restore the demo tables and sample data and apply the newer migrations.

   ```text
   BEGIN;
   \i queueless-demo.sql
   SET LOCAL search_path TO queueless;
   \i backend/migrations/003-index-application-queries.sql
   \i backend/migrations/004-dashboard-pagination-and-login-limits.sql
   \i backend/migrations/005-restaurant-locations.sql
   COMMIT;
   ```

4. Run the SQL under [Database administrator grants](#database-administrator-grants) in the same session to grant access to `queueless_app`. Then enter `\q` to exit `psql`.

5. In `backend/.env`, set `DATABASE_URL` using the new app login password. Percent-encode special characters in the password. Keep the owner credentials for database administration. [Supabase database roles](https://supabase.com/docs/guides/database/postgres/roles)

   ```dotenv
   DATABASE_URL="postgresql://queueless_app.PROJECT_REF:ENCODED_PASSWORD@POOLER_HOST:5432/postgres?sslmode=verify-full"
   ```

6. Run `.\run.cmd db:check` on Windows or `npm run db:check` on macOS or Linux. Then start the app using the steps above. The assessment demo administrator signs in as `admin@queueless.demo` with `QueueLess123!`.

For an existing QueueLess database, connect as the owner and apply the migrations below. Then run the grants under [Database administrator grants](#database-administrator-grants) before starting the updated API.

```text
BEGIN;
SET LOCAL search_path TO queueless;
\i backend/migrations/003-index-application-queries.sql
\i backend/migrations/004-dashboard-pagination-and-login-limits.sql
\i backend/migrations/005-restaurant-locations.sql
COMMIT;
```

### Database administrator grants

```sql
BEGIN;

REVOKE ALL ON SCHEMA queueless FROM PUBLIC, queueless_app;
GRANT USAGE ON SCHEMA queueless TO queueless_app;

DO $$
DECLARE
  access record;
BEGIN
  FOR access IN
    SELECT * FROM (VALUES
      ('restaurants', 'SELECT, INSERT, UPDATE'),
      ('users', 'SELECT, INSERT, UPDATE'),
      ('sessions', 'SELECT, INSERT, DELETE'),
      ('menu_items', 'SELECT, INSERT, UPDATE'),
      ('queue_entries', 'SELECT, INSERT, UPDATE'),
      ('pre_orders', 'SELECT, INSERT, UPDATE'),
      ('order_items', 'SELECT, INSERT'),
      ('service_records', 'SELECT, INSERT'),
      ('qr_receipts', 'SELECT, INSERT, DELETE'),
      ('api_keys', 'SELECT, INSERT, UPDATE'),
      ('login_attempts', 'SELECT, INSERT, UPDATE, DELETE')
    ) AS permissions(table_name, privileges)
  LOOP
    EXECUTE format('REVOKE ALL ON TABLE queueless.%I FROM PUBLIC, queueless_app', access.table_name);
    EXECUTE format('GRANT %s ON TABLE queueless.%I TO queueless_app', access.privileges, access.table_name);
    EXECUTE format('DROP POLICY IF EXISTS queueless_app_access ON queueless.%I', access.table_name);
    EXECUTE format(
      'CREATE POLICY queueless_app_access ON queueless.%I TO queueless_app USING (true) WITH CHECK (true)',
      access.table_name
    );
  END LOOP;
END
$$;

COMMIT;
```
