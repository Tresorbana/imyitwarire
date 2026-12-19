# Production handoff, 5 December 2026

The school acceptance workbook and presenter PDF are in this directory. The workbook contains 94 portal scenarios, 20 security checks and 12 release checks. Its human results intentionally start at **Not run**; automated checks do not sign off school acceptance.

## Verified locally

- 72 unit/regression tests pass. Production build succeeds. `npm audit --omit=dev` reports zero known advisories after updating DOMPurify to 3.5.0.
- All 17 isolated integration groups pass, using real HTTP requests and headless Chrome against a disposable PostgreSQL schema. The test verifies schema isolation and confirms the public school revision/data remain unchanged, then drops the test schema.
- Checks include all nine role logins, mandatory Supervisor password replacement, endpoint role permissions, teacher class/subject restrictions, parent/student and custody IDOR, SQL-injection values, stored XSS, CSP enforcement, CSRF rejection, bounded JSON/prototype keys, immutable incidents, teacher review, nurse confirmation, home leave, duplicate leave prevention, concurrent withdrawals, parent resolution/expiry, PDF generation, promotions, monitoring and login throttling.
- The Supervisor account was provisioned using server-only environment inputs. Initial login and the mandatory password-change gate were verified. No bootstrap password is stored in the repository or these documents.
- The security migration was applied to the connected database. Existing demo accounts were retained as requested; seven accounts now require password replacement and their previous sessions were revoked. Initial credentials expire after seven days. School records were preserved.

## Operational limits and remaining checks

Twilio SMS/WhatsApp and APP_URL were absent from local production preflight. Real message delivery requires production credentials and an approved test recipient. Student photo uploads are stored in the persistent `storage/student-photos` directory. Hosting environment settings may differ and must be checked there. No external cloud scan was run; the owner excluded it.

The integration run is functional/security regression testing, not a capacity benchmark. Its 206 logged requests included intentionally denied requests and no server errors; average API work was about 1.49 seconds and p95 about 5.43 seconds over the local-to-hosted-database connection. Production latency, realistic load, backup restoration and hosting/database alerting still require operator acceptance.

The Supervisor provides read-only totals, recent security events, audit activity, configuration indicators and past-24-hour API timings. Security signals are not automatically confirmed breaches. It does not inspect host CPU/memory or detect every attack. Logs omit request bodies, passwords and session tokens. Operators must choose retention and access rules and use provider monitoring for infrastructure.

## Remote startup tampering

Fetch revealed that `origin/main` had been force-updated to `8a7c0d5`. Compared with the verified local application, that tree added an obfuscated payload to `next.config.mjs`, added `init`, changed dev/build/start to execute it, and removed `.env*` from `.gitignore`. Those changes were inspected as text and were not executed. The final release preserves verified application code, keeps environment exclusions and removes the injected startup changes from the remote tip.

If that remote version ran in hosting or on another computer, rotate the secrets available to that process and review GitHub/hosting access and logs. Local testing cannot establish whether those other environments were affected.

## Deployment and recovery

1. Back up the production database and verify restoration separately. Preserve school and ledger history.
2. Set server-only DATABASE_URL and any required delivery/photo credentials. Set APP_URL to the public HTTPS sign-in address.
3. For an existing installation, run the existing care/workflow/parent-issue migrations, then `npm run migrate:security`. The latter preserves records and will stop if duplicate open home leave or arrived nurse records violate its new uniqueness indexes. Resolve those records through an authorized workflow rather than deleting history.
4. Build/deploy the committed release. Confirm HTTPS, each issued role login and the actual production integrations. Replace known demo passwords before public exposure.
5. Provision a Supervisor only from a trusted operator shell using SUPERVISOR_EMAIL/SUPERVISOR_PASSWORD and `npm run provision:supervisor`. This is idempotent and does not reset an existing account. The role cannot be granted or edited through ordinary staff management. Delete the bootstrap password from the shell/environment afterward. Initial replacement is mandatory before monitoring opens.
6. To repeat security regression checks, first build the app, then run `npm run test:security` with DATABASE_URL for a database where the operator may create/drop disposable `imy_uat_*` schemas. The runner uses ports 3011/9226 and its own Chrome profile, never a live user browser. Review `.local/release/integration-results.json`. It deliberately does not send live SMS or upload photos.
7. Complete the UAT workbook, resolve release-blocking defects and record the school owner's decision. These checks reduce identified risks; they cannot certify that no vulnerability exists.

To recover a rejected startup deployment, redeploy the verified commit. Database changes here are additive except for role-constraint extension and explicit initial-password/session hardening; keep the monitoring tables and preserve ledger/history data. For account recovery, use authorized staff password management or a trusted operator; do not restore known demo passwords.
