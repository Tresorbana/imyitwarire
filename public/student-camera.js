let studentMediaSession=null,studentScannerLibrary,studentCameraRequest=0;
const canUseStudentScan=()=>['Headmaster','Head of discipline','Patron','Matron','Dean of studies'].includes(identity?.role);
function stopStudentMedia(){studentCameraRequest++;const session=studentMediaSession;studentMediaSession=null;if(!session)return;session.controls?.stop();session.stream?.getTracks().forEach(track=>track.stop());session.video.srcObject=null;session.video.closest('[data-student-camera-panel]')?.setAttribute('hidden','');}
function loadStudentScanner(){
 if(window.ZXingBrowser)return Promise.resolve(window.ZXingBrowser);
 if(!studentScannerLibrary)studentScannerLibrary=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/vendor/zxing-browser.min.js';script.nonce=document.querySelector('script[nonce]')?.nonce||'';script.onload=()=>resolve(window.ZXingBrowser);script.onerror=()=>{studentScannerLibrary=null;script.remove();reject(Error('The card reader could not load. Use the student code field instead.'))};document.body.append(script)});
 return studentScannerLibrary;
}
function studentScan(){
 if(!canUseStudentScan())throw Error('This account cannot scan student cards.');
 dialogForm('studentScanForm','Scan student card',`<p>Scan the QR code or barcode containing the student code. A USB scanner can type into the field below and press Enter.</p>${field('Student card code','code','','text','required autofocus maxlength="40" autocomplete="off"')}<div class="toolbar"><button type="button" data-student-media="scan">${icon('camera')} Use camera</button><button type="button" data-student-media="stop">Stop camera</button></div><label>Read a card image<input type="file" data-card-image accept="image/jpeg,image/png,image/webp"></label><div data-student-camera-panel hidden><video autoplay muted playsinline aria-label="Student card camera"></video></div><p data-student-camera-status role="status"></p>`,'Open student profile');
}
async function openStudentCard(raw){const source=document.querySelector('#studentScanForm'),{studentCardCode}=await import('/student-card.mjs');if(!canUseStudentScan())throw Error('This account cannot scan student cards.');stopStudentMedia();await showStudentDetails(studentCardCode(raw),true,source);}
async function openStudentCamera(video,kind){
 if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Error('Camera access needs HTTPS and a supported browser. You can still use a USB scanner, enter a code or upload a photo.');
 stopStudentMedia();const session={video,kind};studentMediaSession=session;
 try{const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
  if(studentMediaSession!==session||!video.isConnected||!modal.open){stream.getTracks().forEach(track=>track.stop());return null}
  session.stream=stream;video.closest('[data-student-camera-panel]').hidden=false;video.srcObject=stream;await video.play();video.scrollIntoView({block:'nearest'});return session;
 }catch(error){if(studentMediaSession===session)stopStudentMedia();throw error;}
}
async function scanStudentCamera(){
 if(!canUseStudentScan())throw Error('This account cannot scan student cards.');
 const form=document.querySelector('#studentScanForm'),video=form.querySelector('video'),status=form.querySelector('[data-student-camera-status]');status.textContent='Starting camera...';
 stopStudentMedia();const request=studentCameraRequest,library=await loadStudentScanner();if(request!==studentCameraRequest||!form.isConnected||!modal.open)return;const session=await openStudentCamera(video,'scan');if(!session)return;
 status.textContent='Hold the card steady with its code fully visible.';
 try{const controls=await new library.BrowserMultiFormatReader().decodeFromStream(session.stream,video,(result,error,controls)=>{
   if(studentMediaSession!==session){controls.stop();return}if(!result||session.found)return;session.found=true;controls.stop();openStudentCard(result.getText()).catch(error=>{if(form.isConnected)status.textContent=error.message;else notice(error.message)});
  });if(studentMediaSession!==session)controls.stop();else session.controls=controls;
 }catch(error){stopStudentMedia();throw error;}
}
async function uploadStudentPhoto(form,file){
 const status=form.querySelector('[data-photo-status]'),submit=form.querySelector('button.primary');if(form.dataset.photoBusy==='true')throw Error('Wait for the current photo upload.');form.dataset.photoBusy='true';if(submit)submit.disabled=true;status.textContent='Uploading photo...';
 try{const body=new FormData();body.set('file',file);const response=await fetch('/api/student-photo',{method:'POST',body});const result=await response.json();if(!response.ok)throw Error(result.error||'Photo upload failed.');if(!form.isConnected)return;form.elements.photoUrl.value=result.photoUrl;const preview=form.querySelector('.student-photo,.student-avatar');if(preview)preview.outerHTML=studentPhoto({photoUrl:result.photoUrl,name:form.elements.name.value||'Student'});status.textContent='Photo uploaded. Save the student to attach it.';
 }finally{delete form.dataset.photoBusy;if(submit)submit.disabled=false;}
}
async function captureStudentPhoto(form){
 const session=studentMediaSession;if(!session||session.kind!=='photo'||!form.contains(session.video)||session.video.readyState<2)throw Error('Start the student photo camera first.');
 const video=session.video,canvas=document.createElement('canvas'),scale=Math.min(1,1200/video.videoWidth);canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.88));if(!blob)throw Error('The camera could not capture a photo. Try again.');stopStudentMedia();await uploadStudentPhoto(form,new File([blob],'student-photo.jpg',{type:'image/jpeg'}));
}
document.addEventListener('click',async event=>{
 const scan=event.target.closest('[data-student-scan]'),button=event.target.closest('[data-student-media]');if(!scan&&!button)return;event.preventDefault();
 try{if(scan){studentScan();return}const action=button.dataset.studentMedia,form=button.closest('form');if(action==='stop'){stopStudentMedia();return}if(action==='scan'){button.disabled=true;try{await scanStudentCamera()}finally{button.disabled=false}return}
  if(!['Headmaster','Head of discipline','Dean of studies'].includes(identity?.role))throw Error('School management role required to update photos.');
  if(action==='photo')await openStudentCamera(form.querySelector('[data-student-camera-panel] video'),'photo');if(action==='capture')await captureStudentPhoto(form);
 }catch(error){const form=button?.closest('form'),status=form?.querySelector('[data-student-camera-status],[data-photo-status]');const text=error.name==='NotAllowedError'?'Camera permission was denied. Allow camera access or use the upload/code field.':error.name==='NotFoundError'?'No camera found. Use a connected scanner or upload a photo.':error.message;if(status)status.textContent=text;else notice(text);}
});
document.addEventListener('submit',async event=>{if(event.target.id!=='studentScanForm')return;event.preventDefault();const form=event.target,submit=event.submitter||form.querySelector('button.primary');if(form.dataset.scanBusy==='true')return;form.dataset.scanBusy='true';submit.disabled=true;try{await openStudentCard(form.elements.code.value)}catch(error){message(error.message,form)}finally{delete form.dataset.scanBusy;submit.disabled=false}});
document.addEventListener('change',async event=>{const input=event.target;if(!input.matches('[data-card-image]')||!input.files[0])return;const form=input.form,status=form.querySelector('[data-student-camera-status]');let url;try{const file=input.files[0];if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw Error('Choose a JPG, PNG or WebP card image under 5 MB.');stopStudentMedia();status.textContent='Reading card image...';const library=await loadStudentScanner();url=URL.createObjectURL(file);const result=await new library.BrowserMultiFormatReader().decodeFromImageUrl(url);if(form.isConnected&&modal.open)await openStudentCard(result.getText());}catch(error){status.textContent=error.name==='NotFoundException'?'No readable code found. Try a clearer image or enter the student code.':error.message}finally{if(url)URL.revokeObjectURL(url);input.value=''}});
modal.addEventListener('close',()=>{if(!modal.open)stopStudentMedia()});modal.addEventListener('cancel',stopStudentMedia);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopStudentMedia()});window.addEventListener('pagehide',stopStudentMedia);
new MutationObserver(()=>{if(studentMediaSession&&(!studentMediaSession.video.isConnected||accountScreen.hidden===false))stopStudentMedia()}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
document.addEventListener('error',event=>{const img=event.target;if(img.matches?.('img.student-photo'))img.outerHTML=studentPhoto({name:img.alt||'Student'});},true);
