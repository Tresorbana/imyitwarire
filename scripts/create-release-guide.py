from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
import sys

out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
doc=Document();sec=doc.sections[0];sec.page_width=Inches(8.5);sec.page_height=Inches(11)
sec.top_margin=sec.bottom_margin=sec.left_margin=sec.right_margin=Inches(1)
for name in ['Normal','Title','Subtitle','Heading 1','Heading 2','List Number','List Bullet','Footer']:
 st=doc.styles[name];st.font.name='Times New Roman';st.font.color.rgb=RGBColor(0,0,0);st.font.size=Pt(12)
 for node in st.element.xpath('./w:rPr/w:rFonts'):
  for attr in ['asciiTheme','hAnsiTheme','eastAsiaTheme','cstheme']:
   node.attrib.pop(qn('w:'+attr),None)
 st.paragraph_format.line_spacing=1.1;st.paragraph_format.space_after=Pt(6)
doc.styles['Title'].font.size=Pt(18);doc.styles['Heading 1'].font.size=Pt(15);doc.styles['Heading 2'].font.size=Pt(12)
for name in ['Heading 1','Heading 2']:
 doc.styles[name].paragraph_format.keep_with_next=True;doc.styles[name].paragraph_format.space_before=Pt(12)
for border in doc.styles['Title'].element.xpath('./w:pPr/w:pBdr/w:bottom'):border.set(qn('w:val'),'nil')
f=sec.footer.paragraphs[0];f.alignment=1;f.style='Footer';field=OxmlElement('w:fldSimple');field.set(qn('w:instr'),'PAGE');f._p.append(field)
def p(text,style=None):return doc.add_paragraph(text,style)
def h(text):doc.add_heading(text,2)
def steps(items):
 # Start a new native numbered list for each procedure.
 num=doc.part.numbering_part.element.add_num(7);override=num.add_lvlOverride(ilvl=0);override.add_startOverride(1)
 for text in items:
  item=p(text,'List Number');props=item._p.get_or_add_pPr();n=OxmlElement('w:numPr');il=OxmlElement('w:ilvl');il.set(qn('w:val'),'0');ni=OxmlElement('w:numId');ni.set(qn('w:val'),str(num.numId));n.append(il);n.append(ni);props.append(n)
def page(title):
 if doc.paragraphs:doc.add_page_break()
 doc.add_heading(title,1)

doc.add_heading('Imyitwarire portal guide',0)
p('Presenter and school user handbook')
p('Prepared 5 December 2026 for the planned launch on 6 December 2026.')
p('Start with the sign-in steps, then use the page for your role. A Nurse uses the same sign-in page as other staff; management must give that account the Nurse role.')
h('Presentation route')
steps(['Prepare separate test accounts and a test student. Keep real passwords and student information off the presentation screen.','Show a class folder and student profile. Record a warning with no deduction, then show the unchanged marks and updated history.','Show a teacher assessment, nurse visit completion, home leave and return, student money ledger and parent follow-up.','Use the acceptance workbook to record what the audience tested, any defects and the school’s launch decision.'])
h('Find your instructions')
p('2: Sign-in. 3: Headmaster. 4: Discipline office. 5: Student profiles and exports. 6: DOS. 7: Teacher. 8: Nurse. 9: Home leave. 10: Student money. 11: Parents. 12: Supervisor and launch checks.')

page('Sign in and manage your account')
steps(['Open the school web address supplied by management. Enter the issued email or temporary parent login and password. Select Sign in.','If Set your personal password appears, enter the temporary password and a new password of at least 12 characters. Confirm it. Sign in again with the new password.','Check your role and the academic year/term before changing records. Your role decides which tools you can open.','Use the account icon or Edit my profile to change your own name, email or password. Enter your current password to save. You will be signed out from all devices.','Select Sign out before leaving a shared device. Do not leave a parent invitation or password visible.'])
h('On a phone')
p('Use the bottom navigation. In the discipline workspace, More opens tools such as classes, staff, school settings, nurse/home leave and student money. Scroll a wide table sideways if needed.')
h('If sign-in fails')
p('Check the login spelling and password. Temporary access can expire or be revoked when an issue closes. Ask management for a fresh invitation or a staff password reset. Repeated failed attempts are temporarily limited.')
h('Before public use')
p('Existing demo accounts have been retained at the school owner’s request. Their holders must replace known demo passwords and update account details before public use. Never present a password on a projector.')

page('Headmaster: prepare the school')
steps(['Open School and edit the school name, location, phone, email and motto. Check these details on an exported report.','Open Classes. Add each class and its level. Class folders group students by their enrolled class.','Select the correct term and set its maximum marks. Use Set class marks for each class opening balance. Decimal marks are allowed within the maximum.','Register students individually or preview an Excel upload. Keep a unique student code on the record. Name-based marks uploads can resolve students without a code.','Open Codebook to maintain offenses, deductions and guidance. Review the conduct policy thresholds used for good standing and support.','Open Staff and create/edit accounts. Choose the correct role. For a teacher, assign the classes and subjects they teach. Give credentials privately.','Deactivate accounts that should no longer have access. Review staff performance and permitted reports to follow office activity.'])
h('New terms and promotion')
p('For an ordinary new term, use School and New term. For year-end movement, use Classes and Start promotion. Review every source-to-destination class mapping and repeaters before confirming. Promotion preserves the previous roster in the archived term. Student money carries forward independently.')
h('Before a large change')
p('Download the available backups and ask the hosting operator to take a recoverable database backup. Preview uploads and promotions. A preview does not save until you confirm it.')

page('Discipline office: incidents and follow-up')
p('The Head of discipline manages school operations and permitted patrons/matrons. The Headmaster appoints senior roles. Patrons and matrons record conduct and handle authorized follow-up.')
steps(['Open Students, then a class folder, or search by name, class, code or phone. Check the student profile before recording anything.','Choose Record incident. Select the correct student or Whole class, category, date, response and clear factual notes.','For a warning or observation only, choose Warning or Incident only with no deduction. For a deduction, enter permitted points within the available balance.','Save and check the new history entry and remaining marks. The system records the officer. Existing incident facts cannot be rewritten through ordinary editing.','Acknowledge an incident using the available acknowledgment action. An acknowledgment preserves the original entry.','Open Inbox to review teacher observations and family comments. Record a justified decision or send a reply.'])
h('Support and suspension')
p('A low conduct balance can flag Needs support or Priority review according to school policy. A flag is not an automatic suspension. Record an explicit management decision, dates and note for suspension or absence. Use the status filter to find those students quickly.')
h('Messages')
p('Review parent notice text and recipient before sending. SMS/WhatsApp requires server configuration and a delivery test. An on-screen draft does not mean a message reached a phone.')

page('Student profiles, history and exports')
steps(['Open Students and a class folder. Search by part of a name if needed. Apply the status and sort controls to find students needing attention.','Select a student to inspect name, code, class, contacts, photo, attendance, conduct standing, incidents and academic performance.','Use management or DOS registration tools to edit the profile. Upload a supported photo; it is stored on the application server.','Review current and earlier-term incident history. Check individual and whole-class incidents and whether acknowledgment is pending.','Open Reports or use class/student discipline export controls. Select the intended term, class or person and output type.','Open the Excel/PDF before sharing. Check names, class, conduct marks, term maximum and selected scaling. The discipline office can use these files for its Urubuto/CAMIS handoff.'])
h('Keep these two marks separate')
p('Conduct marks come from the term/class opening balance and discipline deductions. Academic percentages come from subjects and assessments. Recording a warning does not lower either academic scores or conduct balance.')
h('Records and exports')
p('Archived rosters explain which class a student belonged to at the time. Do not alter an old record merely because the student moved class. Store exported files securely because they contain student information. The app does not automatically submit marks to Urubuto or CAMIS.')

page('DOS: academic registration and performance')
steps(['Sign in with the Dean of studies account. Open class folders to find students and inspect enrollment.','Use the student registration/edit/transfer tools for an authorized roster change. Check the class before saving.','Open the academic register. Enter a student assessment or choose the Excel upload tool.','Prepare a workbook with student name and class, subject, assessment, score and maximum. Codes may also be included but are not required for a unique name/class match. Use the app’s template/header guidance.','Preview the upload. Correct unknown students, ambiguous names, wrong classes, blanks and scores beyond the maximum. Confirm only the intended rows.','Inspect student and class performance. Use the current term or an archived term deliberately.','Export a report and compare representative scores and averages with the original marks sheet.'])
h('How academic averages work')
p('Assessment percentages use score divided by maximum. Subject results combine the recorded scores/maxima, and the student average uses recorded subjects equally. Missing marks are not automatically zero. A genuine score of zero must remain zero.')
h('Teacher assignments')
p('Management maintains teacher subject/class assignments in the staff profile. If a teacher cannot enter a valid class or lesson, ask the Headmaster to check that assignment. Do not place marks under a different subject to bypass it.')

page('Teacher: marks and observations')
steps(['Sign in with your teacher account and check your assigned subjects and classes.','Open the academic marks area. Select an assigned student, subject and assessment. Enter score and maximum, then save.','For a batch, upload the marks workbook and review the preview. A unique student name and class can identify the student without a code. Resolve reported errors before importing.','Review the saved marks and student performance. Use the authorized edit/delete action to correct your assessment when permitted.','To report conduct, open the incident/report tool. Choose the student, category, valid date and factual notes. Submit it to the discipline office.','Edit or withdraw your own pending report if needed. Once reviewed, inspect the office outcome instead of trying to overwrite reviewed history.','Export a permitted report and sign out.'])
h('When a class or lesson is missing')
p('Ask management to correct your teaching assignment. The server rejects unauthorized classes or subjects even if someone changes a form or upload file. Teachers do not directly approve office discipline decisions.')
h('Presenter demonstration')
p('Enter one assessment such as 15 out of 20. Open that student’s performance and explain the percentage. Then submit a factual test observation and switch to the discipline office account to show the review.')

page('Nurse: visits and digital confirmation')
p('The Headmaster creates or edits a staff account and chooses Nurse as its role. The nurse signs in on the ordinary school sign-in page with those credentials. The nurse workspace opens automatically.')
steps(['Open the nurse visit list. Search/filter to find the correct student and appointment. Check the reason and time.','If a visit has not already been requested, create the appropriate nurse visit record.','When the student actually arrives, use Arrive on that visit. Do not confirm arrival just because an appointment was requested.','After the consultation, enter the outcome and use Complete. The record keeps the confirming nurse and completion time.','The discipline office can consult the completed visit as digital confirmation. This replaces repeatedly carrying a paper slip for that recorded visit.','If the student should go home, create a home request with reason, contact and expected return. The discipline office must approve it and record departure.'])
h('Check the status')
p('A scheduled appointment alone does not prove attendance. The arrived/completed history supplies the digital evidence. Check the student and date carefully before completion.')
h('Nurse permissions')
p('The nurse can manage the authorized care workflow. The nurse cannot approve home departure, edit academic marks, withdraw student money or manage staff accounts.')

page('Discipline office: home leave and return')
p('Use Nurse & home leave for requests to go home for a family, health or other reason. Home leave is separate from a disciplinary suspension.')
steps(['Create or open a home request. Check the student, reason, contact/guardian, planned departure and expected return. A nurse can submit a request for office review.','Approve or deny the request using the office decision control. Enter a clear note. A pending request is not permission to leave.','When the student actually leaves, record departure and who collected the student where applicable.','Review the away and overdue lists during the day. Overdue means the recorded expected return has passed while the student is still away.','When the student comes back, record Return. Confirm that the student disappears from the active away/overdue list.','Keep the history for future reference. Do not create a second open home request for the same student to avoid dealing with the first one.'])
h('If plans change')
p('Use the available cancel or decision action for the current request. Denied and cancelled requests stay in history and cannot authorize departure. Ask management to resolve incorrect details through an authorized action.')
h('Presenter demonstration')
p('Create a Family appointment request, approve it, record departure, show the away list and record return. Explain that the saved stages show who acted and when.')

page('Discipline office: student money')
p('Create custody records only for students who actually give a staff member cash to keep. A student does not need a money account merely because they are enrolled.')
steps(['Open Student money. Find the student and create a custody account with the initial amount received. Check the custodian.','When more cash is received, open the account and choose Deposit. Enter the amount and useful receipt information.','For a withdrawal, check the student and balance, enter the amount and confirm. The withdrawal reason is optional.','Check the updated balance and ledger immediately. A withdrawal cannot exceed available funds.','To correct an error, use the correction action with an explanation. The original entry remains, with reversal/replacement entries that explain the correction.','Review the ledger with the student when handing over money. Keep the physical cash and recorded balance reconciled.'])
h('Across terms and years')
p('Money custody is independent of academic terms and promotion. Starting a new term or year does not reset the balance. Previous deposits, withdrawals and corrections remain in history.')
h('Permission and duplicate saves')
p('Ordinary custodians cannot withdraw from another staff member’s custody account. Management oversight depends on its authorized role. If two people save the same revision at once, refresh after the conflict and inspect the ledger before retrying. Do not repeat a cash handover because a screen was slow.')

page('Parents: issue access and replies')
p('The discipline office creates a follow-up issue or announcement and privately gives the parent a temporary login and password. A new issue login opens only that issue and the named student.')
steps(['Open the school address from the invitation. Enter the temporary login exactly as supplied and its password.','Read the issue, related incident if present, student name and access expiry time.','Enter your comment or acknowledgment and send it. Read later school responses in the same conversation.','Use Edit my profile if needed. An issue login identifier remains fixed. Save any permitted change using your current password.','Sign out when finished. When the office resolves the issue, or the time limit passes, the credentials and existing session stop working. Ask the office for a new invitation if further discussion is required.'])
h('For the discipline office')
p('Open Parent follow-up, choose the student and related incident when appropriate, enter a clear issue/title/message, select the expiry and delivery method, then create the invitation. Copy the one-time displayed credentials privately. Read responses and resolve the issue with a note when complete.')
h('Existing linked family accounts')
p('An existing Parent account explicitly linked by management may show its linked children’s academics and conduct. That is broader than a new issue-only invitation. Both account types must be limited to authorized students.')

page('Supervisor and launch handoff')
p('The restricted Supervisor uses the normal sign-in page with privately supplied credentials. The role is omitted from standard staff lists and role choices. Initial password replacement is mandatory. Monitoring is read-only and its requests are logged.')
steps(['Open Overview to review school/account totals, missing service configuration and anomaly messages.','Open Security signals for rejected requests, rate limits and errors. Record the request ID and time when asking the technical operator to investigate. A rejected request is a signal, not proof of a breach.','Open Audit history to review recorded staff actions and references.','Open API performance for request counts, errors, average duration and 95th-percentile duration over the past 24 hours. Refresh for new data.','Use the hosting and database provider’s monitoring for CPU, memory, availability, backup and infrastructure events. The Supervisor screen does not replace those systems.'])
h('Before the school accepts launch')
for text in ['Replace all known demo passwords and update account identities. Confirm every role can sign in.','Configure and test SMS/WhatsApp and Cloudinary if those features are required on day one. Confirm the public login URL used in invitations.','Have the operator verify HTTPS, server secrets, database migration, backup/restore and monitoring.','Complete the acceptance workbook, record defects and have the school owner enter a launch decision. A successful automated test is separate from human acceptance.','External scanning was excluded by the school owner. The local checks do not guarantee the absence of every vulnerability.']:p(text,'List Bullet')

doc.core_properties.title='Imyitwarire portal guide';doc.core_properties.subject='School user and presenter instructions';doc.core_properties.author='Imyitwarire'
# PDF is the delivered format. Keep the editable authoring source private to this workspace.
source=Path('.local/release-artifacts/Imyitwarire-Presenter-Guide.docx');source.parent.mkdir(parents=True,exist_ok=True);doc.save(source)
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, ListFlowable, ListItem
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from xml.sax.saxutils import escape
import utils.transport
import utils.session
pdfmetrics.registerFont(TTFont('GuideTimes','C:/Windows/Fonts/times.ttf'))
pdfmetrics.registerFont(TTFont('GuideTimesBold','C:/Windows/Fonts/timesbd.ttf'))
pdfmetrics.registerFontFamily('GuideTimes',normal='GuideTimes',bold='GuideTimesBold')
styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='GuideBody',fontName='GuideTimes',fontSize=12,leading=14.4,spaceAfter=6))
styles.add(ParagraphStyle(name='GuideTitle',fontName='GuideTimesBold',fontSize=18,leading=22,spaceAfter=12))
styles.add(ParagraphStyle(name='GuideH1',fontName='GuideTimesBold',fontSize=15,leading=18,spaceAfter=10,keepWithNext=True))
styles.add(ParagraphStyle(name='GuideH2',fontName='GuideTimesBold',fontSize=12,leading=15,spaceBefore=8,spaceAfter=6,keepWithNext=True))
styles.add(ParagraphStyle(name='GuideList',parent=styles['GuideBody'],leftIndent=19,firstLineIndent=-19))
story=[];items=[];list_type=None
def flush():
 global items,list_type
 if items:story.extend(items);items=[];list_type=None
for para in doc.paragraphs:
 if para._p.xpath('./w:r/w:br[@w:type="page"]'):
  flush();story.append(PageBreak());continue
 if not para.text.strip():continue
 text=escape(para.text).replace('’',"'").replace('–','-').replace('—','-')
 name=para.style.name
 if name in ['List Number','List Bullet']:
  if list_type and list_type!=name:flush()
  list_type=name;prefix=str(len(items)+1)+'. ' if name=='List Number' else '- '
  items.append(Paragraph(prefix+text,styles['GuideList']));continue
 flush();style={'Title':'GuideTitle','Heading 1':'GuideH1','Heading 2':'GuideH2'}.get(name,'GuideBody');story.append(Paragraph(text,styles[style]))
flush()
target=out/'Imyitwarire-Presenter-Guide.pdf'
def footer(canvas,document):
 canvas.setFont('GuideTimes',10);canvas.drawCentredString(306,40,str(document.page))
SimpleDocTemplate(str(target),pagesize=(612,792),leftMargin=72,rightMargin=72,topMargin=60,bottomMargin=60,title='Imyitwarire portal guide',author='Imyitwarire').build(story,onFirstPage=footer,onLaterPages=footer)
print(target)
