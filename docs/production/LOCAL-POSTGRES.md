# Move production to local PostgreSQL

The app now connects through the standard PostgreSQL driver. `DATABASE_URL` should point to PostgreSQL on the application server, and student photos live in the ignored `storage/student-photos` directory. Keep both the database and photo directory on persistent storage and include them in backups.

## One-time reset to one Supervisor

The guarded helper clears app rows, schools, sessions, audit/security history, and locally uploaded student photos. It preserves exactly one Supervisor account and only permits the local `imyitwarire` database. Run it once, then remove the helper from the server and GitHub after confirming the counts. The separate database dump in `/var/backups/imyitwarire` is retained.

```bash
set -e
cd /var/www/imyitwarire
/home/ubuntu/.npm-global/bin/pm2 stop imyitwarire
reset_status=0
CONFIRM_DATABASE_RESET=WIPE_ALL_KEEP_SUPERVISOR node --env-file=.env.production scripts/reset-production-keep-supervisor.mjs || reset_status=$?
if [ "$reset_status" -eq 0 ]; then
  verification=$(sudo -u postgres psql -Atc "SELECT (SELECT count(*) FROM imy_staff WHERE role='Supervisor'),(SELECT count(*) FROM imy_staff WHERE role<>'Supervisor'),(SELECT count(*) FROM imy_schools);" imyitwarire) || reset_status=$?
  printf '%s\n' "$verification"
  [ "$verification" = "1|0|0" ] || reset_status=1
fi
/home/ubuntu/.npm-global/bin/pm2 restart imyitwarire --update-env
/home/ubuntu/.npm-global/bin/pm2 save
if [ "$reset_status" -ne 0 ]; then exit "$reset_status"; fi
```

The database count should be `1|0|0`. Supervisor sessions are cleared, so sign in again with the retained credentials. The Supervisor can then create the first school.

## Provision the local database

Run on the Ubuntu app server. Skip package installation or database creation if those steps are already complete.

```bash
sudo apt update
sudo apt install -y postgresql postgresql-client
sudo systemctl enable --now postgresql
sudo -u postgres psql
```

At the PostgreSQL prompt, create a dedicated login and database. If the role or database already exists, keep it and skip its `CREATE` statement.

```sql
CREATE ROLE imyitwarire_app LOGIN;
\password imyitwarire_app
CREATE DATABASE imyitwarire OWNER imyitwarire_app;
\q
```

Use a generated hex password so it does not need URL escaping in `DATABASE_URL`:

```bash
openssl rand -hex 24
```

Enter that password at the hidden `\password` prompts and later in `.env.production`.

## Preserve the existing records

To keep current schools, staff, supervisor account, sessions, and records, export the existing database once and restore it locally. Use the **direct PostgreSQL connection string** from the current database provider for this one-time export. Keep it private and do not put it in chat or shell history.

```bash
umask 077
mkdir -p /var/backups/imyitwarire
read -rsp "Current database URL for one-time export: " SOURCE_DATABASE_URL
printf '\n'
pg_dump --format=custom --no-owner --no-acl --file=/var/backups/imyitwarire/before-local.dump "$SOURCE_DATABASE_URL"
unset SOURCE_DATABASE_URL
sudo install -o postgres -g postgres -m 600 /var/backups/imyitwarire/before-local.dump /var/lib/postgresql/imyitwarire-before-local.dump
sudo -u postgres pg_restore --no-owner --no-acl --role=imyitwarire_app --exit-on-error --dbname=imyitwarire /var/lib/postgresql/imyitwarire-before-local.dump
```

The export is a one-time bridge to preserve records. The running app no longer uses the former hosted database. Keep the dump as a private backup until you confirm the local app and backup restore work.

## Switch the app and move old pictures

Deploy the updated source, then edit `.env.production` and set:

```dotenv
DATABASE_URL=postgresql://imyitwarire_app:YOUR_HEX_PASSWORD@127.0.0.1:5432/imyitwarire
```

Remove old `CLOUDINARY_*` settings. Install dependencies, build, and migrate existing hosted photos after the old records have been restored and the app is pointed at local PostgreSQL:

```bash
cd /var/www/imyitwarire
npm ci
npm run build
node --env-file=.env.production scripts/migrate-photos-local.mjs
```

The photo migration downloads valid existing JPEG, PNG, and WebP student photos, stores them locally, and updates their student records. It stops on an invalid or unavailable image so the affected data can be reviewed before proceeding. Back up `storage/student-photos` with the database.

Then restart the existing PM2 app:

```bash
/home/ubuntu/.npm-global/bin/pm2 restart imyitwarire --update-env
/home/ubuntu/.npm-global/bin/pm2 save
curl -I http://127.0.0.1:3000
```

Do not run provisioning commands over a restored production database. This reset keeps the existing Supervisor and creates no default school or sample records.
