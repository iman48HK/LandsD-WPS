(function(){'use strict';const makeId=()=>globalThis.crypto?.randomUUID?.()||'bd-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);const el=id=>document.getElementById(id),token=decodeURIComponent(location.hash.slice(1)),key='wps-bd-'+token;let invite;
function valid(){try{invite=JSON.parse(localStorage.getItem(key)||'null');return token.length>=20&&invite?.token===token&&!invite.used&&invite.expiresAt>Date.now()&&invite.mode==='Demo';}catch{return false;}}
if(!valid()){el('error').textContent='This demo invitation is invalid, expired or already used.';return;}
el('reply').hidden=false;el('office').textContent=invite.office;el('question').textContent=invite.question;
el('form').addEventListener('submit',async ev=>{ev.preventDefault();el('error').textContent='';const button=ev.submitter;button.disabled=true;try{
 if(!valid())throw Error('This demo invitation is expired or already used.');if(!el('identity').checked)throw Error('Confirm the invited fictional B/D identity.');
 const fs=[...el('files').files];if(fs.length>5)throw Error('Attach at most five files.');const files=[];
 for(const f of fs){if(f.size>2000000||!/\.(pdf|png|jpe?g|txt)$/i.test(f.name))throw Error('Choose a supported file up to 2 MB.');const content=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('Unable to read attachment.'));r.readAsDataURL(f);});files.push({id:makeId(),name:f.name,content,scanState:'Pending demo review'});}
 if(!valid())throw Error('Invitation changed during upload.');
 const at=new Date().toISOString();invite.reply={id:makeId(),text:el('text').value.trim(),remarks:el('remarks').value.trim(),by:el('name').value.trim(),post:el('post').value.trim(),at,files,identityMode:'Invited B/D demo identity'};
 if(!invite.reply.text||!invite.reply.by||!invite.reply.post)throw Error('Enter replier details and reply text.');invite.used=true;localStorage.setItem(key,JSON.stringify(invite));el('form').hidden=true;el('result').textContent='Demo reply saved. Staff can now receive it and acknowledge the filed attachments.';
 }catch(e){el('error').textContent=e.message;button.disabled=false;}});
})();
