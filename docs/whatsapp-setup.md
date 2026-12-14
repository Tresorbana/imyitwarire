# WhatsApp setup

The app is prepared for Meta's WhatsApp Cloud API. Live sends stay disabled until the API credentials and approved templates are supplied.

## Server settings

Set these environment variables in the deployment environment (keep secrets out of source control):

- `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` from the WhatsApp Cloud API setup.
- `WHATSAPP_API_VERSION` (defaults to `v27.0`) and `WHATSAPP_TEMPLATE_LANGUAGE` (defaults to `en`).
- Approved template names: `WHATSAPP_NOTICE_TEMPLATE`, `WHATSAPP_CREDENTIAL_TEMPLATE`, and `WHATSAPP_WEEKLY_TEMPLATE`.
- `APP_URL` as the public HTTPS sign-in URL.
- `WHATSAPP_WEEKLY_CRON_SECRET` as a long random secret.

Parent phones must be stored in international format, such as `+250780000001`. New incidents create a WhatsApp notice draft. The approved notice template is sent with three body parameters: student name, class, and notice text. Temporary parent credentials use five body parameters: school, student, sign-in URL, login, and password/expiry. Weekly reports use three body parameters: school, student, and report summary. Create and approve templates with those parameter counts before enabling their matching delivery.

## Weekly schedule

The deployment needs an external scheduler because the app may run as a serverless service. Schedule a `POST` to `/api/whatsapp/weekly-reports` every Monday at 06:00 Africa/Kigali, with header `Authorization: Bearer <WHATSAPP_WEEKLY_CRON_SECRET>`. The route builds the current-term academic and conduct summary for each student with a valid parent phone. It records one send per student and Kigali week; scheduler retries skip successful sends and can retry failed submissions.

The endpoint returns counts for `sent`, `skipped`, and `failed`. `sent` means the WhatsApp API accepted the request, not that the parent received or read it. Check the provider dashboard for final delivery status. Weekly reports include the current average based on recorded subjects, marks updated during the week, current conduct balance, and incident counts.

## Parent cases and comments

Parent follow-up invitations are issue-scoped and expire within 1–168 hours. Parents can comment on their invited case; school staff can review and reply in Parent follow-up. Resolving a case revokes temporary access and invalidates sessions. This workflow works without the WhatsApp API; WhatsApp credential delivery becomes available once its approved template is configured, while private copy remains available.
