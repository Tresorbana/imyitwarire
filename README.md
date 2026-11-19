# Imyitwarire — school discipline office

Next.js App Router with authenticated API routes and Neon PostgreSQL persistence. The old static prototype remains in `dist/` as a reference; run Next.js for current features.

## Run

Use Node.js 22 or newer. Credentials are stored in ignored `.env.local`, never in browser code. For a fresh installation copy `.env.example` to `.env.local`, set `DATABASE_URL` and a seed password of at least 12 characters, then:

```powershell
npm install
npm run seed
npm run dev
```

Open http://localhost:3000. For production use `npm run build` then `npm start` on a Node-capable host with the environment variables configured. This app has not been deployed. Its Next.js Node server requires compatible hosting; it is not a static Sites bundle.

## Mock sign-in

Seed creates accounts without overwriting existing records. In this workspace their initial password is `Imyitwarire26!`.

| Email | Role |
| --- | --- |
| headmaster@demo.school | Headmaster |
| discipline@demo.school | Head of discipline |
| patron@demo.school | Patron |
| matron@demo.school | Matron |

Use **School → Manage staff** to create multiple patrons/matrons, reset passwords and disable staff. Change mock passwords before using real student records. Only the Headmaster can appoint management roles. Existing Headmasters remain active. Staff updates invalidate their sessions. All four roles can record deductions and acknowledgments. Public registration is disabled.

## Managing the school

### DOS, teacher and family portals

The expanded portals have dedicated navigation, dashboards, searchable records and icon-only mobile tabs:

- **DOS:** Overview, Students, Classes, Academics and Reports. Register or edit students and parent phone numbers; import up to 2,000 students from Excel after an all-row validation preview; create/edit classes and patron/matron assignments; transfer selected students with a reason and retained enrollment history. Enter, edit, import or remove academic assessments in the open term. Student codes stay fixed; use the transfer workflow to change a class. A transfer applies the destination class conduct baseline and retains prior incident membership. School settings, conduct deductions, parent-account links and year-end promotions remain with the existing management roles.
- **Teachers:** Overview, My reports, Students, Codebook and Exports. Find students by name/code/class, use registered offense suggestions or describe another incident, track the discipline decision, and correct or withdraw their own pending reports. Reports already reviewed cannot be edited or withdrawn. Teacher exports contain only their own reports; they have no scan, parent-conversation or academic-write access.
- **Families:** Overview, Academics, Conduct, Conversations and Reports. Switch between linked children, see subject assessments and conduct summaries, review incident history and acknowledgments, send incident-specific comments and read discipline replies. The school contact card shows the saved school identity and contact details.
- **Comment visibility:** the Headmaster, Head of Discipline, patrons and matrons see all parent comments in Discipline Inbox and can review/reply. Family accounts linked to the same student can see that student's comments and replies, including comments from other linked family members. DOS and Teacher accounts receive no parent comments. Adding a comment does not change marks or acknowledgment status.
- **Portal reports:** school-branded PDF, Excel and on-screen preview use the same server-authorized record scope. Filter by class, permitted student, search and dates; teachers can also filter report status. Dates filter enrollment movements, teacher incidents, conduct history and conversations as applicable. Academic records always cover the selected term. Academic averages are the unweighted mean of normalized assessment percentages, not an official weighted school grade. PDFs repeat school/contact details, table headings, generation time and page numbers. Excel includes a system-generated report-details sheet.

Archived-term enrollment and academic records are read-only. School enrollment writes check the school revision and append audit entries. Student registration previews do not save records. Parent account links must still be configured by the Headmaster.

Sign in as `dos@demo.school`, `teacher@demo.school` or `parent@demo.school` with the configured demo seed password. Running `npm run seed` applies the additive portal tables and role/mark-limit migration while preserving existing records. The demo parent is linked only to sample student RCA-26031 if that student exists. The Headmaster creates real accounts in Staff and selects the students a Parent/family account may access; a family member uses the Parent role. Account edits revoke active sessions.

- **Dean of studies:** import `.xlsx` marks using the first worksheet and columns `Code`, `Subject`, `Assessment`, `Score`, `Maximum`. Use registered student codes. Preview validates all rows; saving updates matching student/term/subject/assessment records atomically. Different assessments can have different maxima. Up to 2,000 rows per workbook import; academic and disciplinary marks are separate. The Headmaster can also import from the discipline inbox.
- **Teacher:** report an incident using student, category, date and notes. Teachers can see the status and review note on their own reports. They cannot scan students, deduct conduct marks, view family data or use the discipline dashboard. Discipline staff use **Inbox** to close the report without deduction or record it as a deduction under their own authorization. A report can be reviewed once; a report from an archived term cannot become a new deduction.
- **Review follow-up:** Overview shows pending teacher/family item counts when the workspace refreshes or loads. Teacher report review offers a non-saving deduction preview with the resulting conduct balance, support indicator and number of parent drafts. Saving checks authorization and revision again and commits the school change, resolved report and audit entry atomically. Family comments can receive an optional discipline response, visible only to accounts linked to that student; reviewed comments cannot be overwritten by another review action.
- **Parent/family:** view only linked students, their selected-term academic/conduct marks and incident history. Comments can be added to signed or pending incidents. Comments do not change marks or sign an acknowledgment; discipline staff review them in Inbox. Parent accounts have no school-wide search or scanning access.
- **Scanning:** discipline staff and the DOS see a student summary, selected-term academic marks, all-term incidents, the latest 30 prior scan visits and recorded management actions. Successful code lookups and camera scans create a scan-history record. Earlier visits are shown before the current scan is recorded.
- **Limits and indicators:** the Headmaster (or Head of discipline for patrons/matrons) can set an officer's numeric maximum per deduction/acknowledgment in Staff. Blank means no additional officer cap; term and remaining-balance checks still apply. Inbox → Support thresholds configures remaining-mark percentages and a repeated-incident count. Indicators are Good standing, Needs support or Priority review, based on selected-term records. These are support prompts, not personality labels. Defaults are 50% for support, 25% for priority review and three incidents for repeated-incident follow-up.
- **Suspension decisions:** management can use a scanned student's **Record management action** to record a guidance meeting, weekend suspension or suspension with dates and a decision note. Thresholds recommend review; they never automatically impose a suspension. Recording an action does not automatically notify a family or alter enrollment.

The complete school JSON export is now management-only and includes portal records (marks, scans, teacher reports, family comments/links and management actions). It still excludes password hashes and sessions, and there is no restore interface. Full-term Excel reports remain discipline reports; they do not include the separate portal tables.

### Promotion, codebook and staff performance

Use **Classes → Start promotion** for year-end rollover. Set the new year/term and maximum, review suggested destination classes, select students who repeat, and preview the complete roster before confirming. Missing destination classes are created automatically. The previous open term is archived in the same transaction as promotion; its roster and marks remain intact. The preview does not save anything. Leave a class destination unchanged to keep those students in place; select individual repeaters to explicitly record a repeating year.

**Codebook** lists every registered offense with its suggested mark deduction, punishment/response and guidance. Management can add or edit these rules. Export the whole codebook or search results to school-branded PDF or Excel. Existing offenses without a saved punishment show that the discipline office determines the response; the app does not invent school policy.

**Staff** is a dedicated management screen. The Headmaster sees all staff; the Head of discipline sees only patrons and matrons. Review incidents recorded, signed/pending acknowledgments, students involved and last activity for the selected term/date range. Export team reports or an individual staff PDF. These reports measure activity and case follow-through, not disciplinary severity. Stable staff IDs preserve attribution when a staff member is renamed.

On phones, the fixed bottom bar uses accessible icon-only tabs for Overview, Students, Incidents, Reports and More. **More** opens Classes, Codebook, Notices, Staff (management only) and School. Term selection stays at the top of each screen.

The legacy UI now mounts after React hydration inside a client-owned container. Dependent scripts load sequentially after mounting, so sign-in startup cannot mutate server-rendered markup before hydration.

- **Classes:** create classes, edit levels and assigned patron/matron names, set opening marks, and transfer, promote or repeat students. Create destination classes before importing or moving students.
- **School:** edit the school name, location, contacts and motto; create terms with any positive maximum (40, 60, etc.); configure offense defaults and editable SMS/WhatsApp templates.
- **Students:** add/edit records and upload `.xlsx` with `Name`, `Code`, `Class`, `Parent phone` columns. Review validation errors before committing valid rows. Download the template and keep phone cells as text.
- **Incidents:** choose a student or whole class, override suggested marks, or select Other and enter a description. The server derives staff attribution, affected students and parent messages.
- **Reports:** date/class/offense/officer/acknowledgment/search filters; scores, classes, incidents, pending acknowledgments, repeat incidents, low scores, offenses, staff activity, notices and movements. Full term Excel exports include all sections. PDFs include saved school identity, repeated letterhead/table headings, wrapped cells, page numbers, generation time and reference.
- **School → Export complete school data:** JSON backup of every term, students, incidents, notices, templates and movements. Password hashes, sessions and server audit records are excluded. Backups are exports; a restore interface is not included.

## Marks and year-end behavior

A student's balance is their current class opening mark for the selected term minus incidents that affected that student, clamped at zero. Whole-class incidents snapshot enrolled student codes; later arrivals do not inherit historical incidents. Shared class marks are the opening mark minus class incidents. Student averages are displayed separately.

Example: S1A opens at 32.3/40. An individual loses 4 and then a class incident deducts 2. That student has 26.3/40; the class shared balance is 30.3/40. During a transfer, the destination class opening mark applies and existing deductions follow the student.

Create the new academic year's term **before** promotions/repeats. This archives the prior term's roster and preserves its classes and scores. The new term has its own maximum and no prior deductions. Archived incidents, rosters and marks cannot be edited.

Date filters apply to incident, movement and notice events. Scores always show the selected term's balance, not a reconstructed balance as of a date. Full term exports ignore filters. Risk means below 50% of the maximum; repeat incidents means more than one incident in the filtered range.

## SMS and WhatsApp

Messages start as drafts. Configure the Twilio account SID, auth token and channel senders from `.env.example` to enable explicit Send actions. WhatsApp senders use `whatsapp:+...`. Your provider must have an approved sender and recipient opt-in; messages outside WhatsApp's permitted service window need approved templates. This integration sends freeform messages.

`submitted` means the provider accepted the request, not confirmed delivery. No delivery callback is installed. Ambiguous/time-out submissions stay `sending` to avoid duplicate sends and require provider review; explicit provider rejections can be retried. Setup and verification do not send real messages.

## Storage and checks

Tables use the `imy_` prefix. School data is a versioned JSONB aggregate in PostgreSQL. Writes use optimistic revision checks and audit records in the same transaction. Staff, sessions, login throttling, message submissions and audit entries use separate tables. For larger enrollment or high write volumes, normalize the aggregate into individual tables; this implementation loads the school's records as a unit.

```powershell
npm test
npm run build
```

Tests cover decimal baselines, adjustable scales, historical membership, server roles, overspending, immutable incidents, acknowledgments, archived rosters and report filters. Old browser-local prototype records are not automatically uploaded to Neon.
