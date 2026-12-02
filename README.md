# QueueLess

## Restore the database

Create a new Supabase project and install `psql`. Run commands from the project folder. The [PostgreSQL dump](<database dump/queueless-demo.sql>) includes sample restaurants, menu items, queue entries, and demo accounts.

1. In Supabase, open **Connect → Session pooler**. Replace `POOLER_HOST` and `PROJECT_REF` below. Enter the database owner password when prompted.

   ```powershell
   psql -X -v ON_ERROR_STOP=1 -W "host=POOLER_HOST port=5432 dbname=postgres user=postgres.PROJECT_REF sslmode=verify-full sslrootcert=backend/certs/supabase-prod-ca-2021.crt"
   ```

2. In `psql`, create the app login and set its password.

   ```sql
   CREATE ROLE queueless_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
   \password queueless_app
   ```

3. In the same session, import the dump and apply the latest migrations.

   ```text
   BEGIN;
   \i 'database dump/queueless-demo.sql'
   SET LOCAL search_path TO queueless;
   \i backend/migrations/003-index-application-queries.sql
   \i backend/migrations/004-dashboard-pagination-and-login-limits.sql
   \i backend/migrations/005-restaurant-locations.sql
   COMMIT;
   ```

4. After the import finishes, paste the [database grants](#database-administrator-grants) SQL into the same `psql` session. When it completes, enter `\q` to exit.

5. Copy `backend/.env.example` to `backend/.env` and set the URL below. URL-encode special characters in the app login password. Then go to [Set up the project](#set-up-the-project).

   ```dotenv
   DATABASE_URL="postgresql://queueless_app.PROJECT_REF:ENCODED_PASSWORD@POOLER_HOST:5432/postgres?sslmode=verify-full"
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

## Set up the project

1. Install Node.js 22.16 or later in the 22.x series.
2. In the Queless folder, run `npm ci`.
3. Run `npm run db:check`. Look for `PostgreSQL connection OK`.

You only need `DATABASE_URL` to run QueueLess.

## Open QueueLess

| Where | Run from the Queless folder | Open the app |
| --- | --- | --- |
| Web | `npm run web` | Visit `http://localhost:8081`. |
| Android | `npm run app` | In Expo Go, tap **Scan QR code** and scan the QR code in the terminal. |
| iPhone or iPad | `npm run app` | Scan the QR code in the terminal with the **Camera** app, then tap the banner to open Expo Go. |

On your phone, install [Expo Go for SDK 58](https://expo.dev/go) and use the same Wi-Fi as your computer. If Expo asks you to sign in, run `npm run expo:login` on the computer and use the same Expo account on both devices.

Both commands start Expo and the API. Keep the terminal open. Press **Ctrl+C** to stop.

## Administrator sign-in

After restoring `queueless-demo.sql`, use the administrator account included in the dump.

- **Email** `admin@queueless.demo`
- **Password** `QueueLess123!`
