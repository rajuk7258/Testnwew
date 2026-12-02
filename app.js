const $ = id => document.getElementById(id);
const loginPanel = $('loginPanel'), searchPanel = $('searchPanel');
async function api(url, options={}) {
  const response = await fetch(url, { credentials:'same-origin', headers:{'Content-Type':'application/json', ...(options.headers||{})}, ...options });
  const data = await response.json().catch(()=>({error:'Unexpected server response.'}));
  if (!response.ok) throw new Error(data.error || 'Request failed.');
  return data;
}
function showSearch(){loginPanel.classList.add('hidden');searchPanel.classList.remove('hidden');$('epic').focus();}
function showLogin(){searchPanel.classList.add('hidden');loginPanel.classList.remove('hidden');$('password').value='';}
(async()=>{try{const s=await api('/api/session');if(s.authenticated)showSearch();}catch(_){}})();
$('loginForm').addEventListener('submit',async e=>{e.preventDefault();const btn=e.submitter;btn.disabled=true;$('loginMessage').textContent='';try{await api('/api/login',{method:'POST',body:JSON.stringify({password:$('password').value})});showSearch();}catch(err){$('loginMessage').textContent=err.message;}finally{btn.disabled=false;}});
$('searchForm').addEventListener('submit',async e=>{e.preventDefault();const epic=$('epic').value.trim().toUpperCase();const btn=$('searchButton');btn.disabled=true;btn.textContent='Searching…';$('searchMessage').textContent='';$('results').classList.add('hidden');try{const data=await api(`/api/lookup?epic=${encodeURIComponent(epic)}`);$('resultCount').textContent=`${data.count} match${data.count===1?'':'es'}`;const container=$('recordCards');container.replaceChildren();data.records.forEach((record,index)=>{Object.entries(record).forEach(([key,value])=>{const card=document.createElement('div');card.className='field';const label=document.createElement('div');label.className='field-label';label.textContent=key;const val=document.createElement('div');val.className='field-value';val.textContent=value;card.append(label,val);container.append(card);});});$('results').classList.remove('hidden');}catch(err){$('searchMessage').textContent=err.message;if(err.message.includes('sign in'))showLogin();}finally{btn.disabled=false;btn.innerHTML='Search record <span>→</span>';}});
$('logoutButton').addEventListener('click',async()=>{try{await api('/api/logout',{method:'POST'});}finally{showLogin();}});
$('epic').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().replace(/\s/g,'');});
