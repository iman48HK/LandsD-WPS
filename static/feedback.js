Vue.createApp({setup(){
 const rows=Vue.ref([]),busy=Vue.ref(false),error=Vue.ref(''),message=Vue.ref('');
 const blank=()=>({issue:'',status:'New',reporter:sessionStorage.getItem('wps-feedback-reporter')||'',note:''});
 const form=Vue.ref(blank());
 async function api(path='',method='GET',body){const response=await fetch('/api/feedback'+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const data=await response.json();if(!response.ok)throw Error(data.error||'Unable to save feedback.');return data}
 async function run(work){busy.value=true;error.value='';message.value='';try{await work()}catch(e){error.value=e.message==='Failed to fetch'?'Feedback service is unavailable. Your draft is retained. Please retry.':e.message}finally{busy.value=false}}
 async function refresh(){await run(async()=>{rows.value=await api()})}
 function reset(){form.value=blank();error.value=''}
 function edit(row){form.value={...row};error.value='';window.scrollTo(0,0)}
 async function save(){await run(async()=>{const item={...form.value};await api(item.id?'/'+item.id:'',item.id?'PUT':'POST',item);form.value=blank();rows.value=await api();message.value='Feedback saved.'})}
 async function remove(row){if(!confirm('Delete this feedback? This cannot be undone.'))return;await run(async()=>{await api('/'+row.id,'DELETE',{version:row.version});if(form.value.id===row.id)form.value=blank();rows.value=await api();message.value='Feedback deleted.'})}
 refresh();return{rows,busy,error,message,form,refresh,reset,edit,save,remove};
}}).mount('#feedback');
