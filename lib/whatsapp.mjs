const graphVersion=()=>String(process.env.WHATSAPP_API_VERSION||'v27.0').replace(/^v/,'v');
export function whatsappStatus(){
 const configured=!!(process.env.WHATSAPP_ACCESS_TOKEN&&process.env.WHATSAPP_PHONE_NUMBER_ID);
 return {configured,noticeTemplateConfigured:!!process.env.WHATSAPP_NOTICE_TEMPLATE,weeklyTemplateConfigured:!!process.env.WHATSAPP_WEEKLY_TEMPLATE,credentialTemplateConfigured:!!process.env.WHATSAPP_CREDENTIAL_TEMPLATE,ready:configured&&!!process.env.WHATSAPP_NOTICE_TEMPLATE&&!!process.env.WHATSAPP_WEEKLY_TEMPLATE&&!!process.env.WHATSAPP_CREDENTIAL_TEMPLATE};
}
export async function sendWhatsAppTemplate({to,template,language='en',parameters=[]}){
 const token=process.env.WHATSAPP_ACCESS_TOKEN,phoneId=process.env.WHATSAPP_PHONE_NUMBER_ID;
 if(!token||!phoneId)throw Error('WhatsApp Cloud API is not configured yet.');
 if(!/^\+[1-9]\d{7,14}$/.test(String(to)))throw Error('Parent phone must use international format, for example +250780000001.');
 if(!template)throw Error('The required WhatsApp message template is not configured.');
 const version=graphVersion();if(!/^v\d+\.\d+$/.test(version))throw Error('Invalid WhatsApp Graph API version.');
 const response=await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(phoneId)}/messages`,{
  method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
  body:JSON.stringify({messaging_product:'whatsapp',to:String(to).replace('+',''),type:'template',template:{name:template,language:{code:language},components:parameters.length?[{type:'body',parameters:parameters.map(text=>({type:'text',text:String(text).slice(0,1024)}))}]:undefined}}),signal:AbortSignal.timeout(20000)
 });
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(result.error?.message||'WhatsApp message submission failed.');
 return {providerId:result.messages?.[0]?.id||null};
}
