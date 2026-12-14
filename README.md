# Imyitwarire — school discipline office

Next.js App Router with authenticated API routes and Neon PostgreSQL persistence. The old static prototype remains in `dist/` as a reference; run Next.js for current features.

## Run

Use Node.js 22 or newer. Copy `.env.example` to `.env.local`, configure `DATABASE_URL` and the initial administrator's `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` (12 to 128 characters), then run:

```powershell
npm install
npm run seed
npm run dev
```

Setup creates one administrator and no sample students or classes. School environment variables are optional: the first administrator signs in and completes **Set up your school**, including school identity, contacts, academic year, term name and maximum conduct marks. All these settings remain editable under **School**. Use **Edit term marks** to rename the open term, edit its academic year or change its maximum. Archived terms preserve their history.

Open http://localhost:3000. Production uses `npm run build` and `npm start` on a Node-capable host with the environment variables configured. This app has not been deployed.

Choose English, French (fr) or Ikinyarwanda using the language selector, including on the sign-in screen. The choice persists in this browser. The shared catalog in `public/translations.json` covers interface labels, dialogs, instructions, validation messages and report headings. User-authored names, notes and message templates remain school data. Excel import templates keep canonical column names; academic imports also recognize French and Kinyarwanda headings.

**My account** edits your name, email and password. Saving requires the current password and revokes sessions on all devices. Management controls role assignments, permissions and family links through Staff.

For an existing demonstration installation, first change the administrator email in **My account**. Then use **School > Remove demo setup**. This disables `@demo.school` accounts, revokes their sessions and unlinks their family access. It removes the exact original sample roster only if no school or portal history has been recorded. If sample records have changed or have history, removal stops rather than deleting that history. Existing real records are preserved. No database cleanup is run automatically during deployment.

## Managing the school

### DOS, teacher and family portals

The expanded portals have dedicated navigation, dashboards, searchable records and icon-only mobile tabs:

- **DOS:** Overview, Students, Classes, Academics and Reports. Register or edit students and parent phone numbers; import up to 2,000 students from Excel after an all-row validation preview; create/edit classes and patron/matron assignments; transfer selected students with a reason and retained enrollment history. Enter, edit, import or remove academic assessments in the open term. Student codes stay fixed; use the transfer workflow to change a class. A transfer applies the destination class conduct baseline and retains prior incident membership. School settings, conduct deductions, parent-account links and year-end promotions remain with the existing management roles.
- **Teachers:** My subjects & classes, Academic marks, Class performance, My reports, Students, Codebook and Exports. The Headmaster assigns subject/class pairs when creating or editing the teacher account. Teachers may enter, edit, delete or upload assessments only for those assignments; they cannot deduct conduct marks or view private family conversations.
- **Families:** Overview, Academics, Conduct, Conversations and Reports. Switch between linked children, see subject assessments and conduct summaries, review incident history and acknowledgments, send incident-specific comments and read discipline replies. The school contact card shows the saved school identity and contact details.
- **Comment visibility:** the Headmaster, Head of Discipline, patrons and matrons see all parent comments in Discipline Inbox and can review/reply. Family accounts linked to the same student can see that student's comments and replies, including comments from other linked family members. DOS and Teacher accounts receive no parent comments. Adding a comment does not change marks or acknowledgment status.
- **Portal reports:** school-branded PDF, Excel and on-screen preview use the same server-authorized record scope. Filter by class, permitted student, search and dates; teachers can also filter report status. Dates filter enrollment movements, teacher incidents, conduct history and conversations as applicable. Academic records always cover the selected term. Academic subject percentages use total score divided by total maximum across assessments. The overall academic average weights recorded subjects equally; missing assessments are excluded rather than treated as zero. Class averages and provisional positions use recorded academic results and show coverage. PDFs repeat school/contact details, table headings, generation time and page numbers. Excel includes a system-generated report-details sheet.

Archived-term enrollment and academic records are read-only. School enrollment writes check the school revision and append audit entries. Student registration previews do not save records. Parent account links must still be configured by the Headmaster.

The Headmaster creates and edits staff accounts (including DOS, Teacher and Nurse) in **Staff**. New parent access is issued from **Parent follow-up**, tied to one school issue, with a fixed expiry. Account edits revoke active sessions.

- **Dean of studies:** enter a class assessment in **Academics > Class marks sheet**, with any subject and maximum, then review and save the whole class. Import `.xlsx` reports using either `Code`, `Subject`, `Assessment`, `Score`, `Maximum` rows or `Code` plus one column per subject. For subject-column reports specify the assessment name and shared maximum; blank scores are skipped. Import previews are validated server-side before saving. PDF/image report extraction is not supported. Use registered student codes. Preview validates all rows; saving updates matching student/term/subject/assessment records atomically. Different assessments can have different maxima. Up to 2,000 rows per workbook import; academic and disciplinary marks are separate. The Headmaster can also import from the discipline inbox.
- **Teacher:** report an incident using student, category, date and notes. Teachers can see the status and review note on their own reports. They cannot deduct conduct marks, view family data or use the discipline dashboard. Discipline staff use **Inbox** to close the report without deduction or record it as a deduction under their own authorization. A report can be reviewed once; a report from an archived term cannot become a new deduction.
- **Review follow-up:** Overview shows pending teacher/family item counts when the workspace refreshes or loads. Teacher report review offers a non-saving deduction preview with the resulting conduct balance, support indicator and number of parent drafts. Saving checks authorization and revision again and commits the school change, resolved report and audit entry atomically. Family comments can receive an optional discipline response, visible only to accounts linked to that student; reviewed comments cannot be overwritten by another review action.
- **Parent/family:** view only linked students, their selected-term academic/conduct marks and incident history. Comments can be added to signed or pending incidents. Comments do not change marks or sign an acknowledgment; discipline staff review them in Inbox. Parent accounts have no school-wide search or scanning access.
- **Student lookup:** search by names, codes, classes or directory filters. Card and camera scanning are removed. Opening a profile is read-only and no longer creates scan-history records. Historical scan records remain preserved in backups.
- **Limits and indicators:** the Headmaster (or Head of discipline for patrons/matrons) can set an officer's numeric maximum per deduction/acknowledgment in Staff. Blank means no additional officer cap; term and remaining-balance checks still apply. Inbox → Support thresholds configures remaining-mark percentages and a repeated-incident count. Indicators are Good standing, Needs support or Priority review, based on selected-term records. These are support prompts, not personality labels. Defaults are 50% for support, 25% for priority review and three incidents for repeated-incident follow-up.
- **Suspension decisions:** management can use a student's **Record management action** to record a guidance meeting, weekend suspension or suspension with dates and a decision note. Thresholds recommend review; they never automatically impose a suspension. Recording an action does not automatically notify a family or alter enrollment.

The complete school JSON export is now management-only and includes portal records (marks, scans, teacher reports, family comments/links and management actions). It still excludes password hashes and sessions, and there is no restore interface. Full-term Excel reports remain discipline reports; they do not include the separate portal tables.

### Promotion, codebook and staff performance

Use **Classes → Start promotion** for year-end rollover. Set the new year/term and maximum, review suggested destination classes, select students who repeat, and preview the complete roster before confirming. Missing destination classes are created automatically. The previous open term is archived in the same transaction as promotion; its roster and marks remain intact. The preview does not save anything. Leave a class destination unchanged to keep those students in place; select individual repeaters to explicitly record a repeating year.

**Codebook** lists every registered offense with its suggested mark deduction, punishment/response and guidance. Management can add or edit these rules. Export the whole codebook or search results to school-branded PDF or Excel. Existing offenses without a saved punishment show that the discipline office determines the response; the app does not invent school policy.

**Staff** is a dedicated management screen. The Headmaster sees all staff; the Head of discipline sees only patrons and matrons. Review incidents recorded, signed/pending acknowledgments, students involved and last activity for the selected term/date range. Export team reports or an individual staff PDF. These reports measure activity and case follow-through, not disciplinary severity. Stable staff IDs preserve attribution when a staff member is renamed.

On phones, the fixed bottom bar uses accessible icon-only tabs for Overview, Students, Incidents, Reports and More. **More** opens Classes, Codebook, Notices, Staff (management only) and School. Term selection stays at the top of each screen.

The legacy UI now mounts after React hydration inside a client-owned container. Dependent scripts load sequentially after mounting, so sign-in startup cannot mutate server-rendered markup before hydration.

- **Classes:** create classes, edit levels and assigned patron/matron names, set opening marks, and transfer, promote or repeat students. Create destination classes before importing or moving students.
- **School:** edit the school name, location, contacts and motto; create terms with any positive maximum (40, 60, etc.); configure offense defaults and the WhatsApp notice preview.
- **Students:** add/edit records and upload `.xlsx` with `Name`, `Code`, `Class`, `Parent phone` columns. Review validation errors before committing valid rows. Download the template and keep phone cells as text.
- **Incidents:** choose a student or whole class, override suggested marks, or select Other and enter a description. The server derives staff attribution, affected students and parent messages.
- **Reports:** date/class/offense/officer/acknowledgment/search filters; scores, classes, incidents, pending acknowledgments, repeat incidents, low scores, offenses, staff activity, notices and movements. Full term Excel exports include all sections. PDFs include saved school identity, repeated letterhead/table headings, wrapped cells, page numbers, generation time and reference.
- **School → Export complete school data:** JSON backup of every term, students, incidents, notices, templates and movements. Password hashes, sessions and server audit records are excluded. Backups are exports; a restore interface is not included.

## Marks and year-end behavior

A student's balance is their current class opening mark for the selected term minus incidents that affected that student, clamped at zero. Whole-class incidents snapshot enrolled student codes; later arrivals do not inherit historical incidents. Shared class marks are the opening mark minus class incidents. Student averages are displayed separately.

Example: S1A opens at 32.3/40. An individual loses 4 and then a class incident deducts 2. That student has 26.3/40; the class shared balance is 30.3/40. During a transfer, the destination class opening mark applies and existing deductions follow the student.

Create the new academic year's term **before** promotions/repeats. This archives the prior term's roster and preserves its classes and scores. The new term has its own maximum and no prior deductions. Archived incidents, rosters and marks cannot be edited.

Date filters apply to incident, movement and notice events. Scores always show the selected term's balance, not a reconstructed balance as of a date. Full term exports ignore filters. Risk means below 50% of the maximum; repeat incidents means more than one incident in the filtered range.

## WhatsApp

Only WhatsApp is used for parent messaging. New incidents create WhatsApp drafts. Temporary issue credentials can be copied privately or sent with an approved WhatsApp template. Weekly student updates are prepared for Monday delivery in Kigali time through the scheduled endpoint. Configure the Meta Cloud API credentials, template names, and weekly scheduler described in [WhatsApp setup](docs/whatsapp-setup.md). Until these are set, sending stays disabled and parent case comments continue to work in the app.

`submitted` means the WhatsApp API accepted the request, not confirmed delivery. Check provider delivery status in Meta. Scheduler calls are deduplicated per student per Kigali week; failed reports can be retried.

## Storage and checks

Tables use the `imy_` prefix. School data is a versioned JSONB aggregate in PostgreSQL. Writes use optimistic revision checks and audit records in the same transaction. Staff, sessions, login throttling, message submissions and audit entries use separate tables. For larger enrollment or high write volumes, normalize the aggregate into individual tables; this implementation loads the school's records as a unit.

```powershell
npm test
npm run build
```

Tests cover decimal baselines, adjustable scales, historical membership, server roles, overspending, immutable incidents, acknowledgments, archived rosters and report filters. Old browser-local prototype records are not automatically uploaded to Neon.


Student photos and parent access:
- Configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET for photo uploads. Student forms also accept HTTPS Cloudinary image upload URLs. Excel imports accept an optional Photo URL column and display photos in the review before saving.
- Run `npm run seed` after updating to add the parent temporary-password columns without overwriting school records.
- New parent invitations are created from Parent follow-up for one issue or announcement. The server generates a temporary login/password, with access lasting 1–168 hours (default 72). Credentials can be sent by configured WhatsApp template or copied for private delivery. Resolving the issue revokes the password and all sessions immediately. Existing legacy family accounts remain compatible and can still be managed by the Headmaster.
- Incident responses can be Deduction, Incident only or Warning. The latter two record zero deductions, retain history and create notices explicitly stating no marks were deducted. Repeated incidents can still trigger support indicators.
- Student directory class folders support name/code/class/phone search, conduct and attendance filters, and sorting. Active dated suspension decisions override attendance while their dates are current. An expired suspension automatically ceases to show as active.
- Photo upload follows Cloudinary's server-side authenticated upload API: https://cloudinary.com/documentation/image_upload_api_reference


Nurse visits and home leave:
- Run `npm run migrate:care` once on an existing installation (or `npm run seed` for setup). This adds the care register and Nurse account role without changing student conduct or academic records.
- The Headmaster creates a staff account with role Nurse. Nurses sign in to their own visit and home-leave portal. They cannot change conduct marks, academic results or student enrollment.
- Discipline staff open Nurse & home leave to book visits or request home leave. The nurse marks arrival and confirms a completed visit with an outcome; the digital confirmation names the nurse and time, replacing a paper attendance slip. Both offices can see the history; clinical notes should remain outside this attendance register.
- Home leave needs discipline approval. Staff record who collected the student, departure and actual return. Requests can be approved, declined or cancelled; an approved request alone does not mark the student away. Home leave never deducts conduct marks.
- The register highlights pending approvals, due nurse appointments, students away and overdue returns. Counts update every minute while open; these are in-app reminders, not SMS or background notifications. Search by student name/code/class or reference, filter by status/type/class, and export the register and action history to Excel.
- Open a student profile for their all-term nurse and leave history. Completed visits remain available as digital proof.


Teacher marks, discipline transfers and student money:
- Run `npm run migrate:workflows` once for an existing database, or `npm run seed` on a new installation. Adds teaching assignments and the cash-custody register without changing marks or balances.
- Headmaster: Staff > Create/Edit account > Teacher > add one row per class and subject. Account name, email and assignments are editable. Teacher self-service profile editing remains under My account. Existing teachers with no assignments must be assigned before entering academic marks.
- Teacher: Academic marks supports a class entry sheet, individual assessment editing and Excel import. Download the assigned class template, enter Score values, select the assessment and maximum, upload and review before committing. Code + Score or Name + Class + Score sheets work; ambiguous names require a code. Full subject-column and long-form workbooks remain supported. Server checks every imported row against the teacher assignments.
- Discipline office: Students > class folder > Discipline marks Excel/PDF, or open a student profile for an individual export. Reports also offers an all-class export. One class per sheet/page, SDMS code, student name, original marks/maximum, and converted marks/export maximum. This is a transfer worksheet for entering marks in Urubuto/CAMIS, not a claimed vendor-specific import format or automatic integration.
- Student profiles show subject totals, academic average, class average, provisional position and detailed assessments. Management can edit profiles and upload/paste Cloudinary pictures with Edit profile & picture; photo credentials are configured as described above.
- Student money: select a registered student and staff custodian, record an initial RWF deposit, then deposits, withdrawals and account notes. Balances are separate for each student/staff pair. Only the custodian or Headmaster/Head of discipline may post transactions; all discipline staff may consult the register. Teachers, parents, DOS and nurses cannot access the money register.
- Corrections preserve the original entry and append a reversal and replacement with staff identity, timestamp and reason. Overdrafts, stale balance updates and repeated transaction references are rejected or safely ignored. Money changes never change discipline or academic marks. Export account balances, transaction history and notes to Excel; money records also appear in the management-only full backup.
- Browser check: launch the local app on port 3010 and a dedicated headless Chrome debugging session on port 9225, then run `node scripts/workflows-ui-smoke.mjs`. Requests are mocked: it verifies UI interactions without altering school or money records.


Optional money accounts and issue-linked parent access:
- Student money is opt-in: no account is created by registering a student or opening their profile. The register defaults to balances currently held; select All recorded accounts to include zero-balance history. Accounts are keyed by student and custodian, not term or year. Promotions and new academic years keep all balances and transactions.
- Marks templates now default to Name and Class rather than a code. Simple Score sheets use the teacher's selected class/subject and assessment maximum. Names-only, name/class long-form, subject-column and optional-code files are supported. An empty optional Code cell falls back to the name/class match. Ambiguous names stop the import rather than assigning a mark to the wrong student.
- System profiles: use My account to edit your own name, email and password; a current password is required. Management can edit authorized staff profiles, emails, roles and teaching assignments in Staff. Temporary parents can edit their display name/password, but cannot change their fixed login, issue scope or expiry.
- Run `npm run migrate:parent-issues` before deploying this update to an existing database; new setup also runs it through schema initialization.
- Discipline staff open Parent follow-up, a student profile, or an incident's Request parent comment action. Choose Comment requested or Announcement, record the school message and parent name/phone, and set an access expiry. A parent sees only that issue and its conversation, not unrelated incidents or academic records. General announcements need no incident.
- WhatsApp delivery requires the Cloud API credentials and matching approved template in `.env.example`; `APP_URL` specifies the public sign-in URL. With no WhatsApp configuration, the one-time credentials screen offers private delivery. Issued passwords are not included in school notices, audit payloads, backups or browser storage. The database keeps password hashes, never plaintext passwords. Provider submission does not guarantee delivery.
- Replacement credentials invalidate previous passwords and sessions; the office can correct the guardian name/phone while issuing a replacement. Resolve issue removes all invited access while retaining the school conversation and resolution history. Expiry and resolution are checked on every authenticated API request; sessions cannot outlive expiry. Authentication/follow-up visits also remove expired credential hashes and sessions. The parent portal checks access every 30 seconds and clears the page after expiry or resolution. No background scheduler is required to enforce expiry.
- Existing permanent family accounts are not silently deleted by this migration. New unrestricted Parent accounts cannot be created through Staff; use issue-linked invitations for new parent access.


Class folders and student codes:
- Discipline, DOS and Teacher student directories start with class folders. Open a folder to see that class roster and student codes; All classes returns to the folders. Name, code and class search still works across folders. Discipline class folders keep their Excel/PDF conduct exports.
- Student registration and records keep their unique codes/SDMS identifiers. Codes remain visible in student profiles and class rosters. Only marks spreadsheet uploads can omit codes: Name and Class identify existing student records safely, and ambiguous names require clarification rather than creating another student.

Production security and handoff:
- See [production release notes](docs/production/RELEASE.md), [school UAT workbook](docs/production/Imyitwarire-UAT.xlsx) and [presenter portal guide](docs/production/Imyitwarire-Presenter-Guide.pdf).
- Run `npm run migrate:security` before deploying to an existing database. Supervisor provisioning uses server-only environment variables and `npm run provision:supervisor`; ordinary staff management cannot assign this role. The read-only portal requires initial password replacement and monitors security events, audit activity and API performance.
- `npm test` runs unit/regression checks. After `npm run build`, `npm run test:security` performs disposable-schema HTTP/browser checks. `npm run release:preflight` reports role counts, duplicate open care records and configured service indicators without printing secrets.

Student cards and photos:
- Discipline staff and the DOS can use **Scan card** beside student search. Camera QR/barcode reading, a card image, or a USB scanner that enters the student code and presses Enter all open the same protected student profile. Name/class search remains available. Cards must contain the existing student code, rather than a website URL. Successful card scans record staff, student and term in scan/audit history.
- The camera decoder is pinned and served locally, without a third-party CDN. After updating the pinned ZXing packages, run `node scripts/vendor-scanner.mjs` to refresh the checked-in browser bundle and licenses. Camera access requires HTTPS (or localhost), a camera and browser permission. Only same-origin camera use is enabled; microphone access remains disabled. Closing/replacing a dialog, hiding the page or signing out stops camera tracks.
- Management/DOS student forms offer **Take student photo**, a live preview and capture, plus the existing file upload and Cloudinary URL options. Captured photos use the same protected upload endpoint and validation as file uploads. Save the student after upload to attach the photo. Profile pictures display in student details; unavailable images fall back to initials.
- Configure server-only `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` for photo capture/upload to save successfully. Camera permission alone does not configure photo storage. Card decoding does not require Cloudinary.

Individual term reports and ending a term:
- Discipline office users open **Reports → Individual student term reports**. The DOS finds the same panel under **Reports & downloads**. Select a class and student to download one PDF, or choose all matching students for a ZIP with a separate PDF for each student, in batches of 50. The next available batch is selected after each download. A student's profile also has **Download term PDF**.
- Reports include the selected term's conduct opening/deducted/remaining marks, subject totals and percentages, academic average and class position, and term incidents/warnings. Missing academic marks are clearly identified rather than treated as zero. Open-term PDFs are labeled provisional. Reports for archived terms use the saved historical roster and that term's marks. PDFs are generated on demand from stored records, so reports remain downloadable later without storing duplicate PDF files in the database.
- To end a term, the Headmaster or Head of discipline chooses the current open academic period, opens **School → End term & start next**, enters the next academic year, term name and conduct maximum, then saves. The Reports panel has the same shortcut. This snapshots the previous roster and archives its records; it does not delete marks, incidents or money history. Select the archived term at the top of the page to download its final reports. Teachers enter new academic assessments in the new term. New term conduct balances start from the configured maximum. For year-end class movement use **Classes → Start promotion** instead.
- `POST /api/student-term-reports` is restricted to discipline office/DOS roles, validates its term/student/class/batch, caps each ZIP at 50 students and 25 MB, and audits downloads. Parent, Teacher, Nurse and Supervisor accounts cannot use this full-school report endpoint. Existing scoped teacher/family exports remain separate.
