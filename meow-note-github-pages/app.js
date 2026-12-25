(() => {
'use strict';
const $=sel=>document.querySelector(sel), main=$('#main'), app=$('#app'), navEl=$('#nav');
const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const asset=n=>'assets/'+n+'.webp';
const image=(n,alt='',cls='')=>'<img src="'+asset(n)+'" alt="'+esc(alt)+'" class="'+cls+'" loading="eager" onerror="this.onerror=null;this.src=\'assets/cat.webp\'">';
const dict=w=>'https://en.dict.naver.com/#/search?query='+encodeURIComponent(w.trim());
const speakerButton=x=>'<button type="button" class="speaker-button" data-speak-entry="'+esc(x.id)+'" aria-label="'+esc(x.en)+' 발음 듣기" title="발음 듣기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4V5Z"></path><path d="M15 9a4.5 4.5 0 0 1 0 6M18 6a8.5 8.5 0 0 1 0 12"></path></svg></button>';
const anchor=w=>'<a href="'+dict(w)+'" target="_blank" rel="noopener noreferrer">'+esc(w)+'</a>';
const sentenceLinks=w=>{let out='',last=0;for(const m of String(w).matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)){out+=esc(w.slice(last,m.index))+anchor(m[0]);last=m.index+m[0].length;}return out+esc(w.slice(last));};
const dayKey=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const today=()=>dayKey();
const uid=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
const STORE='meow-note-v1';
let initial=[
 ['word','passionate','열정적인, 열렬한','/ˈpæʃənət/','be passionate about ~'],['word','creative','창의적인','',''],['word','hardworking','성실한, 부지런한','',''],['word','confident','자신감 있는','',''],['word','naturally','자연스럽게','',''],['word','once in a while','가끔, 이따금','',''],['word','give up','포기하다','',''],['word','enthusiastic','열광적인, 의욕적인','',''],
 ['sentence',"I don't give up easily.",'나는 쉽게 포기하지 않는다.','','give up: 포기하다'],['sentence','I am passionate about learning new things.','나는 새로운 것을 배우는 데 열정적이다.','','passionate about + 명사 / 동명사'],['sentence','I ask for help once in a while.','나는 가끔 도움을 요청한다.','','once in a while: 가끔'],['sentence','People often tell me that I am creative.','나는 창의적이라는 말을 자주 듣는다.','','tell + 사람 + that절']
].map(([type,en,ko,pron,memo])=>({id:uid(),type,en,ko,pron,memo,date:today(),done:false,sample:true}));
const DEMO_GRAMMAR={"I don't give up easily.":"주어: I\n동사: don't give up\n수식어: easily","I am passionate about learning new things.":"주어: I\n동사: am\n보어: passionate\n수식어: about learning new things"};
for(const x of initial)if(x.type==='sentence'&&DEMO_GRAMMAR[x.en])x.grammar=DEMO_GRAMMAR[x.en];
let data={entries:initial,events:[],settings:{rate:.85,lang:'en-US',interval:3}};
try{const raw=localStorage.getItem(STORE);if(raw){const d=JSON.parse(raw);if(Array.isArray(d.entries)&&Array.isArray(d.events))data={...data,...d,settings:{...data.settings,...d.settings}};}}catch{}
let page='book',type='word',bookPage=0,cover={left:false,right:true},query='',scope='all',editId=null,photo='',quiz=null,timer=null,month=new Date().getMonth(),year=new Date().getFullYear(),selected=today();
let toastTimer;
let calendarView='calendar',statsRange='all',bookVoice='all';
/* MEOW NOTE: per-account local cache and optimistic per-record cloud sync.
   Supabase only receives data after sign-in; guest records require an explicit import. */
const CLOUD_URL='https://xzwvqgsbyfzxggsmjgns.supabase.co';
const CLOUD_KEY='sb_publishable_rQHQTH-JAU1D4zJIIGxQLQ_EbjR-RJn';
const CLOUD_RETURN='https://rere0990.github.io/meow-note/';
const CLOUD_TABLE='meow_note_records', CLOUD_DEFAULTS={rate:.85,lang:'en-US',interval:3};
let cloudClient=null, cloudAccount=null, cloudCache=null, cloudShadow=null, cloudTimer=null, cloudBusy=false, cloudReady=false, cloudError='', cloudLast='', cloudEpoch=0, cloudInitPromise=null;
const cloudClone=x=>JSON.parse(JSON.stringify(x));
const cloudKey=(kind,id)=>kind+':'+id;
const cloudStore=id=>STORE+':account:'+id;
function cloudEmpty(){return {entries:[],events:[],settings:{...CLOUD_DEFAULTS}};}
function cloudGuest(){try{const raw=JSON.parse(localStorage.getItem(STORE)||'null');if(raw&&Array.isArray(raw.entries)&&Array.isArray(raw.events))return {...raw,settings:{...CLOUD_DEFAULTS,...raw.settings}};}catch{}return {entries:cloudClone(initial),events:[],settings:{...CLOUD_DEFAULTS}};}
function cloudEventIds(d){for(const e of d.events){if(!e.id)e.id=uid();}}
function cloudRecords(d){
 cloudEventIds(d);const out={};
 for(const x of d.entries)out[cloudKey('entry',x.id)]={record_type:'entry',record_id:x.id,payload:cloudClone(x),deleted:false};
 for(const x of d.events)out[cloudKey('event',x.id)]={record_type:'event',record_id:x.id,payload:cloudClone(x),deleted:false};
 out['settings:preferences']={record_type:'settings',record_id:'preferences',payload:cloudClone(d.settings),deleted:false};
 return out;
}
function cloudSame(a,b){if(!a||!b)return !a&&!b;const canonical=x=>x&&typeof x==='object'?(Array.isArray(x)?x.map(canonical):Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]))):x;return a.deleted===b.deleted&&(a.deleted||JSON.stringify(canonical(a.payload))===JSON.stringify(canonical(b.payload)));}
function cloudLoadCache(id){try{const r=JSON.parse(localStorage.getItem(cloudStore(id))||'null');if(r&&r.remote&&r.pending&&r.conflicts)return r;}catch{}return {remote:{},pending:{},conflicts:{}};}
function cloudPersist(){if(!cloudAccount||!cloudCache)return false;try{localStorage.setItem(cloudStore(cloudAccount.id),JSON.stringify(cloudCache));return true;}catch{cloudError='기기 저장 공간 부족 · 백업이 필요해요.';cloudPaint();return false;}}
function cloudView(){
 const d=cloudEmpty(), all={...cloudCache.remote,...cloudCache.pending}, oldOrder=new Map(data.entries.map((x,i)=>[x.id,i]));
 for(const r of Object.values(all)){if(!r||r.deleted||!r.payload)continue;const p=cloudClone(r.payload);if(r.record_type==='entry'&&typeof p.en==='string'&&typeof p.ko==='string'&&['word','sentence'].includes(p.type)){p.id=r.record_id;d.entries.push(p);}else if(r.record_type==='event'&&typeof p.date==='string'&&typeof p.kind==='string'&&Number.isFinite(p.count)){p.id=r.record_id;d.events.push(p);}else if(r.record_type==='settings')d.settings={...CLOUD_DEFAULTS,...p};}
 d.entries.sort((a,b)=>(oldOrder.get(a.id)??1e9)-(oldOrder.get(b.id)??1e9)||String(a.date||'').localeCompare(String(b.date||'')));
 data=d;cloudShadow=cloudRecords(data);
}
function cloudCapture(){
 if(!cloudAccount||!cloudCache)return false;
 const next=cloudRecords(data), old=cloudShadow||{}, beforePending=cloudClone(cloudCache.pending), keys=new Set([...Object.keys(old),...Object.keys(next)]);
 for(const k of keys){
   const a=old[k],b=next[k];if(cloudSame(a,b))continue;
   const current=cloudCache.pending[k],remote=cloudCache.remote[k];
   const value=b||{record_type:a.record_type,record_id:a.record_id,payload:{},deleted:true};
   // A failed/unsent new insert that is then removed need not reach the server.
   if(value.deleted&&!remote&&!current){continue;}
   cloudCache.pending[k]={...value,base:current?current.base:remote?.updated_at||null,stamp:uid()};
 }
 const ok=cloudPersist();if(!ok){cloudCache.pending=beforePending;cloudShadow=old;return false;}cloudShadow=next;cloudPaint();cloudSchedule(350);return true;
}
function cloudStatus(){
 if(!cloudReady)return '로그인 준비 중';
 if(!cloudAccount)return cloudError||'이 기기에만 저장 중';
 if(cloudError)return cloudError;
 const conflicts=Object.keys(cloudCache.conflicts).length,pending=Object.keys(cloudCache.pending).length;
 if(conflicts)return '동기화 충돌 '+conflicts+'건 · 설정에서 확인';
 if(cloudBusy)return '동기화 중…';
 if(pending)return '동기화 대기 '+pending+'건';
 return cloudLast?'동기화 완료 · '+cloudLast:'계정에 연결됨';
}
function cloudPaint(){
 const el=$('#cloud-bar');if(!el)return;
 const status=cloudStatus(),email=cloudAccount?.email||'Google 계정';
 el.innerHTML=cloudAccount?'<div class="cloud-main"><span class="cloud-dot '+(!cloudError&&!Object.keys(cloudCache.conflicts).length?'ok':'')+'"></span><div><b>'+esc(email)+'</b><small role="status">'+esc(status)+'</small></div></div><button data-cloud="sync" class="cloud-btn" '+(cloudBusy?'disabled':'')+'>동기화</button><button data-nav="settings" class="cloud-btn">계정</button>':'<div class="cloud-main">'+image('cat','','cloud-cat')+'<div><b>나의 단어장</b><small role="status">'+esc(status)+'</small></div></div><button data-cloud="login" class="cloud-btn login" '+(!cloudReady?'disabled':'')+'>Google 로그인</button>';
}
function cloudInfo(){
 if(!cloudAccount)return '<section class="account-panel"><h2>내 계정</h2><p>구글 계정으로 연결하면 다른 기기에서도 같은 단어장을 사용할 수 있어요.</p><button class="control primary wide" data-cloud="login" '+(!cloudReady?'disabled':'')+'>Google 계정으로 시작하기</button><p class="tiny">로그인 없이 공부한 기록은 이 브라우저에 유지돼요.</p></section>';
 const conflicts=Object.entries(cloudCache.conflicts),guest=cloudGuest(),count=guest.entries.filter(x=>!x.sample).length;
 const rows=conflicts.map(([k,r])=>{const p=cloudCache.pending[k],title=p?.payload?.en||r?.payload?.en||p?.record_type||'학습 기록';return '<div class="cloud-conflict"><b>'+esc(title)+'</b><p class="tiny">내 기기: '+esc(p?.deleted?'삭제':p?.payload?.ko||p?.payload?.kind||'변경 내용')+'<br>서버: '+esc(!r||r.deleted?'삭제':r.payload?.ko||r.payload?.kind||'변경 내용')+'</p><div class="actions"><button class="control" data-cloud="remote" data-cloud-key="'+esc(k)+'">서버 내용 유지</button><button class="control" data-cloud="local" data-cloud-key="'+esc(k)+'">내 변경 유지</button></div></div>';}).join('');
 return '<section class="account-panel"><h2>내 계정</h2><p>'+esc(cloudAccount.email||'Google 계정')+'</p><p class="tiny">'+esc(cloudStatus())+'</p><div class="settings-list"><button class="control" data-cloud="sync">지금 동기화</button><button class="control" data-cloud="import">이 기기의 기존 단어 가져오기 ('+count+'개)</button><button class="control" data-cloud="logout">로그아웃</button></div><p class="tiny">기존 단어를 가져오면 같은 계정에 추가돼요. 이 기기의 비로그인 기록은 지워지지 않아요.</p>'+ (conflicts.length?'<h3>동시에 변경된 기록</h3><p class="tiny">두 기기에서 같은 기록을 바꿨어요. 유지할 내용을 선택해 주세요.</p>'+rows:'')+'</section>';
}
function cloudInstall(){
 const el=document.createElement('div');el.id='cloud-bar';el.className='cloud-bar';const mast=$('.mast');if(mast)mast.after(el);
 const sty=document.createElement('style');sty.textContent='.cloud-bar{display:flex;align-items:center;gap:6px;background:var(--page);padding:0 21px 10px;font-family:Pretendard,system-ui,sans-serif}.cloud-main{min-width:0;flex:1;display:flex;align-items:center;gap:6px}.cloud-main div{min-width:0}.cloud-main b,.cloud-main small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cloud-main b{font-size:.82rem;font-weight:600}.cloud-main small{font-size:.7rem;color:#626a60;margin-top:3px}.cloud-cat{width:26px;height:26px;object-fit:contain}.cloud-dot{width:8px;height:8px;border-radius:100%;background:#cc9b63;flex:none}.cloud-dot.ok{background:#789669}.cloud-btn{border:1px solid #aeb8a8;border-radius:7px;padding:7px 9px;font-size:.75rem;white-space:nowrap;background:#ffffffb8;min-height:35px;color:#283327}.cloud-btn.login{background:#fff;color:#252f24}.account-panel{background:#fff;border:1px solid #dbe0d6;border-radius:12px;padding:15px;margin:0 0 18px}.account-panel h2{font-size:1.03rem;margin:0 0 8px}.account-panel p{font-size:.85rem;line-height:1.5;margin:8px 0}.account-panel .tiny{font-size:.74rem}.cloud-conflict{border-top:1px solid #dbe0d6;padding:10px 0}.cloud-conflict b{font-size:.9rem}.cloud-conflict .control{font-size:.75rem}.cloud-btn:disabled{opacity:.55}';document.head.append(sty);cloudPaint();
 window.addEventListener('online',()=>cloudSchedule(0));window.addEventListener('focus',()=>cloudSchedule(0));document.addEventListener('visibilitychange',()=>{if(!document.hidden)cloudSchedule(0);});setInterval(()=>{if(!document.hidden)cloudSchedule(0)},25000);
}
function cloudSchedule(ms=400){if(!cloudAccount||!cloudClient||cloudBusy)return;clearTimeout(cloudTimer);cloudTimer=setTimeout(cloudSync,ms);}
function cloudSafePage(){return page!=='add'&&!(page==='quiz'&&quiz);}
function cloudRefreshPage(){if(cloudSafePage()){render();}cloudPaint();}
function cloudMergeRows(list){
 const remote={};for(const r of list)remote[cloudKey(r.record_type,r.record_id)]=r;
 for(const [k,p] of Object.entries(cloudCache.pending)){
   const r=remote[k]||null;
   if(r&&cloudSame(p,r)){delete cloudCache.pending[k];delete cloudCache.conflicts[k];continue;}
   if((r?.updated_at||null)!==p.base){cloudCache.conflicts[k]=r||{missing:true,deleted:true};}else delete cloudCache.conflicts[k];
 }
 cloudCache.remote=remote;
}
async function cloudFetchRows(id,epoch){
 const rows=[];for(let offset=0;;offset+=200){if(epoch!==cloudEpoch)throw Error('계정 변경');
  const {data:part,error}=await cloudClient.from(CLOUD_TABLE).select('record_type,record_id,payload,deleted,updated_at').eq('user_id',id).order('record_type').order('record_id').range(offset,offset+199);
  if(error)throw error;rows.push(...(part||[]));if((part||[]).length<200)break;
 }return rows;
}
async function cloudSync(){
 if(!cloudClient||!cloudAccount||cloudBusy||!cloudSafePage())return;
 const epoch=cloudEpoch,id=cloudAccount.id;cloudBusy=true;cloudError='';cloudPaint();
 try{
   const list=await cloudFetchRows(id,epoch);if(epoch!==cloudEpoch||!cloudSafePage())return;
   cloudMergeRows(list);cloudView();if(!cloudPersist())return;cloudRefreshPage();
   for(const [k,p] of Object.entries(cloudCache.pending)){
     if(epoch!==cloudEpoch||!cloudSafePage())break;
     if(Object.hasOwn(cloudCache.conflicts,k))continue;
     const row={record_type:p.record_type,record_id:p.record_id,payload:p.deleted?{}:p.payload,deleted:!!p.deleted};
     let result;
     if(p.base){result=await cloudClient.from(CLOUD_TABLE).update({payload:row.payload,deleted:row.deleted}).eq('user_id',id).eq('record_type',p.record_type).eq('record_id',p.record_id).eq('updated_at',p.base).select('record_type,record_id,payload,deleted,updated_at');}
     else {result=await cloudClient.from(CLOUD_TABLE).insert({...row,user_id:id}).select('record_type,record_id,payload,deleted,updated_at');}
     if(epoch!==cloudEpoch)return;
     if(result.error&&result.error.code!=='23505')throw result.error;
     const saved=result.data?.[0];
     if(!saved){
       // The server changed between fetch and write. Read it again on the next pass.
       cloudError='다른 기기에서 변경됨 · 다시 동기화해 주세요.';break;
     }
     cloudCache.remote[k]=saved;
     if(cloudCache.pending[k]?.stamp===p.stamp)delete cloudCache.pending[k];
     else if(cloudCache.pending[k])cloudCache.pending[k].base=saved.updated_at;
     delete cloudCache.conflicts[k];if(!cloudPersist())break;
   }
   if(epoch!==cloudEpoch)return;
   if(cloudSafePage()){cloudView();if(!cloudPersist())return;cloudRefreshPage();}
   if(!cloudError)cloudLast=new Date().toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'});
 }catch(err){if(epoch===cloudEpoch){cloudError='동기화 실패 · 기기에 변경사항 보관 중';console.warn('MEOW NOTE sync',err?.code||err?.message||'error');}}
 finally{if(epoch===cloudEpoch){cloudBusy=false;cloudPaint();if(page==='settings')renderSettings();if(!cloudError&&Object.keys(cloudCache.pending).some(k=>!Object.hasOwn(cloudCache.conflicts,k))&&cloudSafePage())cloudSchedule(500);}}
}
function cloudSwitch(session){
 const user=session?.user||null;
 if((user?.id||null)===(cloudAccount?.id||null)){cloudReady=true;cloudError='';cloudPaint();return;}
 // End active forms, quizzes and OCR before changing the visible account.
 stop();resetRegistration();editId=null;photo='';quiz=null;query='';bookPage=0;bookVoice='all';page='book';type='word';cover={left:false,right:true};
 clearTimeout(cloudTimer);cloudEpoch++;cloudBusy=false;cloudError='';cloudLast='';
 cloudAccount=user;cloudReady=true;
 if(user){cloudCache=cloudLoadCache(user.id);data=cloudEmpty();cloudView();cloudPersist();}
 else{cloudCache=null;cloudShadow=null;data=cloudGuest();}
 render();cloudPaint();if(user)cloudSchedule(0);
}
function cloudInit(){
 if(cloudInitPromise)return cloudInitPromise;cloudReady=false;cloudPaint();
 cloudInitPromise=new Promise((resolve,reject)=>{
  if(globalThis.supabase?.createClient){resolve(globalThis.supabase);return;}
  const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';s.async=true;
  const timeout=setTimeout(()=>{s.remove();reject(Error('timeout'));},15000);
  s.onload=()=>{clearTimeout(timeout);globalThis.supabase?.createClient?resolve(globalThis.supabase):reject(Error('SDK'));};
  s.onerror=()=>{clearTimeout(timeout);s.remove();reject(Error('network'));};document.head.append(s);
 }).then(lib=>{
  cloudClient=lib.createClient(CLOUD_URL,CLOUD_KEY,{auth:{flowType:'pkce',persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  cloudClient.auth.onAuthStateChange((event,session)=>{setTimeout(()=>cloudSwitch(session),0);});
  // INITIAL_SESSION is issued by the SDK; time out only the initial display.
  setTimeout(()=>{if(!cloudReady){cloudReady=true;cloudError='로그인 연결을 확인해 주세요.';cloudPaint();}},12000);
 }).catch(()=>{cloudReady=true;cloudError='로그인 연결 실패 · 다시 시도 가능';cloudInitPromise=null;cloudPaint();});return cloudInitPromise;
}
async function cloudLogin(){
 if(cloudAccount)return;
 if(!cloudClient){await cloudInit();if(!cloudClient){toast('인터넷 연결을 확인해 주세요.');return;}}
 try{const {error}=await cloudClient.auth.signInWithOAuth({provider:'google',options:{redirectTo:CLOUD_RETURN,queryParams:{prompt:'select_account'}}});if(error)throw error;}catch{toast('로그인을 시작하지 못했어요. Google 연결 설정을 확인해 주세요.');}
}
async function cloudLogout(){
 if(!cloudAccount||!cloudClient)return;
 if(Object.keys(cloudCache.pending).length&&!confirm('아직 동기화되지 않은 변경사항은 이 계정의 기기 저장 공간에 남아요. 로그아웃할까요?'))return;
 const {error}=await cloudClient.auth.signOut({scope:'local'});if(error)toast('로그아웃하지 못했어요. 다시 시도해 주세요.');
}
function cloudImport(){
 if(!cloudAccount||!cloudCache)return;
 if(cloudBusy||!cloudLast){toast('먼저 계정 동기화가 완료된 뒤 가져와 주세요.');cloudSchedule(0);return;}
 const guest=cloudGuest();cloudEventIds(guest);
 const existing=new Set(data.entries.map(batchKey)), ids=new Set(data.entries.map(x=>x.id)),events=new Set(data.events.map(x=>x.id));
 const add=guest.entries.filter(x=>!x.sample&&!ids.has(x.id)&&!existing.has(batchKey(x))&&!cloudCache.remote[cloudKey('entry',x.id)]&&!cloudCache.pending[cloudKey('entry',x.id)]);
 const newEvents=guest.events.filter(x=>!events.has(x.id)&&!cloudCache.remote[cloudKey('event',x.id)]&&!cloudCache.pending[cloudKey('event',x.id)]);
 if(!add.length&&!newEvents.length){toast('새로 가져올 기존 기록이 없어요.');return;}
 if(!confirm('이 브라우저의 기존 단어·문장 '+add.length+'개와 학습 기록 '+newEvents.length+'개를 '+(cloudAccount.email||'현재 계정')+'에 추가할까요? 기존 기록은 그대로 남아요.'))return;
 try{localStorage.setItem(STORE,JSON.stringify(guest));}catch{toast('기존 기록 백업 후 다시 시도해 주세요.');return;}
 data.entries.push(...cloudClone(add));data.events.push(...cloudClone(newEvents));if(save()){toast(add.length+'개 표현 가져오기 완료 · 동기화 예정');cloudRefreshPage();}
}
function cloudResolve(kind,key){
 if(!cloudAccount||!cloudCache||!Object.hasOwn(cloudCache.conflicts,key))return;
 const p=cloudCache.pending[key],r=cloudCache.remote[key];
 if(kind==='remote'){if(!confirm('이 기록의 내 변경사항 대신 서버 내용을 유지할까요?'))return;delete cloudCache.pending[key];}
 else{if(!confirm('서버에 있는 이 기록을 내 변경사항으로 업데이트할까요?'))return;if(p){p.base=r?.updated_at||null;p.stamp=uid();}}
 delete cloudCache.conflicts[key];cloudView();cloudPersist();cloudRefreshPage();cloudSchedule(0);
}
function cloudAction(d){switch(d.cloud){case 'login':cloudLogin();break;case 'logout':cloudLogout();break;case 'sync':cloudSync();break;case 'import':cloudImport();break;case 'remote':case 'local':cloudResolve(d.cloud,d.cloudKey);break;}}


function toast(message){$('#toast').className='toast';$('#toast').textContent=message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('#toast').textContent='';},2700);}
function save(){if(cloudAccount)return cloudCapture();cloudEventIds(data);try{localStorage.setItem(STORE,JSON.stringify(data));return true;}catch{toast('저장 공간이 부족하거나 저장을 지원하지 않는 환경이에요. 백업을 내려받아 주세요.');return false;}}
function log(kind,count=1){data.events.push({id:uid(),date:today(),kind,count});save();}
function entries(t=type){return data.entries.filter(x=>x.type===t);}
function find(id){return data.entries.find(x=>x.id===id);}
const PAGE_NAMES={book:'암기장',search:'검색',add:'등록',quiz:'퀴즈',calendar:'발자국'};
const NAV_IMG={book:'book',search:'search',add:'add',quiz:'flash',calendar:'calendar'};
function tabs(){return '<div class="segment" role="group" aria-label="기록 종류">'+['word','sentence'].map(t=>'<button data-type="'+t+'" class="'+(t===type?'selected':'')+'" aria-pressed="'+(t===type)+'">'+(t==='word'?'단어':'문장')+'</button>').join('')+'</div>';}
function heading(title,sub='',extra=''){return '<div class="heading"><div><h1>'+title+'</h1>'+(sub?'<p>'+sub+'</p>':'')+'</div>'+extra+'</div>';}
function renderNav(){navEl.innerHTML=Object.keys(PAGE_NAMES).map(k=>'<button class="nav-btn '+(k===page?'active':'')+'" data-nav="'+k+'" '+(k===page?'aria-current="page"':'')+'>'+image(NAV_IMG[k])+'<span>'+PAGE_NAMES[k]+'</span></button>').join('');}
function stop(){if(timer!==null){clearInterval(timer);timer=null;}if('speechSynthesis'in window)window.speechSynthesis.cancel();}
function navigate(p){stop();if(p==='book'&&page==='add')bookVoice='all';page=p;quiz=null;if(p==='add'){editId=null;photo='';resetRegistration();}render();window.scrollTo({top:0,behavior:'instant'});cloudSchedule(400);}
function render(){app.dataset.nav=page;app.dataset.qmode=quiz?.mode??'';renderNav();if(page==='book')renderBook();else if(page==='add')renderAdd();else if(page==='search')renderSearch();else if(page==='quiz')renderQuiz();else if(page==='calendar')renderCalendar();else renderSettings();}
function flap(side,label){return '<button class="flap '+side+'" data-cover="'+side+'" aria-label="'+(side==='left'?'영어':'한국어 뜻')+' 열기">'+image('cat')+'<strong>'+label+'</strong><small>열기</small></button>';}
function controls(){return '<div class="cover-controls">'+['left','right'].map((s,i)=>'<button data-cover="'+s+'" aria-pressed="'+cover[s]+'" class="'+(cover[s]?'closed':'')+'">'+(i?'뜻':'영어')+' '+(cover[s]?'열기':'덮기')+'</button>').join('')+'</div>';}


const verbLabels={intransitive:'자',transitive:'타',both:'자타'};
const verbFull={intransitive:'자동사',transitive:'타동사',both:'자동사·타동사'};
function normalizeVerb(v){const s=String(v||'').trim(), aliases={'자동사':'intransitive','타동사':'transitive','자':'intransitive','타':'transitive','자타':'both','자·타':'both','자동사·타동사':'both','자동사/타동사':'both','vi':'intransitive','vt':'transitive','vi.':'intransitive','vt.':'transitive'};return Object.hasOwn(verbLabels,s)?s:Object.hasOwn(aliases,s)?aliases[s]:'';}
function verbTypeFromText(s){
 const text=String(s||'');
 if(/자\s*[·ㆍ/·,와및]?\s*타(?:동사)?|자동사\s*[/·ㆍ,와및 ]+\s*타동사|타동사\s*[/·ㆍ,와및 ]+\s*자동사/i.test(text)||(/\bvi\.?\b/i.test(text)&&/\bvt\.?\b/i.test(text)))return 'both';
 if(/자\s*동\s*사|\bvi\.?\b/i.test(text))return 'intransitive';
 if(/타\s*동\s*사|\bvt\.?\b/i.test(text))return 'transitive';
 return '';
}
// Compact, hand-curated common English headword list; not a complete dictionary.
const POS_LABELS={i:['자','자동사'],t:['타','타동사'],b:['자타','자동사·타동사'],v:['동','동사 (구분 미확인)'],n:['명','명사'],a:['형','형용사'],d:['부','부사'],p:['전','전치사'],c:['접','접속사'],r:['대','대명사']};
const POS_WORDS={
 i:`arrive occur happen exist disappear emerge appear arise die perish vanish hesitate laugh smile sneeze sigh sleep sit stand kneel reside belong consist depend rely participate cooperate collaborate compete apologize complain react respond listen wait remain stay flee escape depart proceed succeed fail resign retire graduate recover collapse deteriorate persist prevail endure survive thrive flourish bloom erupt expire cease dawn doze nap yawn snore tremble shiver glow shine sparkle gaze stare glance blink wink weep cry sob grin frown cough bark meow roar swim jog trot wander stroll travel migrate hover float sink drift soar dive crawl leap jump fall rise descend ascend retreat advance depart return go come become seem  agree disagree differ vary sympathize empathize specialize interfere intervene object consent insist abstain refrain lag linger last suffice matter struggle strive cope occur recur relapse fluctuate transpire coincide converge diverge converse chat gossip kneel`,
 t:`discuss enjoy admire appreciate consider acknowledge acquire achieve afford allow  announce anticipate   assume avoid betray blame borrow bring   carry catch challenge cherish    compare complete comprehend conceal  confirm confront confuse consume contain  convince  correct create criticize criticize define delay demand demonstrate deny describe deserve desire destroy detect determine  disclose discover distinguish distribute  educate elect embrace encourage  enhance ensure establish estimate evaluate examine exceed exchange  exhibit  expect  explore expose express  face facilitate favor fear fetch  find  fix  forbid  fulfill   govern grant greet guide handle hate hear  highlight hinder hire  identify ignore illustrate imagine imply impress  include  influence inform inherit initiate install intend introduce invent invite involve justify    lack     lend let  like limit list locate  love maintain   mention mimic minimize miss  modify monitor motivate neglect notice obtain occupy  omit oppose organize overcome owe own persuade place  possess prefer  present preserve prevent  promote propose protect   publish purchase pursue question raise reach realize recall receive recognize recommend record reduce   regard regret reject  release remove  replace represent require resemble  restore retain reveal revise reward risk ruin satisfy    select      solve specify     suggest support suppress surround suspect sustain tackle   tell torment  trace   transform  treat   undertake   value verify visit     welcome    `,
 b:`change break open close begin start stop continue end finish move run walk drive ride fly turn grow improve increase decrease   drop cut cook eat drink read write speak talk sing play dance work study learn teach help give up give take make do  get set  keep hold   pass  win lose beat  kick touch pull push draw paint wash clean dry melt freeze boil burn bake shake roll slide bend fold stretch split tear burst explode spread scatter  sound look feel smell taste hear see think believe understand know remember forget decide choose hope wish want  try  plan prepare  answer ask  call  approach enter leave  return show follow  lead  serve act perform practice train exercise rest relax wake  lift drop climb cross land sail race hurry rush walk march balance weigh measure count add subtract multiply divide collect gather accumulate fill empty form develop  build   change adapt adjust alter transform convert evolve expand shrink widen narrow lengthen shorten strengthen weaken deepen   improve  decline grow produce increase decrease accelerate slow speed  shift rotate spin swing rock bounce  skip hop step  strike ring    knock                                                                                                                                                                                                                                                                                                                                                         have `,
 n:`insight widow widower ability absence access accident account achievement activity advantage advice agency  ambition apartment appearance area argument article attention attitude audience author   beauty behavior belief  birth blood body  brain business camera career   center chair chance character choice city  climate college community company concept  confidence conversation country courage culture customer data day decision degree   difference difficulty direction disease education effect effort emotion energy environment equipment event  example  fact family   feeling field   food friend future goal government  growth habit happiness health heart history   idea  importance information   job knowledge language  life     luck machine man manner   member memory message method   moment money month morning mother music  nature  news night   office opinion opportunity  page  parent   people person    policy   problem  product      relationship  resource      safety  science   service skill society solution    story student   success  system task teacher  technology   thing    truth      way week word  world year youth`,
 a:`passionate creative hardworking confident enthusiastic able active afraid angry anxious aware beautiful brave  busy  careful careless certain cheap  clever  cold comfortable common complex confident  curious dangerous dark  different difficult  eager easy effective efficient   essential excellent excited expensive  familiar famous  favorite few  flexible  fresh friendly full funny general gentle glad good great happy  healthy helpful honest important impossible independent interesting  large  lazy  likely little  lonely    main  meaningful mild  natural necessary new nice normal obvious old    personal pleasant polite poor possible powerful practical   private  proud quick  ready real reasonable recent rich  safe satisfied serious sharp  shy simple  small smart soft special strong successful sure sweet tall terrible thick  tired tough true unique useful weak  wide wise wonderful worried  young`,
 d:`naturally actually almost already also always anywhere anyway apparently appropriately badly basically carefully certainly clearly completely constantly correctly definitely directly easily effectively eventually exactly finally frequently generally gently happily hardly here honestly immediately instead just lately literally maybe mostly nearly never now obviously often   otherwise perhaps personally possibly probably quickly quietly rarely really recently regularly simply slowly sometimes soon still suddenly surely there therefore together  totally truly usually virtually  yet `,
 p:`about above across after against along among around at before behind below beneath beside between beyond by despite down during except for from in inside into near of off on onto outside over past since through throughout to toward towards under underneath until up upon with within without`,c:`and but or nor because although though if unless while whereas whether when once since after before as so`,r:`i me we us you he him she her it they them who whom which what someone somebody anyone anybody everyone everybody nobody nothing something anything everything myself yourself himself herself itself ourselves themselves`
};
const POS_INDEX=new Map();for(const [tag,words] of Object.entries(POS_WORDS))for(const key of words.split(/\s+/)){if(!key||key.includes('?'))continue;const old=POS_INDEX.get(key)||[];if(!old.includes(tag))old.push(tag);POS_INDEX.set(key,old);}
// Explicitly curated common multi-part-of-speech and verb patterns.
for(const [word,codes] of Object.entries({arrive:'i',discuss:'t',change:'b n',insight:'n',creative:'a',naturally:'d',widow:'n t',survive:'b',escape:'b n',recover:'b',return:'b n',answer:'b n',listen:'i',walk:'b n',cry:'b n',smile:'i n',laugh:'i n',dream:'b n',shine:'b',stand:'b n',fail:'b',succeed:'b',differ:'i',vary:'b',remain:'i',approach:'b n',complete:'t a',advice:'n',advise:'t',involve:'t',participate:'i',work:'b n',walk:'b n',run:'b n',study:'b n',book:'n t',light:'n a b',right:'a d n',well:'d a n i',fast:'a d i n',hard:'a d',clean:'a b',open:'a b',close:'a d b n',answer:'b n',question:'n t',love:'b n',hope:'b n',sleep:'i n',smile:'i n',laugh:'i n',look:'b n',listen:'i',speak:'b',talk:'b n',say:'t',tell:'b',rise:'i n',raise:'t n',fall:'i n',sit:'i',stand:'b n',remain:'i',seem:'i',be:'i',have:'t',get:'b',do:'b',make:'b n',take:'b n',bring:'t',reach:'b n',leave:'b n',return:'b n',enter:'b',exit:'b n',start:'b n',finish:'b n',stop:'b n',wait:'i n',play:'b n',learn:'b',teach:'b',write:'b',read:'b',eat:'b',drink:'b n',understand:'b',remember:'b',forget:'b',buy:'b',sell:'b',pay:'b n',give:'b n',give_up:'b',get_up:'b',look_up:'b',look_after:'t',look_for:'t',take_off:'b',turn_on:'b',turn_off:'b',put_on:'t',find_out:'b',pick_up:'b',grow_up:'i',once_in_a_while:'d',participate:'i',depend:'i',belong:'i',consist:'i',resemble:'t',happen:'i',occur:'i',exist:'i',die:'i',passionate:'a',hardworking:'a',confident:'a',enthusiastic:'a'}))POS_INDEX.set(word.replaceAll('_',' '),codes.split(' '));
POS_INDEX.set('up',['p','d']);POS_INDEX.set('fun',['n','a']);
function normalizePos(v){let s=String(v??'');if(s==='none'||s==='auto')return s;const codes=s.split(/[ ,|]+/).filter(k=>Object.hasOwn(POS_LABELS,k));return [...new Set(codes)].join(' ')||'auto';}
function storedPos(x){if(x?.posOverride!==undefined)return normalizePos(x.posOverride);return ({intransitive:'i',transitive:'t',both:'b'})[normalizeVerb(x?.verbType)]||'auto';}
function lookupPos(en){const codes=POS_INDEX.get(String(en||'').trim().toLowerCase().replace(/\s+/g,' '))||[];if(codes.includes('b')||(codes.includes('i')&&codes.includes('t')))return ['b',...codes.filter(k=>!['i','t','b'].includes(k))];return codes;}
function posCodes(x){if(x?.type==='sentence')return [];const k=storedPos(x);if(k!=='auto')return k==='none'?[]:k.split(' ');const codes=lookupPos(x?.en);const gloss=String(x?.ko||'').trim();if(codes.some(t=>['i','t','b','v'].includes(t))&&codes.includes('n')&&/(?:하다|되다|시키다|바꾸다|변하다|가다|오다|먹다|쓰다|읽다|보다|듣다|받다|주다|잡다|놓다|나다)(?:[.,; /]|$)/.test(gloss))return codes.filter(t=>['i','t','b','v'].includes(t));return codes;}
function posOptions(x){const val=storedPos(x);return '<option value="auto" '+(val==='auto'?'selected':'')+'>자동 검색 (내장 사전)</option><option value="none" '+(val==='none'?'selected':'')+'>표시 안 함</option>'+Object.entries(POS_LABELS).map(([key,[short,full]])=>'<option value="'+key+'" '+(val===key?'selected':'')+'>'+full+' ('+short+')</option>').join('')+(val.includes(' ')?'<option selected value="'+esc(val)+'">'+val.split(' ').map(k=>POS_LABELS[k][1]).join(' · ')+'</option>':'');}
function posBadges(x){const codes=posCodes(x);return codes.length?'<span class="pos-badges">'+codes.map(k=>'<span class="verb-tag pos-'+k+'" title="'+POS_LABELS[k][1]+'" aria-label="'+POS_LABELS[k][1]+'">'+POS_LABELS[k][0]+'</span>').join('')+'</span>':'';}
function posHint(x){const codes=posCodes(x);return codes.length?codes.map(k=>POS_LABELS[k][1]).join(' · '):storedPos(x)==='none'?'표시 안 함':'내장 목록에서 확인되지 않음 · 사전에서 확인해 주세요.';}

const GRAMMAR_ROLES=['주어','동사','목적어','보어','수식어','투명인간','간접목적어','직접목적어','목적보어'];
const grammarRoleCode=r=>GRAMMAR_ROLES.indexOf(r);
const GRAMMAR_ALIASES={
 '주어':'주어','주':'주어','S':'주어',
 '동사':'동사','자동사':'동사','타동사':'동사','상태동사':'동사','연결동사':'동사','be동사':'동사','수동태동사':'동사','수동동사':'동사','수동태':'동사','수동형':'동사','수동':'동사','능동태동사':'동사','능동태':'동사','동':'동사','자':'동사','타':'동사','V':'동사',
 '목적어':'목적어','목':'목적어','O':'목적어',
 '보어':'보어','주격보어':'보어','주어보어':'보어','주보':'보어','보':'보어','C':'보어','SC':'보어',
 '수식어':'수식어','투명인간':'투명인간',
 '간접목적어':'간접목적어','간목':'간접목적어','IO':'간접목적어',
 '직접목적어':'직접목적어','직목':'직접목적어','DO':'직접목적어',
 '목적보어':'목적보어','목적격보어':'목적보어','목적어보어':'목적보어','형용사목적보어':'목적보어','명사목적보어':'목적보어','목보':'목적보어','OC':'목적보어'
};
const GRAMMAR_ROLE_RE=Object.keys(GRAMMAR_ALIASES).sort((a,b)=>b.length-a.length).map(k=>Array.from(k).join('\\s*')).join('|');
const canonicalGrammarRole=s=>GRAMMAR_ALIASES[String(s||'').replace(/\s+/g,'')]||'';
function grammarForm(s){const m=String(s||'').match(/([1-5])\s*형식|\bV\s*([1-5])\b/i);return m?.[1]||m?.[2]||'';}
const VOICE_LABELS=['능동태','수동태'];
function grammarVoice(source){
 const text=String(source||'');
 const explicit=text.match(/^\s*태\s*[:：]\s*(미지정|능동태|수동태)\s*$/m);
 if(explicit)return explicit[1]==='미지정'?'':explicit[1];
 for(const line of text.split(/[\n;|]+/)){
   const v=line.trim();
   if(/^(?:(?:\d+\s*주차[^·]*·\s*)?([1-5]\s*형식\s*[+·/–-]\s*)?수\s*동(?:\s*태|\s*형)?)(?:\s*동사)?(?:$|\s*[:：=–—()（）+·])|^passive(?:$|\s*[:：+·])/i.test(v)||/^[A-Za-z].*\s+수\s*동\s*태(?:\s*동사)?$/.test(v))return '수동태';
   if(/^(?:능\s*동\s*태)(?:\s*동사)?(?:$|\s*[:：=–—()（）+·])|^active(?:$|\s*[:：+·])/i.test(v)||/^[A-Za-z].*\s+능\s*동\s*태(?:\s*동사)?$/.test(v))return '능동태';
 }
 return '';
}
function updateGrammarVoice(source,voice){
 const text=String(source||'');
 if(!['',...VOICE_LABELS].includes(voice))return text;
 const marker=/^\s*태\s*[:：]\s*(미지정|능동태|수동태)\s*$/m;
 if(grammarVoice(text)===voice)return text;
 const value='태: '+(voice||'미지정');
 return marker.test(text)?text.replace(marker,value):value+(text?'\n'+text:'');
}
const normalizeTransparentRoles=s=>String(s).replace(/투\s*명\s*인\s*간/g,'투명인간').replace(/(?:부사(?:구|절)?|전치사(?:구)?|수식어)\s*[(（]\s*투명인간\s*[)）]/g,'투명인간').replace(/투명인간\s*[(（]\s*(?:부사(?:구|절)?|전치사(?:구)?|수식어)\s*[)）]/g,'투명인간');
function explicitVerbRole(s){const r=String(s||'').replace(/\s+/g,'');return ['자동사','자'].includes(r)?'자동사':['타동사','타'].includes(r)?'타동사':['수동태동사','수동동사','수동태','수동형','수동'].includes(r)?'수동태':['능동태동사','능동태'].includes(r)?'능동태':'';}
function grammarLine(line,previous=''){
 line=normalizeTransparentRoles(line).trim();
 const rolePattern=new RegExp('^('+GRAMMAR_ROLE_RE+')$');
 let m=line.match(rolePattern);
 if(m)return previous?{role:canonicalGrammarRole(m[1]),phrase:previous,verbKind:explicitVerbRole(m[1])}:null;
 m=line.match(new RegExp('^('+GRAMMAR_ROLE_RE+')\\s*[:：=–—-]\\s*(.+)$'));
 if(m)return {role:canonicalGrammarRole(m[1]),phrase:m[2],verbKind:explicitVerbRole(m[1])};
 m=line.match(new RegExp('^(.+?)\\s*[:：=–—-]\\s*('+GRAMMAR_ROLE_RE+')$'));
 if(m)return {role:canonicalGrammarRole(m[2]),phrase:m[1],verbKind:explicitVerbRole(m[2])};
 m=line.match(new RegExp('^(.+?)\\s+('+GRAMMAR_ROLE_RE+')$'));
 if(m)return {role:canonicalGrammarRole(m[2]),phrase:m[1],verbKind:explicitVerbRole(m[2])};
 return null;
}
/* Match complete text spans; do not strip leading digits or currency signs. */
function grammarSpanIndex(sentence,phrase){
 const token=/[\p{L}\p{N}_]/u,digit=/\p{N}/u,numberJoin=/[.,:/\-–—]/u,currency=/\p{Sc}/u;
 function find(p,endOnly=false){
   if(!p)return -1;
   for(let at=sentence.indexOf(p);at!==-1;at=sentence.indexOf(p,at+1)){
     const end=at+p.length,before=sentence[at-1]||'',after=sentence[end]||'';
     if(endOnly&&end!==sentence.length)continue;
     if(token.test(p[0])&&token.test(before)||token.test(p.at(-1))&&token.test(after))continue;
     // A numeral must not match just one component of a decimal, range, date,
     // time or currency amount, or a longer digit sequence.
     if(digit.test(p[0])&&(currency.test(before)||numberJoin.test(before)&&(digit.test(sentence[at-2]||'')||before==='-'||before==='–')))continue;
     if(digit.test(p.at(-1))&&((numberJoin.test(after)&&digit.test(sentence[end+1]||''))||after==='%'))continue;
     if(numberJoin.test(p[0])&&digit.test(p[1]||'')&&digit.test(before)||numberJoin.test(p.at(-1))&&digit.test(p.at(-2)||'')&&digit.test(after))continue;
     return at;
   }
   return -1;
 }
 const exact=find(phrase);
 if(exact!==-1)return exact;
 // Accept a final punctuation mark in the analysis when the saved sentence
 // omits that mark, but only when the phrase reaches the sentence end.
 const plain=phrase.replace(/[.!?]+$/,'');
 return plain!==phrase?find(plain,true):-1;
}
function grammarParts(x){
 const source=String(x?.grammar||''), sentence=x?.type==='sentence'?x.en:x?.exampleEn;
 if(!source||!sentence)return [];
 const norm=s=>String(s).toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
 const sent=norm(sentence);
 const out=[],seen=new Set(),locations=new Map();
 function add(role,phrase,verbKind){
   phrase=String(phrase||'').trim().replace(/^(?:(?:[-–—]\s+|[•▪●]\s*)+)|[;|\s]+$/g,'').replace(/^["“]|["”]$/g,'');
   const p=norm(phrase);
   if(!GRAMMAR_ROLES.includes(role)||!/[\p{L}\p{N}]/u.test(p)||seen.has(p))return;
   const at=grammarSpanIndex(sent,p);if(at<0)return;
   seen.add(p);locations.set(p,at);out.push({role,phrase,...(verbKind?{verbKind}:{})});
 }
 const rows=normalizeTransparentRoles(source).split(/[\n;|]+/).map(s=>s.trim()).filter(Boolean);
 for(let i=0;i<rows.length;i++){
   const parsed=grammarLine(rows[i],rows[i-1]);
   if(parsed)add(parsed.role,parsed.phrase,parsed.verbKind);
 }
 const voice=grammarVoice(source),verbs=out.filter(p=>p.role==='동사');if(voice==='수동태'&&verbs.length===1)verbs[0].voiceKind=voice;
 return out.sort((a,b)=>locations.get(norm(a.phrase))-locations.get(norm(b.phrase)));
}
function grammarChips(parts){return '<div class="grammar-chips">'+parts.map(p=>'<span class="grammar-chip role-'+grammarRoleCode(p.role)+'"><b>'+esc(p.phrase)+'</b><small>'+p.role+(p.role==='동사'&&p.voiceKind==='수동태'?' · 수동태':'')+'</small></span>').join('')+'</div>';}
function grammarPanel(x,hideable=false){
 if(!x.grammar)return '';
 const parts=grammarParts(x),form=grammarForm(x.grammar),voice=grammarVoice(x.grammar),core=parts.filter(p=>p.role==='주어'||p.role==='동사'),hasCore=core.some(p=>p.role==='주어')&&core.some(p=>p.role==='동사');
 return '<details class="grammar-panel"><summary>문장 구조 분석'+(hideable?' · 열기':'')+'</summary>'+
 (hasCore?'<button type="button" class="grammar-sv-toggle" data-sv-toggle aria-pressed="false">주어·동사만 보기</button>':'')+
 '<div class="grammar-full">'+(parts.length?grammarChips(parts):'<p class="tiny">역할과 영어 구를 확인해 수정하면 색상으로 구분할 수 있어요.</p>')+((form||voice)?'<small class="grammar-form">'+[form?form+'형식':'',voice].filter(Boolean).join(' · ')+(parts.some(p=>p.role==='투명인간')?' + 투명인간':'')+'</small>':'')+'<div class="grammar-legend">'+GRAMMAR_ROLES.map((r,i)=>'<span class="role-'+i+'">'+r+'</span>').join('')+'</div></div>'+
 (hasCore?'<div class="grammar-sv" hidden>'+grammarChips(core)+'<p class="tiny">주어·동사만 확인하는 연습이에요. 목적어와 보어도 문장에 필수일 수 있어요.</p></div>':'')+
 '<details class="grammar-raw"><summary>저장된 원문</summary><p>'+esc(x.grammar)+'</p></details></details>';
}
function updateGrammarForm(source,form){
 const text=String(source||'');if(!/^[1-5]$/.test(String(form)))return text;
 if(grammarForm(text)===String(form))return text;
 const explicit=/([1-5])\s*형식|\bV\s*([1-5])\b/i;
 if(explicit.test(text))return text.replace(explicit,form+'형식');
 return form+'형식'+(text?'\n'+text:'');
}
function grammarFormPicker(source,index){
 const form=grammarForm(source),voice=grammarVoice(source),batch=Number.isInteger(index)?' data-form-batch="'+index+'"':'';
 return '<div class="grammar-form-picker" role="group" aria-label="문장 형식 선택">'+['1','2','3','4','5'].map(n=>'<button type="button" data-grammar-form="'+n+'"'+batch+' aria-pressed="'+(form===n)+'" class="'+(form===n?'selected':'')+'">'+n+'형식</button>').join('')+'</div><div class="grammar-voice-picker" role="group" aria-label="동사의 태 선택"><small>태</small>'+[['unset','미지정'],['능동태','능동태'],['수동태','수동태']].map(([v,label])=>'<button type="button" data-grammar-voice="'+v+'"'+batch+' aria-pressed="'+((v==='unset'?'':v)===voice)+'" class="'+((v==='unset'?'':v)===voice?'selected':'')+'">'+label+'</button>').join('')+'</div>';
}
function grammarInput(x){return '<div class="field"><label for="grammar">문장 구조 분석 (선택)</label>'+grammarFormPicker(x?.grammar)+'<textarea id="grammar" name="grammar" rows="5" placeholder="4형식\n주어: The teacher\n동사: taught\n간접목적어: us\n직접목적어: how to study English.">'+esc(x?.grammar)+'</textarea><p class="tiny">한 줄에 역할: 영어 구로 입력하세요. 간목·직목·목보 같은 약어도 사용할 수 있어요.</p><div id="grammar-preview"></div><details class="grammar-guide"><summary>1~5형식 · 수동태 입력 도움말</summary><p><b>1형식</b> 주어 + 자동사<br><b>2형식</b> 주어 + be동사/상태동사 + 보어<br><b>3형식</b> 주어 + 타동사 + 목적어<br><b>4형식</b> 주어 + 타동사 + 간접목적어 + 직접목적어<br><b>5형식</b> 주어 + 타동사 + 목적어 + 목적보어</p><p><b>수동태</b> 주어 + be동사 + 과거분사(p.p.) (필요에 따라 목적어·보어·수식어가 이어져요.)<br>수동태는 1~5형식과 별개로 지정해요. by + 행위자는 일반적으로 생략 가능한 수식어예요.<br>주격보어는 보어로, 목적격 보어는 목적보어로 표시해요. 투명인간과 수식어는 기존대로 구분해요.</p></details></div>';}
function grammarPreview(){const f=$('#entry-form');if(!f||!$('#grammar-preview'))return;const d=Object.fromEntries(new FormData(f));const parts=grammarParts({...d,type});$('#grammar-preview').innerHTML=parts.length?grammarChips(parts):'';const form=grammarForm(d.grammar),voice=grammarVoice(d.grammar);for(const b of f.querySelectorAll('[data-grammar-form], [data-grammar-voice]')){const selected=b.dataset.grammarForm!==undefined?b.dataset.grammarForm===form:(b.dataset.grammarVoice==='unset'?'':b.dataset.grammarVoice)===voice;b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));}}
function grammarQueue(){return entries(type).filter(x=>(scope==='all'||!x.done)&&grammarParts(x).length);}

function verbOptions(value){
 const normalized=normalizeVerb(value);
 return '<option value="">선택 안 함</option>'+Object.keys(verbLabels).map(k=>'<option value="'+k+'" '+(normalized===k?'selected':'')+'>'+verbFull[k]+' ('+verbLabels[k]+')</option>').join('');
}
/* Pronunciation is derived from local static ipa-dict US/UK data.
   Existing manually saved pronunciation always takes precedence. */
const ipaMaps=new Map(),ipaLoads=new Map(),ipaFailures=new Set();
function ipaRegion(){return data.settings.lang==='en-GB'?'en_UK':'en_US';}
function ipaKey(s){return String(s||'').normalize('NFC').trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g,' ');}
function ipaParse(raw){const result=new Map();for(const line of raw.split(/\r?\n/)){const i=line.indexOf('\t');if(i<1)continue;const key=ipaKey(line.slice(0,i)),value=line.slice(i+1).trim();if(key&&value&&!result.has(key))result.set(key,value);}return result;}
function ipaText(x){if(String(x?.pron||'').trim())return String(x.pron).trim();if(x?.type!=='word')return '';return ipaMaps.get(ipaRegion())?.get(ipaKey(x.en))||'';}
function ipaVisible(){return data.settings.showIpa!==false;}
function ipaLabel(x,compact=true){
 if(!ipaVisible()||x.type!=='word')return '';
 const value=ipaText(x);if(!value)return '';
 return '<span class="ipa-pron '+(compact?'ipa-compact':'')+'" title="'+esc(value)+'" aria-label="발음기호 '+esc(value)+'">'+esc(value)+'</span>';
}
function ipaWordCell(x){return '<div class="ipa-word-block"><div class="ipa-word-line">'+anchor(x.en)+verbTag(x)+'</div>'+ipaLabel(x)+'</div>'+speakerButton(x);}
function ipaLoad(region=ipaRegion(),retry=false){
 if(ipaMaps.has(region))return Promise.resolve(ipaMaps.get(region));
 if(ipaLoads.has(region))return ipaLoads.get(region);
 if(ipaFailures.has(region)&&!retry)return Promise.resolve(null);
 ipaFailures.delete(region);
 const p=fetch('ipa/'+region+'.txt',{cache:'force-cache'}).then(r=>{if(!r.ok)throw Error('IPA data '+r.status);return r.text();}).then(raw=>{
   const dict=ipaParse(raw);if(dict.size<1000)throw Error('IPA dictionary missing');
   ipaMaps.set(region,dict);return dict;
 }).catch(()=>{ipaFailures.add(region);return null;}).finally(()=>ipaLoads.delete(region));
 ipaLoads.set(region,p);return p;
}
function ipaEnsure(){
 if(!ipaVisible()||(page==='book'&&type!=='word')||!['book','search'].includes(page))return;
 const region=ipaRegion();if(ipaMaps.has(region)||ipaLoads.has(region)||ipaFailures.has(region))return;
 ipaLoad(region).then(dict=>{if(!dict||region!==ipaRegion()||!ipaVisible())return;if(page==='book'&&type==='word')renderBook();else if(page==='search')renderResults();});
}
async function ipaFillForm(){
 if(type!=='word'||!$('#en')||!$('#pron'))return;
 const word=$('#en').value.trim(),field=$('#pron'),original=field.value,epoch=cloudEpoch,region=ipaRegion();
 if(!word){toast('먼저 영어 단어를 입력해 주세요.');return;}
 if(original.trim()&&!confirm('입력된 발음기호를 사전 값으로 바꿀까요?'))return;
 toast('발음기호를 찾는 중…');
 const dict=await ipaLoad(region,true);
 if(epoch!==cloudEpoch||page!=='add'||$('#pron')!==field||$('#en')?.value.trim()!==word||field.value!==original||region!==ipaRegion())return;
 const value=dict?.get(ipaKey(word));if(value){field.value=value;toast('발음기호를 찾았어요. 저장하면 직접 입력값으로 유지돼요.');}
 else toast(dict?'사전에 없는 표현이에요. 직접 입력해 주세요.':'발음사전 파일을 불러오지 못했어요. 다시 시도해 주세요.');
}
function ipaSetting(){
 return '<div class="settings-row"><div><h2>발음기호 표시</h2><p>단어 바로 아래 · 영어 음성 지역에 맞춰 자동 검색</p></div><label class="line-check"><input type="checkbox" id="show-ipa" '+(ipaVisible()?'checked':'')+'> 표시</label></div><p class="tiny ipa-source">발음사전: <a href="https://github.com/open-dict-data/ipa-dict" target="_blank" rel="noopener noreferrer">IPA Dictionary</a> · 미국식/영국식 · <a href="ipa/NOTICE.txt" target="_blank" rel="noopener noreferrer">출처 및 라이선스</a>. 직접 저장한 발음기호는 우선 표시해요.</p>';
}
function ipaStyles(){
 const s=document.createElement('style');s.textContent='.book-grid .book-cell:first-child .ipa-word-block{flex:1 1 0;min-width:0;display:flex;flex-direction:column;gap:3px;align-items:flex-start;overflow:hidden;padding-block:2px}.ipa-word-line{display:flex;align-items:center;gap:3px;min-width:0;max-width:100%;width:100%}.book-grid .ipa-word-line>a{flex:0 1 auto;min-width:0;max-width:100%;line-height:1.25}.ipa-word-line .pos-badges{flex:none}.ipa-pron{display:block;font-family:Pretendard,"Noto Sans",Arial,sans-serif;font-size:.75rem;font-weight:400;line-height:1.35;color:#5f6860;white-space:normal;overflow-wrap:anywhere;word-break:normal;max-width:100%}.ipa-compact{font-size:.70rem;letter-spacing:0}.book-grid .book-cell:first-child .speaker-button{margin-left:1px;flex:none}.ipa-source{margin:0 0 14px;color:#59665b}.ipa-source a{text-decoration:underline}.ipa-form-tools{display:flex;align-items:center;justify-content:flex-start;gap:8px;margin-top:6px}.ipa-form-tools button{font-size:.78rem;padding:7px 10px;min-height:34px}.ipa-form-tools .tiny{margin:0;line-height:1.3}.book-grid .book-cell:first-child{align-items:center}';document.head.append(s);
}

function verbTag(x){return posBadges(x);}
function verbField(x){return type==='word'?'<div class="field"><label for="posOverride">품사 · 동사 구분</label><select id="posOverride" name="posOverride">'+posOptions(x)+'</select><p id="pos-hint" class="tiny">'+esc(posHint(x))+'</p></div>':'';}
function exampleFields(x){
 if(type!=='word')return grammarInput(x);
 return '<div class="field"><label for="exampleEn">예문 (선택)</label><textarea id="exampleEn" name="exampleEn" rows="2" placeholder="이 단어를 사용한 영어 문장">'+esc(x?.exampleEn)+'</textarea></div><div class="field"><label for="exampleKo">예문 해석 (선택)</label><textarea id="exampleKo" name="exampleKo" rows="2" placeholder="예문의 한국어 뜻">'+esc(x?.exampleKo)+'</textarea></div>'+grammarInput(x);
}
function exampleDetails(x){
 if(x.type==='sentence')return grammarPanel(x,true);
 if(!(x.exampleEn||x.exampleKo||x.grammar))return '';
 return '<details class="word-example"><summary>예문 · 분석</summary>'+(x.exampleEn?'<p class="example-english">'+esc(x.exampleEn)+'</p><button type="button" class="quiet example-listen" data-speak-example="'+esc(x.id)+'">발음 듣기</button>':'')+(x.exampleKo?'<p class="example-korean">'+esc(x.exampleKo)+'</p>':'')+grammarPanel(x)+'</details>';
}
function installExampleStyles(){
 const style=document.createElement('style');
 style.textContent=`
 .book-grid .book-row{grid-template-columns:repeat(2,minmax(0,1fr))}
 .book-grid .book-cell:not(.head){gap:4px;padding-inline:5px}
 .book-grid .book-cell:first-child a{font-size:.92rem;white-space:nowrap;word-break:normal;overflow-wrap:normal;overflow-x:auto;scrollbar-width:none}
 .book-grid .book-cell:first-child a::-webkit-scrollbar{display:none}
 .verb-tag{display:inline-flex;flex:none;align-items:center;justify-content:center;font-family:Pretendard,system-ui,sans-serif;font-size:.62rem;line-height:1.15;padding:2px 3px;border-radius:3px;background:#e5edda;color:#465638;vertical-align:middle;white-space:nowrap;font-weight:600;margin-left:2px}.book-grid .verb-tag{margin-left:0}.book-grid .book-cell:first-child:has(.verb-tag){gap:3px}.item-main h3 .verb-tag{margin-left:6px}
 .pos-badges{display:inline-flex;gap:2px;flex:none;align-items:center;max-width:55px;overflow-x:auto;scrollbar-width:none}
 .verb-tag{font-size:.65rem;font-weight:500;line-height:1.25;padding:3px 4px;border-radius:6px;color:#263229;background:#eee;flex:none}
 .pos-i,.role-0{background:#e2ecda;color:#28392a}.pos-t{background:#dce7f8;color:#28384c}.pos-b{background:#eee2f3;color:#403049}.pos-v{background:#e4e9e7}.pos-n,.pos-d{background:#efefef;color:#343434}.pos-a{background:#f7edd7;color:#54452b}.pos-p,.pos-c,.pos-r{background:#e7edf1}
 .book-grid .book-cell:first-child{gap:3px}.book-grid .book-cell:first-child a{min-width:0;flex:0 1 auto}.book-grid .speaker-button{margin-left:auto}
 .grammar-panel{border:1px solid #d9ded6;border-radius:9px;padding:10px;margin:10px 0;font-family:Pretendard,system-ui,sans-serif;min-width:0}
 .grammar-panel summary,.grammar-raw summary{cursor:pointer;font-size:.84rem;color:#3d5140;min-height:24px}
 .grammar-chips{display:flex;flex-wrap:wrap;gap:5px;margin:9px 0}
 .grammar-chip{display:inline-flex;flex-direction:column;align-items:center;gap:3px;padding:7px 9px;border-radius:7px;max-width:100%;overflow-wrap:anywhere}
 .grammar-chip b{font-size:.9rem;font-weight:600}.grammar-chip small{font-size:.7rem}.role-0{background:#dce9fc;color:#244b8a}.role-1{background:#fbe3e4;color:#963d3e}.role-2{background:#dceedd;color:#306547}.role-3{background:#eee3f7;color:#724b94}.role-4{background:#f8ecd4;color:#95641f}.role-5{background:#f3f4f4;color:#62696e;border:1.5px dashed #858b90}
 .role-6,.structure-chip.role-6{background:#e4f3e9;color:#2b6948;border:1px solid #9bc5a8}.role-7,.structure-chip.role-7{background:#cde9d5;color:#235439;border:1px solid #83b694}.role-8,.structure-chip.role-8{background:#eee3f7;color:#724b94;border:1px solid #b9a3d4}.grammar-guide{margin:8px 0;font-size:.78rem;color:#53604f;line-height:1.6}.grammar-guide summary{cursor:pointer}.grammar-guide p{margin:6px 0}.grammar-legend{display:flex;gap:4px;flex-wrap:wrap;margin:8px 0}.grammar-legend span,.grammar-form{padding:3px 5px;border-radius:4px;font-size:.7rem}
 .grammar-voice-picker,.book-voice-filter{display:flex;align-items:center;gap:5px;margin:7px 0;flex-wrap:wrap}.grammar-voice-picker small{font-size:.73rem;color:#687262;margin-right:4px}.grammar-voice-picker button,.book-voice-filter button{min-height:34px;padding:6px 10px;border:1px solid #cbd3c6;border-radius:6px;background:#f8faf6;color:#43533d;font-size:.76rem}.grammar-voice-picker button.selected,.book-voice-filter button.selected{background:#526746;color:white;border-color:#526746}.book-voice-filter{margin:0 0 12px}
 .grammar-form-picker{display:flex;gap:4px;flex-wrap:wrap;margin:7px 0}.grammar-form-picker button{flex:1;min-width:42px;min-height:36px;padding:6px 3px;border:1px solid #cbd3c6;border-radius:6px;font-size:.75rem;background:#f8faf6;color:#43533d}.grammar-form-picker button.selected{background:#526746;color:white;border-color:#526746}.grammar-sv-toggle{font-size:.76rem;border:1px solid #cbd3c6;background:#f8faf6;color:#43533d;border-radius:6px;padding:7px 9px;margin:6px 0;min-height:36px}.grammar-full[hidden],.grammar-sv[hidden]{display:none!important}.verb-quiz-target{font-family:Lora,Georgia,serif;font-weight:600;font-size:1.3rem;overflow-wrap:anywhere;padding:10px 0}.verb-quiz-choices button{min-height:44px;white-space:normal}.verb-quiz-choices{grid-template-columns:repeat(auto-fit,minmax(80px,1fr))}.verb-quiz-choices button.selected{outline:2px solid #789669;outline-offset:1px}.verb-quiz-choices button.correct{border:2px solid #548259}.verb-quiz-choices button.wrong{border:2px solid #bf5959}.verb-quiz-choices button:disabled{opacity:1}
 .calendar-tabs{margin-bottom:14px}.stats-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:14px 0 10px}.stats-head h2,.stats-card h2{font-size:1rem;margin:0;font-weight:650}.stats-range{display:flex;border:1px solid #d4dbcf;border-radius:7px;padding:2px;background:#f5f7f3;flex:none}.stats-range button{border:0;padding:6px 9px;border-radius:5px;background:none;font-size:.76rem;color:#4d5948;min-height:32px}.stats-range button.selected{background:#526746;color:#fff}.stats-card{background:#fff;border:1px solid #d9ded6;border-radius:11px;padding:14px;margin:12px 0}.stats-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;text-align:center}.stats-summary small{display:block;font-size:.73rem;color:#697264;margin-bottom:5px}.stats-summary strong{font-size:1.35rem;font-weight:650;color:#34442e;font-variant-numeric:tabular-nums}.stats-note{font-size:.75rem;line-height:1.5;color:#697264;margin:9px 0}.stats-card .tiny{font-size:.74rem;line-height:1.5;color:#697264;margin:7px 0}.stats-top-row{display:flex;justify-content:space-between;align-items:center;gap:8px;border-top:1px solid #e5e9e1;padding:10px 0}.stats-top-row:first-of-type{margin-top:7px}.stats-top-row b{font-size:.85rem;font-weight:600}.stats-top-row small{display:block;color:#71796c;font-size:.72rem;margin-top:3px}.stats-review{flex:none;font-size:.74rem;color:#46603d;background:#f5f8f1;border:1px solid #d5dfce;border-radius:6px;padding:6px 8px;min-height:34px}.stats-row{padding:10px 0;border-bottom:1px solid #e5e9e1}.stats-row:last-child{border-bottom:0;padding-bottom:0}.stats-row-head,.stats-row-foot{display:flex;align-items:center;justify-content:space-between;gap:6px}.stats-name{font-size:.79rem;font-weight:600;display:inline-block;padding:3px 6px;border-radius:4px}.stats-percent{font-size:.85rem;font-weight:650;color:#34442e;font-variant-numeric:tabular-nums}.stats-meter{height:6px;background:#e9ede5;border-radius:5px;overflow:hidden;margin:8px 0}.stats-meter i{display:block;height:100%;background:#89a678;border-radius:5px}.stats-row-foot{font-size:.73rem;color:#697264;min-height:22px}.stats-row-foot b{color:#99544f;font-weight:600}.stats-remaining{font-size:.88rem;color:#526746;margin-left:4px}.stats-empty{text-align:center}.stats-empty img{width:44px;height:44px;object-fit:contain;margin-bottom:6px}.stats-empty p{font-size:.81rem;line-height:1.6;color:#697264}
 .structure-card{padding:14px;background:#fff;border:1px solid #d9ded6;border-radius:12px;margin-top:12px;min-width:0}.structure-meaning{font-size:.95rem;line-height:1.6;margin:0 0 14px}.structure-card .tiny{font-size:.8rem;line-height:1.5}.structure-chip{border:1px solid #d4d8d3;background:#f8f9f7;color:#343b32;min-height:54px;cursor:pointer}.structure-chip:disabled{opacity:1;cursor:default}.structure-chip.focus{outline:2px solid #829670;outline-offset:1px}.structure-chip.incorrect{box-shadow:0 0 0 2px #bf5959 inset}.structure-chip.role-0{background:#dce9fc;color:#244b8a}.structure-chip.role-1{background:#fbe3e4;color:#963d3e}.structure-chip.role-2{background:#dceedd;color:#306547}.structure-chip.role-3{background:#eee3f7;color:#724b94}.structure-chip.role-4{background:#f8ecd4;color:#95641f}.structure-chip.role-5{background:#f3f4f4;color:#62696e;border:1.5px dashed #858b90}.structure-roles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:14px 0}.structure-roles button{padding:10px 3px;min-height:44px;border-radius:8px;border:1px solid #d9ded6;font-size:.83rem;font-weight:600}.structure-roles button.role-5{border:1.5px dashed #858b90}.structure-token{padding:9px 11px;font-size:.95rem;border:1px solid #cbd3c6;background:#f8faf6;border-radius:8px;min-height:44px;overflow-wrap:anywhere;max-width:100%}.structure-arranged{border:1.5px dashed #9da994;border-radius:8px;min-height:90px;display:flex;flex-wrap:wrap;align-content:flex-start;gap:5px;padding:9px;margin:12px 0}.structure-answer{font-size:.95rem;line-height:1.6;overflow-wrap:anywhere}.structure-review{display:block;width:100%;text-align:right;padding:7px 12px;background:none;color:#476147;border:0;font-size:.78rem;min-height:38px}.mode-wrap{min-width:0}.mode-wrap .mode{width:100%}.structure-card .control:disabled{opacity:.5;cursor:default}
 .grammar-raw p{white-space:pre-wrap;overflow-wrap:anywhere;font-size:.8rem;margin:5px 0}.grammar-question{padding:15px;background:#fff;border:1px solid #d9ded6;border-radius:10px;margin:12px 0}.grammar-target{font-size:1.3rem;font-weight:600;padding:12px 0}
 .book-grid .speaker-button{width:34px;flex-basis:34px}
 .book-grid input{margin:0}
 .book-grid .book-cell.ko:has(.word-example){display:block;align-content:center}
 .word-example{margin-top:6px;min-width:0;font-size:.82rem}
 .word-example summary{cursor:pointer;color:#526336;font-size:.8rem;min-height:25px;line-height:1.8}
 .word-example p{margin:5px 0;overflow-wrap:anywhere;white-space:normal;line-height:1.45}
 .word-example .example-english{font-family:var(--sentence);font-size:.9rem}
 .word-example .example-korean{font-size:.8rem;color:#535b52}
 .word-example .grammar-note{margin-top:9px;border-top:1px solid #d4dacd;padding-top:7px;background:#f6f8f2;border-radius:5px;padding-inline:5px}.word-example .grammar-note strong{font-size:.78rem;color:#45563e}.word-example .grammar-note p{white-space:pre-wrap;font-family:inherit;font-size:.82rem;line-height:1.5}.batch-extra{border:1px solid #d3dbe3;border-radius:6px;padding:8px}.batch-extra summary{font-size:.85rem;color:#40536a;cursor:pointer;padding:4px 0}.batch-extra .batch-label{margin-top:8px}
 .word-example .example-listen{padding:4px 0;font-size:.78rem;color:#526336;min-height:30px}
 `;document.head.append(style);
 window.addEventListener('resize',fitNotebookWords,{passive:true});
 if(document.fonts?.ready)document.fonts.ready.then(fitNotebookWords);
}
function fitNotebookWords(){
 for(const link of main.querySelectorAll('.book-grid .book-cell:first-child a')){
  link.style.fontSize='';
  if(!link.clientWidth)continue;
  const base=parseFloat(getComputedStyle(link).fontSize), floor=Math.min(base,12.5);
  let size=base;
  while(link.scrollWidth>link.clientWidth+1&&size>floor){
   size=Math.max(floor,size-.5);link.style.fontSize=size+'px';
  }
 }
}
function bookEntries(){return type==='sentence'&&bookVoice==='passive'?entries().filter(x=>grammarVoice(x.grammar)==='수동태'):entries();}
function renderBook(){let all=bookEntries(),size=type==='word'?8:1,total=Math.max(1,Math.ceil(all.length/size));bookPage=Math.max(0,Math.min(bookPage,total-1));let list=all.slice(bookPage*size,(bookPage+1)*size);
let text=heading('나의 암기장',type==='word'?'영단어를 차곡차곡':'하루 한 문장씩','<button class="control" data-nav="add">+ 등록</button>')+tabs()+(type==='sentence'?'<div class="book-voice-filter" role="group" aria-label="문장 분류"><button data-book-voice="all" aria-pressed="'+(bookVoice==='all')+'" class="'+(bookVoice==='all'?'selected':'')+'">전체</button><button data-book-voice="passive" aria-pressed="'+(bookVoice==='passive')+'" class="'+(bookVoice==='passive'?'selected':'')+'">수동태</button></div>':'')+controls()+'<div class="note"><div class="rings" aria-hidden="true">'+Array(8).fill('<i></i>').join('')+'</div><div class="note-label"><span>'+(type==='word'?'Word Note':'Sentence Note')+'</span><small>'+all.filter(x=>x.done).length+' / '+all.length+' 암기</small></div>';
if(!list.length)text+='<div class="empty">'+image('book')+'<p>'+(type==='sentence'&&bookVoice==='passive'?'수동태로 지정한 문장이 없어요.':'아직 기록한 표현이 없어요.')+'</p><button class="control primary" data-nav="add">표현 등록</button></div>';
else if(type==='word'){text+='<div class="book-grid"><div class="book-row"><div class="book-cell head">ENGLISH</div><div class="book-cell head">MEANING</div></div>'+list.map(x=>'<div class="book-row"><div class="book-cell '+(x.done?'done':'')+'" '+(cover.left?'inert aria-hidden="true"':'')+'><input type="checkbox" data-done="'+x.id+'" '+(x.done?'checked':'')+' aria-label="'+esc(x.en)+' 암기 완료">'+ipaWordCell(x)+'</div><div class="book-cell ko" '+(cover.right?'inert aria-hidden="true"':'')+'>'+esc(x.ko)+(!cover.left&&!cover.right?exampleDetails(x):'')+'</div></div>').join('')+(cover.left?flap('left','English'):'')+(cover.right?flap('right','Meaning'):'')+'</div>';}
else{let x=list[0];text+='<div class="sentence-part"><div '+(cover.left?'inert aria-hidden="true"':'')+'><small>ENGLISH</small><p>'+sentenceLinks(x.en)+'</p><div class="sentence-speaker">'+speakerButton(x)+'</div></div>'+(cover.left?flap('left','English'):'')+'</div><div class="sentence-part"><div '+(cover.right?'inert aria-hidden="true"':'')+'><small>MEANING</small><p class="ko-line">'+esc(x.ko)+'</p></div>'+(cover.right?flap('right','Meaning'):'')+'</div>'+(!cover.left?grammarPanel(x,true):'')+(x.memo?'<div class="sentence-memo">'+esc(x.memo)+'</div>':'')+(x.photo?'<img class="quiz-photo" alt="첨부 이미지" src="'+esc(x.photo)+'">':'')+'<div class="row spread"><label class="line-check"><input type="checkbox" data-done="'+x.id+'" '+(x.done?'checked':'')+'> 암기 완료</label><button class="quiet" data-edit="'+x.id+'">수정</button></div>';}
text+='<div class="book-foot"><button data-pg="-1" aria-label="이전 페이지" '+(bookPage===0?'disabled':'')+'>‹</button><span>'+String(bookPage+1).padStart(2,'0')+' / '+String(total).padStart(2,'0')+'</span><button data-pg="1" aria-label="다음 페이지" '+(bookPage===total-1?'disabled':'')+'>›</button></div></div>';
if(all.some(x=>x.sample))text+='<p class="subtext" style="margin:14px 0 0">예시 표현이 포함되어 있어요. 설정에서 지울 수 있어요.</p>';
text+='<p class="subtext" style="margin-top:12px">영어를 누르면 네이버 영어사전이 열려요.</p>';
main.innerHTML=text;
fitNotebookWords();ipaEnsure();
}
function renderDirectAdd(){let x=editId?find(editId):null;main.innerHTML=heading(x?'표현 수정':'새로운 표현','')+(x?'':addModeTabs())+'<div class="form-intro">'+image('add')+'<p>'+(x?'기록을 다시 정리해요.':'오늘 배운 영어를 기록해요.')+'</p></div>'+tabs()+'<form id="entry-form" class="form"><div class="field"><label for="en">영어</label><textarea id="en" name="en" rows="'+(type==='word'?1:3)+'" placeholder="'+(type==='word'?'영단어 또는 숙어':'영어 문장')+'" required>'+esc(x?.en)+'</textarea><a id="lookup" class="lookup" href="'+dict(x?.en||'')+'" target="_blank" rel="noopener noreferrer">네이버 영어사전 검색</a></div><div class="field"><label for="ko">한국어 뜻</label><textarea id="ko" name="ko" rows="2" placeholder="뜻 또는 해석" required>'+esc(x?.ko)+'</textarea></div>'+verbField(x)+exampleFields(x)+'<div class="field"><label for="pron">발음 <span class="optional">(선택)</span></label><input id="pron" name="pron" placeholder="발음기호 또는 읽는 법" value="'+esc(x?.pron)+'">'+(type==='word'?'<div class="ipa-form-tools"><button class="control" type="button" data-ipa-fill>사전 발음기호 찾기</button><span class="tiny">비워 두면 자동 표시</span></div>':'')+'</div><div class="field"><label for="memo">메모 <span class="optional">(선택)</span></label><textarea id="memo" name="memo" rows="2" placeholder="예문, 문법, 헷갈리는 표현">'+esc(x?.memo)+'</textarea></div><div class="field"><label for="photo">사진 <span class="optional">(선택)</span></label><div class="attach"><input type="file" id="photo" accept="image/*"></div><div id="photo-preview">'+((photo||x?.photo)?'<img class="attached" src="'+esc(photo||x.photo)+'" alt="첨부 사진"><button type="button" class="quiet" data-photo-remove>사진 삭제</button>':'')+'</div></div><button class="control primary wide" type="submit">'+(x?'수정 저장':'수첩에 기록하기')+'</button>'+(x?'<button type="button" class="control danger" data-delete="'+x.id+'">표현 삭제</button>':'')+'</form>';}
let addMode='direct',directDraft={},batchRows=[],bulkText='',ocrText='',ocrImage='',ocrStatus='',ocrBusy=false,ocrGeneration=0,ocrLoad=null;
let splitMode='lines';
const MAX_BATCH=200;
function resetRegistration(){
  addMode='direct';directDraft={};batchRows=[];bulkText='';ocrText='';ocrStatus='';ocrBusy=false;ocrGeneration++;
  if(ocrImage)URL.revokeObjectURL(ocrImage);ocrImage='';splitMode=type==='sentence'?'sentences':'lines';
}
function addModeTabs(){return '<div class="register-modes" role="group" aria-label="등록 방식">'+[['direct','직접 입력'],['ocr','사진 인식'],['bulk','일괄 등록']].map(([k,label])=>'<button type="button" data-add-mode="'+k+'" aria-pressed="'+(k===addMode)+'" class="'+(k===addMode?'active':'')+'">'+label+'</button>').join('')+'</div>';}
function rememberDirect(){const f=$('#entry-form');if(f&&!editId)directDraft=Object.fromEntries(new FormData(f));}
function setAddMode(m){if(!['direct','ocr','bulk'].includes(m)||m===addMode)return;if(addMode==='direct')rememberDirect();addMode=m;batchRows=[];splitMode=m==='ocr'?(type==='sentence'?'sentencecards':'cards'):'lines';renderAdd();}
function renderAdd(){if(editId||addMode==='direct'){renderDirectAdd();if(!editId)for(const k of ['en','ko','pron','memo','exampleEn','exampleKo','grammar','posOverride'])if($('#'+k))$('#'+k).value=directDraft[k]??'';if($('#lookup')&&$('#en'))$('#lookup').href=dict($('#en').value);if($('#posOverride')&&!$('#posOverride').value)$('#posOverride').value='auto';if($('#pos-hint'))$('#pos-hint').textContent=posHint({en:$('#en').value,ko:$('#ko').value,posOverride:$('#posOverride').value});grammarPreview();return;}renderBatchAdd();}
function renderBatchAdd(){
  const o=addMode==='ocr',text=o?ocrText:bulkText;
  let html=heading(o?'사진으로 등록':'일괄 등록','')+addModeTabs()+tabs();
  html+='<div class="batch-intro">'+image(o?'search':'book')+'<p>'+(o?'영어·한국어를 인식하고 단어장 카드의 뜻, 예문, 해석, 문장 구조 분석을 나눠요.':'영어와 뜻을 여러 줄 입력하거나 CSV 파일을 불러오세요.')+'</p></div>';
  if(o)html+='<div class="batch-panel"><div class="batch-photo-actions"><label class="control">사진 촬영<input type="file" id="ocr-camera" accept="image/*" capture="environment" '+(ocrBusy?'disabled':'')+'></label><label class="control">사진 선택<input type="file" id="ocr-gallery" accept="image/*" '+(ocrBusy?'disabled':'')+'></label></div>'+(ocrImage?'<img class="ocr-preview" alt="인식할 원본 사진" src="'+esc(ocrImage)+'">':'')+'<p id="ocr-status" class="tiny" role="status" aria-live="polite">'+esc(ocrStatus||'올려준 예시처럼 단어와 뜻이 순서대로 있는 선명한 캡처에 가장 잘 맞아요. 처음에는 인식 데이터를 내려받아요.')+'</p></div>';
  else html+='<div class="batch-file"><label class="control">CSV · 텍스트 파일 불러오기<input type="file" id="batch-file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"></label><p class="tiny">엑셀에서 복사한 영어 / 한국어 두 열도 붙여넣을 수 있어요.</p></div>';
  html+='<div class="field batch-source"><label for="batch-source">'+(o?'인식된 원문 (영어·한국어, 수정 가능)':'영어 및 한국어 뜻')+'</label><textarea id="batch-source" rows="6" maxlength="50000" placeholder="'+esc(o?'사진을 선택하면 인식된 텍스트가 여기에 표시돼요.':'passionate — 열정적인\nconfident — 자신감 있는\ncreative — 창의적인')+'">'+esc(text)+'</textarea><label for="batch-split">분리 방식</label><select id="batch-split"><option value="cards" '+(splitMode==='cards'?'selected':'')+'>단어장 캡처 (뜻·예문·문장 분석)</option><option value="sentencecards" '+(splitMode==='sentencecards'?'selected':'')+'>문장 분석 캡처 (한국어·영어 성분)</option><option value="lines" '+(splitMode==='lines'?'selected':'')+'>한 줄에 하나씩</option><option value="sentences" '+(splitMode==='sentences'?'selected':'')+'>문장 부호 기준 (영어 문단)</option></select><button type="button" class="control primary wide" data-batch-preview '+(ocrBusy&&o?'disabled':'')+'>등록할 표현 확인</button><button type="button" class="control wide" data-batch-add '+(ocrBusy&&o?'disabled':'')+'>누락된 표현 직접 추가</button></div><div id="batch-review"></div>';
  main.innerHTML=html;
  renderBatchReview();
}
function parseDelimited(s,sep){
  const rows=[];let row=[],cell='',quoted=false;
  s=String(s).replace(/^\uFEFF/,'');
  for(let i=0;i<s.length;i++){let c=s[i];
    if(quoted){if(c==='"'&&s[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}
    else if(c==='"'&&cell==='')quoted=true;
    else if(c===sep){row.push(cell);cell='';}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}
    else cell+=c;
  }
  row.push(cell);if(row.some(v=>v.trim()))rows.push(row);return rows;
}
function normalizeBatchType(s,fallback){const x=String(s||'').trim().toLowerCase();return /^(sentence|문장)$/.test(x)?'sentence':/^(word|단어)$/.test(x)?'word':fallback;}
function makeBatchRow(en,ko='',t=type,pron='',memo=''){return {en:String(en||'').trim(),ko:String(ko||'').trim(),type:normalizeBatchType(t,type),pron:String(pron||'').trim(),memo:String(memo||'').trim(),selected:true};}
function parseTable(rows){
  if(!rows.length)return [];
  const k=rows[0].map(x=>x.trim().toLowerCase());
  const enIdx=k.findIndex(x=>['영어','영단어','english','en','word','sentence','문장'].includes(x)),koIdx=k.findIndex(x=>['뜻','한국어','한국어 뜻','korean','ko','meaning','translation','해석'].includes(x));
  if(enIdx>=0&&koIdx>=0){
    const tIdx=k.findIndex(x=>['종류','type'].includes(x)),pIdx=k.findIndex(x=>['발음','pron','pronunciation'].includes(x)),mIdx=k.findIndex(x=>['메모','memo','note'].includes(x));
    const eIdx=k.findIndex(x=>['예문','example','exampleen'].includes(x)),ekIdx=k.findIndex(x=>['예문 해석','exampleko','example translation'].includes(x)),gIdx=k.findIndex(x=>['문장 구조 분석','문장분석','grammar'].includes(x)),posIdx=k.findIndex(x=>['품사 설정','posoverride'].includes(x)),vIdx=k.findIndex(x=>['동사 구분','동사구분','verbtype','verb type'].includes(x));
    return rows.slice(1).map(r=>({...makeBatchRow(r[enIdx],r[koIdx],r[tIdx],r[pIdx],r[mIdx]),exampleEn:String(r[eIdx]||'').trim(),exampleKo:String(r[ekIdx]||'').trim(),grammar:String(r[gIdx]||'').trim(),...(posIdx>=0?{posOverride:normalizePos(r[posIdx])}:{}),verbType:normalizeVerb(r[vIdx])||verbTypeFromText(r[vIdx])})).filter(r=>r.en);
  }
  return rows.map(r=>makeBatchRow(r[0],r[1]||'',type,r[2]||'',r[3]||'')).filter(r=>r.en);
}

/* Recognize the repeated vocabulary-card layout. No meanings or grammar are generated. */
function parseScreenshotCards(source){
 const lines=String(source||'').replace(/\r/g,'').split('\n').map(s=>s.trim()).filter(Boolean);
 const hangul=s=>/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(s);
 const compact=s=>s.replace(/\s+/g,'');
 const grammarHeader=s=>/문장구조분석|문장구조|교재식분석/.test(compact(s));
 const grammarRole=s=>{const v=normalizeTransparentRoles(s).trim(),role='(?:'+GRAMMAR_ROLE_RE+'|전치사(?:구)?|부사(?:구|절)?|형식)';return new RegExp('^'+role+'(?:[\\s,·+]+'+role+')*$').test(v)||!!grammarForm(v);};
 const clean=s=>s.replace(/^[★☆●•○◉♦|]+[\s]*/,'').replace(/[\s★☆●•○◉♦]+$/,'').trim();
 const unquote=s=>s.replace(/^[\s"'“‘]+|[\s"'”’]+$/g,'').trim();
 const quotedExample=s=>s.match(/^[\s“"]*?[“"]\s*([^”"]+)[”"]/u)?.[1]?.trim()||s.match(/^\s*‘([^’]+)’/u)?.[1]?.trim()||'';
 const title=s=>{
   const m=clean(s).match(/^([A-Za-z][A-Za-z'’\-]*(?:\s+[A-Za-z][A-Za-z'’\-]*){0,5})\s+(?:Hard|Medium|Easy|Difficult|Normal)\b/i);
   if(m)return m[1].trim();
   return '';
 };
 const plainTitle=s=>/^[a-zA-Z][a-zA-Z'’\-]*(?:\s+[a-zA-Z][a-zA-Z'’\-]*){0,5}$/.test(clean(s))&&!/\b(?:Hard|Easy|Medium)\b/i.test(s);
 const englishLine=s=>/[A-Za-z]{2}/.test(s)&&!hangul(s);
 const rows=[];let cur=null,phase='none';
 const push=()=>{if(cur){cur.ko=cur.ko.trim();cur.exampleEn=unquote(cur.exampleEn);cur.exampleKo=cur.exampleKo.trim();cur.grammar=cur.grammar.trim();if(cur.grammar.split('\n').every(grammarHeader))cur.grammar='';rows.push(cur);}cur=null;phase='none';};
 const start=en=>{push();cur={...makeBatchRow(en,'','word'),exampleEn:'',exampleKo:'',grammar:''};phase='meaning';};
 const append=(k,s,sep=' ')=>{cur[k]+=(cur[k]?sep:'')+s;};
 for(let i=0;i<lines.length;i++){
   let raw=lines[i],line=clean(raw),next=lines[i+1]||'';
   if(!line)continue;
   const head=line.replace(/\[?(?:자동사\s*[/·ㆍ,와및 ]+\s*타동사|자\s*[·ㆍ/]?\s*타(?:동사)?|자동사|타동사)\]?/g,'').replace(/\b(?:vi|vt)\.?\b/gi,'').replace(/\s+/g,' ').trim();
   const marked=title(head)||((plainTitle(line)&&/^(?:Hard|Medium|Easy|Difficult|Normal)\b/i.test(next)&&hangul(lines[i+2]||''))?line:'');
   const possiblePlain=plainTitle(line)&&hangul(next)&&!grammarHeader(next)&&!grammarRole(next)&&!/^["“‘']/.test(raw)&&(!cur||phase==='grammar'||phase==='translation');
   if(marked||(possiblePlain&&(!cur||phase!=='grammar'||(/^[a-z]/.test(line)&&line.split(/\s+/).length<=2&&!cur.exampleEn.toLowerCase().includes(line.toLowerCase()))))){
     start(marked||line);cur.verbType=verbTypeFromText(line);if(/^(?:Hard|Medium|Easy|Difficult|Normal)\b/i.test(next)&&!title(line))i++;continue;
   }
   if(!cur)continue;
   if(grammarHeader(line)){phase='grammar';if(!cur.grammar)append('grammar',line,'\n');else if(cur.grammar.split('\n').at(-1)!==line)append('grammar',line,'\n');continue;}
   if(phase==='grammar'){append('grammar',raw,'\n');continue;}
   if(phase==='meaning'){
     const detected=verbTypeFromText(line);if(detected&&!cur.verbType)cur.verbType=detected;
     const q=quotedExample(raw);if(q&&englishLine(q)){append('exampleEn',q);phase='example';continue;}
     if(hangul(line)){append('ko',line);continue;}
     if(englishLine(line)&&cur.ko){append('exampleEn',unquote(line));phase='example';continue;}
     if(englishLine(line)&&!cur.ko&&/^["“‘']/.test(raw)){append('exampleEn',unquote(line));phase='example';continue;}
     continue;
   }
   if(phase==='example'){
     if(hangul(line)){append('exampleKo',line);phase='translation';}
     else if(englishLine(line))append('exampleEn',unquote(line));
     continue;
   }
   if(phase==='translation'){
     if(hangul(line))append('exampleKo',line);
     else if(englishLine(line)){phase='grammar';append('grammar',raw,'\n');}
   }
 }
 push();return rows;
}
/* Korean-first sentence-answer captures. Only reconstruct from explicit, readable
   English/role pairs, in OCR reading order; the user reviews the result. */
function parseSentenceScreenshotCards(source){
 const lines=String(source||'').replace(/\r/g,'').split('\n').map(s=>s.trim()).filter(Boolean);
 const rows=[];let ko='',form='',voice='',parts=[],previous='',answer=false;
 const hangul=s=>/[가-힣]/.test(s);
 const english=s=>/[A-Za-z0-9]/.test(s)&&!hangul(s)&&!/^\W*V\d\W*$/i.test(s);
 function flush(){
   if(ko&&parts.length>=2&&parts.some(p=>p.role==='주어')&&parts.some(p=>p.role==='동사')){
     const en=parts.map(p=>p.phrase).join(' ').replace(/\s+([.,!?;:])/g,'$1');
     const grammar=[form?form+'형식':'',voice?'태: '+voice:'',...parts.map(p=>(p.verbKind||p.role)+': '+p.phrase)].filter(Boolean).join('\n');
     rows.push({...makeBatchRow(en,ko,'sentence'),grammar});
   }
   ko='';form='';voice='';parts=[];previous='';answer=false;
 }
 for(const raw of lines){
   const line=raw.replace(/^[▼▽▲▶▷★☆●•○▪◉♦|]+\s*/,'').trim();
   if(!line)continue;
   const f=grammarForm(line),v=grammarVoice(line);
   if(/\d+\s*주차|^(?:[1-5]\s*형식|V\s*[1-5]\b)/i.test(line)){
     if(parts.length)flush();if(f)form=f;if(v)voice=v;continue;
   }
   if(v&&!previous&&/^(?:태\s*[:：]\s*)?(?:수\s*동(?:\s*태|\s*형)?|능\s*동\s*태)(?:$|\s*[)）+·])/.test(line)){if(parts.length)flush();voice=v;continue;}
   if(/정답\s*보기|문장\s*구조\s*분석/.test(line)){answer=true;previous='';continue;}
   if(/^\d+\s*번\s*틀림$|^(?:주어|동사|목적어|보어|수식어|투명인간)(?:\s*[+·,]\s*(?:주어|동사|목적어|보어|수식어|투명인간))+/.test(line))continue;
   const parsed=grammarLine(line,previous);
   if(parsed&&parsed.role&&english(parsed.phrase)){
     if(ko){parts.push({role:parsed.role,phrase:parsed.phrase.trim(),verbKind:parsed.verbKind});if(parsed.verbKind==='수동태'||parsed.verbKind==='능동태')voice=parsed.verbKind;answer=true;}
     previous='';continue;
   }
   if(canonicalGrammarRole(normalizeTransparentRoles(line))){previous='';continue;}
   if(english(line)){previous=line;continue;}
   if(hangul(line)){
     if(parts.length)flush();
     if(!answer||!ko){ko+=(ko?' ':'')+line;previous='';}
   }
 }
 flush();return rows;
}

function registrationRows(text){
 return splitMode==='sentencecards'?parseSentenceScreenshotCards(text):splitMode==='cards'?parseScreenshotCards(text):parseBatchText(text);
}
function batchExtraFields(r,i){
 if(r.type!=='word')return grammarFormPicker(r.grammar,i)+'<label class="batch-label">문장 구조 분석 (역할: 영어 구 · 간목/직목/목보 가능)<textarea rows="4" data-batch-index="'+i+'" data-batch-field="grammar">'+esc(r.grammar||'')+'</textarea></label>';
 const verb='<label class="batch-label">품사 · 동사 구분<select data-batch-index="'+i+'" data-batch-field="posOverride">'+posOptions(r)+'</select><small data-pos-hint="'+i+'">'+esc(posHint(r))+'</small></label>';
 const field=(k,label,rows)=>'<label class="batch-label">'+label+'<textarea rows="'+rows+'" data-batch-index="'+i+'" data-batch-field="'+k+'" maxlength="12000">'+esc(r[k]||'')+'</textarea></label>';
 return verb+'<details class="batch-extra" '+((r.exampleEn||r.exampleKo||r.grammar)?'open':'')+'><summary>예문 · 해석 · 문장 구조 분석</summary>'+field('exampleEn','예문',2)+field('exampleKo','예문 해석',2)+grammarFormPicker(r.grammar,i)+field('grammar','문장 구조 분석 (사진에서 읽은 원문)',4)+'</details>';
}

function parseBatchText(s,split=splitMode){
  s=String(s||'').replace(/^\uFEFF/,'').trim();if(!s)return [];
  if(s.includes('\t'))return parseTable(parseDelimited(s,'\t'));
  if(/^(?:종류,)?(?:영어|영단어|english|en|word),/i.test(s.replace(/"/g,'')))return parseTable(parseDelimited(s,','));
  if(split==='sentences'&&!/(?:\s[—–|]\s|\t)/.test(s)){
    const joined=s.replace(/\s*\n+\s*/g,' ').trim();
    let sentences;try{sentences=Array.from(new Intl.Segmenter('en',{granularity:'sentence'}).segment(joined),x=>x.segment);}catch{sentences=joined.match(/[^.!?]+(?:[.!?]+(?=\s|$)|$)/g)||[joined];}
    return sentences.map(v=>makeBatchRow(v,'','sentence')).filter(r=>r.en);
  }
  return s.split(/\r?\n/).map(line=>{
    line=line.trim();if(!line)return null;
    const m=line.match(/^(.*?)\s+(?:—|–|\||-|:)\s+(.*)$/)||line.match(/^(.*?)\s*\|\s*(.*)$/);
    return m?makeBatchRow(m[1],m[2]):makeBatchRow(line);
  }).filter(r=>r&&r.en);
}
function batchKey(r){return r.type+'\u0000'+r.en.trim().toLowerCase().replace(/\s+/g,' ')+'\u0000'+r.ko.trim().replace(/\s+/g,' ');}
function batchSummary(){
  const existing=new Set(data.entries.map(batchKey)),seen=new Set();let valid=0,missing=0,dupes=0,selected=0;
  return {rows:batchRows.map(row=>{
    const ready=!!(row.en.trim()&&row.ko.trim()),key=ready?batchKey(row):'',duplicate=ready&&(existing.has(key)||seen.has(key));
    if(row.selected){selected++;if(!ready)missing++;else if(duplicate)dupes++;else{valid++;seen.add(key);}}
    return {ready,duplicate};
  }),get valid(){return valid;},get missing(){return missing;},get dupes(){return dupes;},get selected(){return selected;}};
}
function renderBatchReview(){
  const area=$('#batch-review');if(!area)return;
  if(!batchRows.length){area.innerHTML='';return;}
  area.innerHTML='<div class="batch-list-heading"><h2>등록할 표현 '+batchRows.length+'개</h2><button type="button" class="quiet" data-batch-select="all">전체 선택</button><button type="button" class="quiet" data-batch-select="none">해제</button></div><p class="tiny" id="batch-summary" aria-live="polite"></p><div class="batch-rows">'+batchRows.map((r,i)=>'<div class="batch-row" data-batch-card="'+i+'"><div class="batch-row-top"><label class="line-check"><input type="checkbox" data-batch-index="'+i+'" data-batch-field="selected" '+(r.selected?'checked':'')+'> 선택</label><select data-batch-index="'+i+'" data-batch-field="type" aria-label="'+(i+1)+'번 종류"><option value="word" '+(r.type==='word'?'selected':'')+'>단어</option><option value="sentence" '+(r.type==='sentence'?'selected':'')+'>문장</option></select><a class="lookup" data-batch-dict="'+i+'" href="'+dict(r.en)+'" target="_blank" rel="noopener noreferrer">사전 검색</a></div><label class="batch-label">영어<textarea rows="'+(r.type==='sentence'?2:1)+'" data-batch-index="'+i+'" data-batch-field="en" placeholder="영어" maxlength="5000">'+esc(r.en)+'</textarea></label><label class="batch-label">한국어 뜻<textarea rows="2" data-batch-index="'+i+'" data-batch-field="ko" placeholder="뜻 또는 해석을 입력" maxlength="5000">'+esc(r.ko)+'</textarea></label>'+batchExtraFields(r,i)+'<small class="batch-row-status" id="batch-msg-'+i+'"></small></div>').join('')+'</div><div class="batch-save"><button type="button" class="control primary wide" data-batch-save>등록하기</button></div>';
  refreshBatchStatus();
}
function refreshBatchStatus(){
  const summary=$('#batch-summary'),button=$('[data-batch-save]');if(!summary||!button)return;
  const s=batchSummary();
  summary.textContent='등록 가능 '+s.valid+'개'+(s.missing?' · 필수 입력 '+s.missing+'개':'')+(s.dupes?' · 중복 제외 '+s.dupes+'개':'');
  batchRows.forEach((r,i)=>{const msg=$('#batch-msg-'+i),info=s.rows[i];if(msg)msg.textContent=!r.selected?'등록 제외':info.duplicate?'이미 있는 표현 · 건너뜀':!info.ready?'영어와 뜻을 입력해 주세요.':'';const link=$('[data-batch-dict="'+i+'"]');if(link)link.href=dict(r.en);const hint=$('[data-pos-hint="'+i+'"]');if(hint)hint.textContent=posHint(r);});
  button.disabled=!s.valid||!!s.missing;button.textContent=s.valid+'개 일괄 등록';
}
function prepareBatch(rows){if(rows.length>MAX_BATCH){toast('한 번에 최대 '+MAX_BATCH+'개까지 등록할 수 있어요.');rows=rows.slice(0,MAX_BATCH);}batchRows=rows;if(!rows.length)toast('등록할 내용을 입력해 주세요.');renderBatchReview();}
function commitBatch(){
  const s=batchSummary();if(!s.valid||s.missing)return;
  const fresh=batchRows.filter((r,i)=>r.selected&&s.rows[i].ready&&!s.rows[i].duplicate).map(r=>({id:uid(),type:r.type,en:r.en.trim(),ko:r.ko.trim(),pron:r.pron||'',memo:r.memo||'',exampleEn:r.type==='word'?r.exampleEn||'':'',exampleKo:r.type==='word'?r.exampleKo||'':'',grammar:r.grammar||'',posOverride:r.type==='word'?storedPos(r):'auto',verbType:r.type==='word'?normalizeVerb(r.verbType):'',photo:'',date:today(),done:false,sample:false}));
  if(!fresh.length)return;const before=data.entries;data.entries=before.concat(fresh);if(!save()){data.entries=before;return;}
  type=fresh[0].type;bookPage=Math.max(0,Math.ceil(entries().length/(type==='word'?8:1))-1);cover={left:false,right:false};resetRegistration();navigate('book');toast(fresh.length+'개 표현을 등록했어요!');
}
function handleBatchEdit(t){if(!t.dataset.batchField)return false;const i=Number(t.dataset.batchIndex),r=batchRows[i];if(!r)return true;const k=t.dataset.batchField;if(k==='selected')r.selected=t.checked;else if(k==='type'){r.type=normalizeBatchType(t.value,type);if(t.tagName==='SELECT'&&t.type==='select-one'){renderBatchReview();return true;}}else if(k==='posOverride')r.posOverride=normalizePos(t.value);else if(['en','ko','exampleEn','exampleKo','grammar'].includes(k)){r[k]=t.value;if(k==='grammar'){for(const b of t.closest('.batch-row')?.querySelectorAll('[data-grammar-form], [data-grammar-voice]')||[]){const selected=b.dataset.grammarForm!==undefined?b.dataset.grammarForm===grammarForm(r.grammar):(b.dataset.grammarVoice==='unset'?'':b.dataset.grammarVoice)===grammarVoice(r.grammar);b.classList.toggle('selected',selected);b.setAttribute('aria-pressed',String(selected));}}}refreshBatchStatus();return true;}
async function importBatchFile(f){if(!f)return;if(f.size>2*1024*1024){toast('2MB 이하의 CSV 또는 텍스트 파일을 선택해 주세요.');return;}try{const content=await f.text();if(page!=='add'||addMode!=='bulk')return;bulkText=content.slice(0,50000);$('#batch-source').value=bulkText;let rows=/\.csv$/i.test(f.name)?parseTable(parseDelimited(content,',')):/\.tsv$/i.test(f.name)?parseTable(parseDelimited(content,'\t')):parseBatchText(content);prepareBatch(rows);}catch{toast('파일을 읽지 못했어요.');}}
function setOcrStatus(s){ocrStatus=s;if(page==='add'&&addMode==='ocr'&&$('#ocr-status'))$('#ocr-status').textContent=s;}
function getOcrEngine(){
  if(window.Tesseract?.createWorker)return Promise.resolve(window.Tesseract);
  if(ocrLoad)return ocrLoad;
  ocrLoad=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';script.async=true;const timeout=setTimeout(()=>{script.remove();reject(Error('OCR script timeout'));},25000);script.onload=()=>{clearTimeout(timeout);window.Tesseract?.createWorker?resolve(window.Tesseract):reject(Error('OCR unavailable'));};script.onerror=()=>{clearTimeout(timeout);script.remove();reject(Error('OCR network failure'));};document.head.append(script);}).catch(e=>{ocrLoad=null;throw e;});return ocrLoad;
}
async function scanPhoto(file){
  if(!file||ocrBusy)return;
  if(file.type&&!file.type.startsWith('image/')){toast('이미지 파일을 선택해 주세요.');return;}
  if(file.size>20*1024*1024){toast('20MB 이하의 사진을 선택해 주세요.');return;}
  const gen=++ocrGeneration;ocrBusy=true;ocrText='';batchRows=[];
  if(ocrImage)URL.revokeObjectURL(ocrImage);ocrImage=URL.createObjectURL(file);
  setOcrStatus('글자 인식을 준비하고 있어요…');renderBatchAdd();
  let worker,timeout;
  try{
    const engine=await getOcrEngine();if(gen!==ocrGeneration)return;
    const starting=engine.createWorker(['eng','kor'],1,{logger:m=>{if(gen!==ocrGeneration)return;if(m.status==='recognizing text')setOcrStatus('영어·한국어 인식 중 '+Math.round((m.progress||0)*100)+'%');else setOcrStatus('인식 데이터 준비 중…');}});
    let abandoned=false;starting.then(w=>{if(abandoned)w.terminate().catch(()=>{});},()=>{});try{worker=await Promise.race([starting,new Promise((_,reject)=>{timeout=setTimeout(()=>{abandoned=true;reject(Error('OCR initialization timeout'));},150000);})]);}finally{clearTimeout(timeout);}
    if(gen!==ocrGeneration)return;
    const recognition=worker.recognize(file);
    const result=await Promise.race([recognition,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('OCR timeout')),120000);})]);
    if(gen!==ocrGeneration)return;
    ocrText=String(result.data.text||'').trim().slice(0,50000);
    if(['cards','sentencecards'].includes(splitMode)&&ocrText)batchRows=registrationRows(ocrText).slice(0,MAX_BATCH);
    setOcrStatus(ocrText?(batchRows.length?'인식 완료! '+batchRows.length+'개 카드로 정리했어요. 뜻과 문장 분석을 확인해 주세요.':'인식 완료! 원문을 확인하고 등록할 표현을 골라 주세요.'):'텍스트를 찾지 못했어요. 밝고 선명한 사진으로 다시 시도해 주세요.');
  }catch(e){if(gen===ocrGeneration)setOcrStatus('사진 인식을 완료하지 못했어요. 인터넷 연결과 사진 형식을 확인하거나 사진 속 내용을 직접 입력해 주세요.');}
  finally{clearTimeout(timeout);if(worker)try{await worker.terminate();}catch{}if(gen===ocrGeneration){ocrBusy=false;if(page==='add'&&addMode==='ocr')renderBatchAdd();}}
}
function installRegistrationStyles(){
 const style=document.createElement('style');style.textContent=`
.register-modes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:0 0 15px;background:#fff9;padding:4px;border-radius:9px;border:1px solid #26364b22}
.register-modes button{font-size:.84rem;min-height:43px;font-weight:500;border-radius:6px;white-space:nowrap;padding:6px 2px}
.register-modes button.active{background:#253c5b;color:white}
.batch-intro{display:flex;align-items:center;gap:8px;margin:8px 0 15px}
.batch-intro img{width:42px;height:42px;flex:none}
.batch-intro p{line-height:1.5;font-size:.86rem;color:#414c5c}
.batch-panel,.batch-file{background:#ffffffb5;border:1px solid #6b778650;border-radius:9px;padding:13px;display:grid;gap:10px;margin-bottom:16px}
.batch-photo-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.batch-photo-actions label,.batch-file label{cursor:pointer;position:relative;overflow:hidden;background:white}
.batch-photo-actions input,.batch-file input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.batch-photo-actions label:focus-within,.batch-file label:focus-within{outline:2px solid #526336;outline-offset:2px}
.ocr-preview{width:100%;max-height:230px;object-fit:contain;display:block;background:white;border-radius:6px}
.batch-source{margin-bottom:20px}
.batch-source textarea{min-height:128px;line-height:1.5}
.batch-list-heading{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px}
.batch-list-heading h2{margin-right:auto}
.batch-list-heading button{min-height:36px;padding:5px}
.batch-rows{display:grid;gap:9px;margin-top:12px}
.batch-row{border:1px solid #72809255;background:white;border-radius:9px;padding:11px;display:grid;gap:8px}
.batch-row-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.batch-row-top select{margin-left:auto;border:1px solid #83909b;border-radius:6px;background:white;font-size:.85rem;min-height:38px;padding:4px 5px}
.batch-row-top a{font-size:.83rem;white-space:nowrap}
.batch-row .line-check{font-size:.84rem;display:flex;align-items:center}
.batch-label{display:grid;gap:3px;font-size:.81rem;color:#4d5964}
.batch-label textarea{border:1px solid #98a3af70;border-radius:6px;padding:8px;resize:vertical;min-height:42px;color:var(--ink);font:inherit;font-size:1rem;background:#fafbfd}
.batch-label:first-of-type textarea{font-family:var(--sentence);letter-spacing:-.01em}
.batch-row-status:empty{display:none}
.batch-row-status{color:#765333;font-size:.8rem}
.batch-save{padding-top:16px}
`;document.head.append(style);
}

function renderSearch(){main.innerHTML=heading('표현 검색','기록한 단어와 문장을 찾아보세요.')+'<div class="searchbar"><input class="searchbox" id="search" value="'+esc(query)+'" placeholder="영어 또는 한국어 뜻" aria-label="검색어"><button class="control" data-clear-search>지우기</button></div><div id="results"></div>';renderResults();}
function renderResults(){const q=query.trim().toLowerCase(),all=data.entries.filter(x=>(x.en+' '+x.ko+' '+x.memo+' '+(x.exampleEn||'')+' '+(x.exampleKo||'')+' '+(x.grammar||'')).toLowerCase().includes(q));$('#results').innerHTML='<p class="tiny">'+all.length+'개 표현</p>'+ (all.length?all.map(x=>'<div class="listitem"><div class="item-main"><small>'+(x.type==='word'?'단어':'문장')+(x.done?' · 암기 완료':'')+(x.sample?' · 예시':'')+'</small><h3>'+anchor(x.en)+verbTag(x)+'</h3><p>'+esc(x.ko)+'</p>'+(x.type==='word'?ipaLabel(x,false):(x.pron?'<small>'+esc(x.pron)+'</small>':''))+exampleDetails(x)+'</div><button class="edit" data-edit="'+x.id+'">수정</button></div>').join(''):'<div class="empty">'+image('search')+'<p>검색 결과가 없어요.</p></div>');ipaEnsure();}
/* Structure learning uses only saved analysis; mistakes are append-only synced events. */
/* Headword categories and sentence usage are deliberately separate.
   Sentence answers come only from explicit labels or a matching registered form. */
const VERB_QUIZ_LABELS=['자동사','타동사','자동사·타동사'];
function verbStudyTask(x){
 if(x.type==='word'){
   const codes=posCodes(x);
   const kind=codes.includes('b')||codes.includes('i')&&codes.includes('t')?VERB_QUIZ_LABELS[2]:codes.includes('i')?VERB_QUIZ_LABELS[0]:codes.includes('t')?VERB_QUIZ_LABELS[1]:'';
   return kind?{phrase:x.en,role:kind,source:storedPos(x)==='auto'?'내장 사전의 등록 동사 정보 기준':'내가 등록한 품사 정보 기준'}:null;
 }
 const parts=grammarParts(x),verbs=parts.filter(p=>p.role==='동사');
 if(verbs.length!==1||grammarVoice(x.grammar)==='수동태'||/수동\s*(?:태|형)?|\bpassive\b/i.test(x.grammar||''))return null;
 const v=verbs[0],form=grammarForm(x.grammar);
 // Do not guess from be/get auxiliary phrases, which can include passives,
 // or linking verbs in a second-pattern sentence.
 if(form==='2'||/^(?:(?:am|is|are|was|were|be|been|being|get|gets|got|getting)\b|(?:has|have|had)\s+(?:been|gotten)\b)/i.test(v.phrase))return null;
 if(['자동사','타동사'].includes(v.verbKind))return {phrase:v.phrase,role:v.verbKind,source:'등록된 동사 구분 기준'};
 const core=parts.filter(p=>!['수식어','투명인간'].includes(p.role)).map(p=>p.role).join(',');
 const expected={'1':'주어,동사','3':'주어,동사,목적어','4':'주어,동사,간접목적어,직접목적어','5':'주어,동사,목적어,목적보어'};
 if(!expected[form]||core!==expected[form])return null;
 return {phrase:v.phrase,role:form==='1'?'자동사':'타동사',source:'등록한 '+form+'형식 문장 구조 기준'};
}

const STRUCTURE_MODES=['analysis','ghost','arrange','verb','voice'];
const structureSentence=x=>String(x.type==='sentence'?x.en:x.exampleEn||'').trim();
const structureMeaning=x=>String(x.type==='sentence'?x.ko:x.exampleKo||'').trim();
function structureParts(x,mode){
 const sentence=structureSentence(x),parts=grammarParts(x);
 if(mode!=='arrange')return parts;
 if(!sentence||!structureMeaning(x))return [];
 const normalized=s=>s.replace(/\s+/g,' ').trim();
 // Use entire saved chunks only if they reconstruct the full sentence exactly.
 const chunks=parts.map(p=>p.phrase);
 return (chunks.length>1&&normalized(chunks.join(' '))===normalized(sentence)?chunks:sentence.split(/\s+/)).map(phrase=>({phrase,role:''}));
}
function structureTask(x,mode,indices){
 if(mode==='voice'){
   const voice=grammarVoice(x.grammar),sentence=structureSentence(x),meaning=structureMeaning(x);
   if(!voice||!sentence||indices&&!indices.includes(0))return null;
   return {entryId:x.id,sentence,meaning,parts:[{phrase:sentence,role:voice}],signature:JSON.stringify([sentence,voice]),targets:[0],mode,source:'직접 등록한 문장의 태 기준'};
 }
 if(mode==='verb'){
   const v=verbStudyTask(x);if(!v||indices&&!indices.includes(0))return null;
   const sentence=x.type==='word'?x.en:structureSentence(x),meaning=x.type==='word'?x.ko:structureMeaning(x);
   return {entryId:x.id,sentence,meaning,parts:[v],signature:JSON.stringify([x.type,sentence,v.phrase,v.role]),targets:[0],mode,entryType:x.type,source:v.source};
 }
 const parts=structureParts(x,mode);
 if(!parts.length||mode==='ghost'&&(!parts.some(p=>p.role==='투명인간')||!parts.some(p=>p.role!=='투명인간'))||mode==='arrange'&&parts.length<2)return null;
 const signature=JSON.stringify([structureSentence(x),parts.map(p=>[p.phrase,p.role])]);
 const all=mode==='arrange'?[0]:parts.map((_,i)=>i);
 const targets=indices?all.filter(i=>indices.includes(i)):all;
 if(!targets.length)return null;
 return {entryId:x.id,sentence:structureSentence(x),meaning:structureMeaning(x),parts,signature,targets,mode};
}
function structureMistakes(mode,source=entries()){
 const tasks=new Map(source.map(x=>structureTask(x,mode)).filter(Boolean).map(t=>[t.entryId,t]));
 const wrong=new Map();
 const events=data.events.filter(e=>e.kind==='structure-practice'&&e.mode===mode&&Number.isFinite(e.at)&&Array.isArray(e.results)).sort((a,b)=>a.at-b.at||String(a.id).localeCompare(String(b.id)));
 for(const e of events){
   const t=tasks.get(e.entryId);if(!t||t.signature!==e.signature)continue;
   const set=wrong.get(e.entryId)||new Set();
   for(const r of e.results){if(!r||!t.targets.includes(r.i)||typeof r.ok!=='boolean')continue;if(r.ok)set.delete(r.i);else set.add(r.i);}
   wrong.set(e.entryId,set);
 }
 return [...wrong].map(([id,set])=>({...tasks.get(id),targets:[...set].sort((a,b)=>a-b)})).filter(t=>t.targets.length);
}
function structureQueue(mode){return entries().filter(x=>scope==='all'||!x.done).map(x=>structureTask(x,mode)).filter(Boolean);}
function startStructure(mode,queue,returnToStats=false){
 stop();
 const a=queue??shuffle(structureQueue(mode));
 quiz={mode,queue:a,index:0,correct:0,miss:[],checked:false,finished:false,tested:0,passed:0,state:null,returnToStats};
 render();
}
function structureState(q,t){
 if(q.state)return q.state;
 const order=shuffle(t.parts.map((_,i)=>i));
 if(order.length>1&&order.every((i,j)=>t.parts[i].phrase===t.parts[j].phrase))order.push(order.shift());
 q.state={selected:t.targets[0],assigned:{},chosen:[],order,arranged:[],results:[]};
 return q.state;
}
function structureGrade(){
 const q=quiz,t=qCurrent();if(!q||!t||q.checked)return;
 const s=structureState(q,t);
 if(['analysis','verb','voice'].includes(q.mode)&&t.targets.some(i=>!Object.hasOwn(s.assigned,i)))return;
 if(q.mode==='arrange'&&s.arranged.length!==t.parts.length)return;
 const results=q.mode==='arrange'?[{i:0,ok:s.arranged.every((v,i)=>t.parts[v].phrase===t.parts[i].phrase)}]:t.targets.map(i=>({i,ok:['analysis','verb','voice'].includes(q.mode)?s.assigned[i]===t.parts[i].role:s.chosen.includes(i)===(t.parts[i].role==='투명인간')}));
 q.checked=true;s.results=results;q.tested+=results.length;q.passed+=results.filter(r=>r.ok).length;
 const missed=results.filter(r=>!r.ok).map(r=>r.i);
 if(missed.length)q.miss.push({...t,targets:missed});else q.correct++;
 data.events.push({id:uid(),date:today(),kind:'structure-practice',count:results.length,at:Math.max(Date.now(),1+data.events.reduce((n,e)=>e.kind==='structure-practice'&&Number.isFinite(e.at)?Math.max(n,e.at):n,0)),mode:q.mode,entryId:t.entryId,signature:t.signature,results});
 save();renderQuiz();
}
function structureAction(d){
 const q=quiz;if(!q||!STRUCTURE_MODES.includes(q.mode))return;
 const action=d.structure,t=qCurrent();
 if(action==='back'){if(q.returnToStats){calendarView='stats';navigate('calendar');}else{quiz=null;render();}return;}
 if(action==='retry'){startStructure(q.mode,q.miss,q.returnToStats);return;}
 if(action==='next'&&q.checked){q.index++;q.checked=false;q.state=null;renderQuiz();return;}
 if(!t||q.checked)return;
 const s=structureState(q,t),i=Number(d.index);
 if(action==='check'){structureGrade();return;}
 if(action==='select'&&q.mode==='analysis'&&t.targets.includes(i))s.selected=i;
 if(action==='role'&&q.mode==='analysis'&&GRAMMAR_ROLES.includes(d.role)&&t.targets.includes(s.selected)){
   s.assigned[s.selected]=d.role;const next=t.targets.find(j=>!Object.hasOwn(s.assigned,j));if(next!==undefined)s.selected=next;
 }
 if(action==='voice-role'&&q.mode==='voice'&&VOICE_LABELS.includes(d.role))s.assigned[0]=d.role;
 if(action==='verb-role'&&q.mode==='verb'&&VERB_QUIZ_LABELS.includes(d.role)&&(t.entryType==='word'||d.role!==VERB_QUIZ_LABELS[2]))s.assigned[0]=d.role;
 if(action==='toggle'&&q.mode==='ghost'&&t.targets.includes(i))s.chosen=s.chosen.includes(i)?s.chosen.filter(j=>j!==i):[...s.chosen,i];
 if(action==='place'&&q.mode==='arrange'&&Number.isInteger(i)&&i>=0&&i<t.parts.length&&!s.arranged.includes(i))s.arranged.push(i);
 if(action==='remove'&&q.mode==='arrange'&&s.arranged.includes(i))s.arranged=s.arranged.filter(j=>j!==i);
 if(action==='reset'){s.assigned={};s.chosen=[];s.arranged=[];s.selected=t.targets[0];}
 renderQuiz();
}
function structureChip(q,t,s,p,i){
 const active=t.targets.includes(i),result=s.results.find(r=>r.i===i),known=q.checked||!active;
 const assigned=q.mode==='analysis'?s.assigned[i]:s.chosen.includes(i)?'선택함':'';
 const cls=['grammar-chip','structure-chip',known?'role-'+grammarRoleCode(p.role):'',!known&&q.mode==='analysis'&&s.selected===i?'focus':'',!known&&q.mode==='ghost'&&s.chosen.includes(i)?'focus':'',result&&!result.ok?'incorrect':''].filter(Boolean).join(' ');
 const label=known?p.role+(result?(result.ok?' · 정답':' · 오답'):''):assigned||'?';
 const disabled=known?' disabled':'';
 return '<button type="button" class="'+cls+'" data-structure="'+(q.mode==='analysis'?'select':'toggle')+'" data-index="'+i+'"'+disabled+' aria-pressed="'+(!known&&(q.mode==='analysis'?s.selected===i:s.chosen.includes(i)))+'"><b>'+esc(p.phrase)+'</b><small>'+esc(label)+'</small></button>';
}
function renderStructureQuiz(){
 const q=quiz,t=qCurrent(),name=modes.find(m=>m[0]===q.mode)[2];
 if(!t){
   if(!q.finished){q.finished=true;if(q.queue.length)log('quiz',q.queue.length);}
   const count=q.miss.reduce((n,x)=>n+x.targets.length,0);
   main.innerHTML='<button class="quiet" data-structure="back">'+(q.returnToStats?'통계로 돌아가기':'퀴즈 선택으로')+'</button><div class="result">'+image('calendar')+'<h1>'+(q.queue.length?'오늘도 잘했어요!':'복습할 표현이 없어요.')+'</h1>'+(q.queue.length?'<strong>'+q.passed+' / '+q.tested+'</strong><p>'+(q.mode==='arrange'?'문장':q.mode==='verb'?'동사 구분':q.mode==='voice'?'문장의 태':'문장 성분')+' 정답</p>':'<p>'+(q.mode==='arrange'?'영어 문장과 한국어 해석을 함께 등록해 주세요.':q.mode==='ghost'?'투명인간과 다른 문장 성분이 함께 등록된 문장이 필요해요.':q.mode==='verb'?'단어는 품사에서 자동사·타동사·자타를 지정하거나 내장 사전에서 확인된 단어를 등록하세요. 문장은 자동사·타동사 표시 또는 1·3·4·5형식의 완전한 분석을 등록하세요.':q.mode==='voice'?'문장 등록에서 능동태 또는 수동태를 지정하면 퀴즈를 풀 수 있어요.':'문장 구조 분석을 등록해 주세요.')+'</p>')+(count?'<button class="control primary" data-structure="retry">틀린 '+(q.mode==='arrange'?'문장 ':q.mode==='verb'?'동사 ':q.mode==='voice'?'태 구분 ':'성분 ')+count+'개 다시 풀기</button>':'')+'<button class="control" data-structure="back">'+(q.returnToStats?'통계로 돌아가기':'퀴즈 선택')+'</button></div>';return;
 }
 const s=structureState(q,t),disabled=q.checked?' disabled':'';
 let html='<div class="quiz-top"><button data-structure="back">나가기</button><h2>'+name+'</h2><span class="tiny">'+(q.index+1)+' / '+q.queue.length+'</span></div><div class="progress"><i style="width:'+((q.index+1)/q.queue.length*100)+'%"></i></div><div class="structure-card">';
 if(t.meaning)html+='<p class="structure-meaning">'+esc(t.meaning)+'</p>';
 if(q.mode==='voice'){
   const v=t.parts[0];
   html+='<p class="tiny">이 문장은 능동태인가요, 수동태인가요?</p><div class="verb-quiz-target">'+esc(t.sentence)+'</div><div class="structure-roles verb-quiz-choices">'+VOICE_LABELS.map((r,i)=>'<button class="pos-'+['i','b'][i]+' '+(q.checked?(r===v.role?'correct':r===s.assigned[0]?'wrong':''):(r===s.assigned[0]?'selected':''))+'" data-structure="voice-role" data-role="'+r+'" aria-pressed="'+(r===s.assigned[0])+'"'+disabled+'>'+r+'</button>').join('')+'</div>';
   if(q.checked)html+='<p class="structure-answer">정답: <b>'+esc(v.role)+'</b></p><p class="tiny">'+esc(t.source)+' · '+(v.role==='수동태'?'주어가 행위의 대상이에요. 일반적인 형태는 be + 과거분사예요.':'주어가 행위의 주체로 나타나요.')+'</p>';
 }else if(q.mode==='verb'){
   const v=t.parts[0],labels=t.entryType==='word'?VERB_QUIZ_LABELS:VERB_QUIZ_LABELS.slice(0,2);
   html+='<p class="tiny">'+(t.entryType==='word'?'이 단어의 동사 용법은?':'이 문장에서 사용된 동사를 구분해 보세요.')+'</p>'+
     (t.entryType==='sentence'?'<p class="structure-answer">'+esc(t.sentence)+'</p>':'')+
     '<div class="verb-quiz-target">'+esc(v.phrase)+'</div><div class="structure-roles verb-quiz-choices">'+labels.map((r,i)=>'<button class="pos-'+['i','t','b'][i]+' '+(q.checked?(r===v.role?'correct':r===s.assigned[0]?'wrong':''):(r===s.assigned[0]?'selected':''))+'" data-structure="verb-role" data-role="'+r+'" aria-pressed="'+(r===s.assigned[0])+'"'+disabled+'>'+r+'</button>').join('')+'</div>';
   if(q.checked)html+='<p class="structure-answer">정답: <b>'+esc(v.role)+'</b></p><p class="tiny">'+esc(t.source)+(t.entryType==='word'?' · 뜻에 따라 용법이 달라질 수 있어요.':' · 이 문장의 쓰임을 기준으로 판단해요.')+'</p>'+(t.entryType==='word'?'<a class="lookup" href="'+dict(t.sentence)+'" target="_blank" rel="noopener noreferrer">네이버 영어사전에서 확인</a>':'');
 }else if(q.mode==='arrange'){
   html+='<p class="tiny">영어 구절을 순서대로 눌러 문장을 완성하세요.</p><div class="structure-arranged" aria-label="내가 배열한 문장">'+(s.arranged.length?s.arranged.map(i=>'<button class="structure-token" data-structure="remove" data-index="'+i+'"'+disabled+'>'+esc(t.parts[i].phrase)+'</button>').join(''):'<span class="tiny">여기에 문장이 완성돼요.</span>')+'</div><div class="grammar-chips">'+s.order.filter(i=>!s.arranged.includes(i)).map(i=>'<button class="structure-token" data-structure="place" data-index="'+i+'"'+disabled+'>'+esc(t.parts[i].phrase)+'</button>').join('')+'</div>';
   if(q.checked)html+='<p class="structure-answer">'+esc(t.sentence)+'</p>';
 }else{
   html+='<p class="structure-answer">'+esc(t.sentence)+'</p>';
   html+='<p class="tiny">'+(q.mode==='analysis'?'구절을 눌러 등록된 문장 성분을 선택하세요. 간접·직접목적어와 목적보어는 따로 구분해요.':'문장 뼈대에서 생략할 수 있는 투명인간을 골라요.')+(t.targets.length<t.parts.length?' · 틀린 구절만 복습 중':'')+'</p><div class="grammar-chips">'+t.parts.map((p,i)=>structureChip(q,t,s,p,i)).join('')+'</div>';
   if(q.mode==='analysis'&&!q.checked)html+='<div class="structure-roles" aria-label="문장 성분">'+GRAMMAR_ROLES.map((r,i)=>'<button class="role-'+i+'" data-structure="role" data-role="'+r+'">'+r+'</button>').join('')+'</div>';
   if(q.mode==='ghost'&&q.checked)html+='<p class="tiny">투명인간을 제외한 등록 성분</p><p class="structure-answer">'+esc(t.parts.filter(p=>p.role!=='투명인간').map(p=>p.phrase).join(' '))+'</p>';
 }
 if(!q.checked){
   const ready=['analysis','verb','voice'].includes(q.mode)?t.targets.every(i=>Object.hasOwn(s.assigned,i)):q.mode==='arrange'?s.arranged.length===t.parts.length:true;
   html+='<div class="actions"><button class="control" data-structure="reset">초기화</button><button class="control primary" data-structure="check" '+(ready?'':'disabled')+'>정답 확인</button></div>';
 }else{const n=s.results.filter(r=>r.ok).length;html+='<div class="quiz-feedback '+(n===s.results.length?'correct':'wrong')+'" role="status"><strong>'+n+' / '+s.results.length+' 정답</strong></div><button class="control primary wide" data-structure="next">다음 문제</button>';}
 main.innerHTML=html+'</div>';
}

const modes=[['blink','blink','깜빡이 학습','영어와 뜻을 번갈아 보기'],['flash','flash','플래시 카드','뒤집어서 기억 확인'],['choice','choice','객관식','알맞은 뜻을 선택'],['dictation','dictation','받아쓰기','발음을 듣고 영어 쓰기'],['writing','writing','단어 쓰기','뜻을 보고 영어로 쓰기'],['analysis','writing','문장 성분 선택','영어 구절의 역할을 맞혀요'],['ghost','search','투명인간 찾기','생략 가능한 수식어를 찾아요'],['arrange','flash','문장 배열','영어 구절을 순서대로 맞춰요'],['verb','writing','자동사·타동사','동사의 쓰임을 구분해요'],['voice','writing','능동태·수동태','문장의 태를 구분해요']];
const shuffle=a=>a.map(x=>({x,r:Math.random()})).sort((a,b)=>a.r-b.r).map(z=>z.x);
const norm=s=>s.toLowerCase().replace(/[.,!?'"’"“”]/g,'').trim().replace(/\s+/g,' ');
function startQuiz(mode,queue){if(STRUCTURE_MODES.includes(mode)){startStructure(mode,queue);return;}stop();let a=queue??shuffle(mode==='grammar'?grammarQueue():entries().filter(x=>scope==='all'||!x.done));quiz={mode,queue:a,index:0,flipped:false,reverse:false,checked:false,correct:0,miss:[],answer:'',notice:'',finished:false,started:Date.now()};render();}
function qCurrent(){return quiz?.queue[quiz.index];}
function speak(str){if(!('speechSynthesis'in window)||typeof SpeechSynthesisUtterance==='undefined'){toast('이 기기에서는 음성 읽기를 사용할 수 없어요.');return;}try{const u=new SpeechSynthesisUtterance(str);u.lang=data.settings.lang;u.rate=Number(data.settings.rate);u.onerror=e=>{if(e.error!=='canceled'&&e.error!=='interrupted')toast('음성을 재생하지 못했어요. 기기의 영어 음성 설정을 확인해 주세요.');};window.speechSynthesis.cancel();window.speechSynthesis.speak(u);}catch{toast('음성을 재생하지 못했어요.');}}
function finishQuiz(){stop();if(!quiz.finished){quiz.finished=true;if(quiz.queue.length)log('quiz',quiz.queue.length);}}
function nextQuiz(ok){let q=quiz,x=qCurrent();if(!x)return;if(typeof ok==='boolean'){if(ok)q.correct++;else q.miss.push(x.id);if(q.mode==='flash'){x.done=ok;save();}}q.index++;q.flipped=false;q.checked=false;q.answer='';q.notice='';q.options=null;q.target=null;if(q.index>=q.queue.length)finishQuiz();render();}
function checkQuiz(answer){let q=quiz,x=qCurrent();if(!x||q.checked)return;q.answer=answer;q.checked=true;q.right=q.mode==='grammar'?answer===q.target?.role:q.mode==='choice'?answer===x.ko:norm(answer)===norm(x.en);render();}
function renderQuiz(){if(quiz&&STRUCTURE_MODES.includes(quiz.mode)){renderStructureQuiz();return;}if(!quiz){main.innerHTML=heading('복습하기','나에게 맞는 방법으로 복습해요.')+tabs()+'<label class="scope">학습 범위<select id="scope"><option value="all" '+(scope==='all'?'selected':'')+'>전체 ('+entries().length+'개)</option><option value="miss" '+(scope==='miss'?'selected':'')+'>미암기 ('+entries().filter(x=>!x.done).length+'개)</option></select></label><div class="quiz-list">'+modes.map(([id,icon,n,desc])=>'<div class="mode-wrap"><button class="mode" data-quiz="'+id+'">'+image(icon)+'<div class="text"><b>'+(id==='writing'&&type==='sentence'?'문장 쓰기':n)+'</b><p>'+desc+'</p></div></button>'+(STRUCTURE_MODES.includes(id)&&structureMistakes(id).length?'<button class="structure-review" data-structure-review="'+id+'">오답 복습 '+structureMistakes(id).reduce((n,t)=>n+t.targets.length,0)+'개</button>':'')+'</div>').join('')+'</div>';return;}
let q=quiz,x=qCurrent(),name=modes.find(m=>m[0]===q.mode)?.[2]??'퀴즈';if(q.mode==='writing'&&type==='sentence')name='문장 쓰기';
if(!x){finishQuiz();main.innerHTML='<button class="quiet" data-q="back">퀴즈 선택으로</button><div class="result">'+image('calendar')+'<h1>'+(q.queue.length?'오늘도 잘했어요!':'복습할 표현이 없어요.')+'</h1>'+(q.queue.length?'<strong>'+(q.mode==='blink'?q.queue.length:q.correct+' / '+q.queue.length)+'</strong><p>'+(q.mode==='blink'?'표현 학습 완료':'정답 · 암기 확인')+'</p>':'<p>다른 학습 범위를 선택하거나 새 표현을 등록해 주세요.</p>')+(q.miss.length?'<button class="control primary" data-q="retry">틀린 표현 '+q.miss.length+'개 다시 풀기</button>':'')+'<button class="control" data-q="back">퀴즈 선택</button></div>';return;}
let html='<div class="quiz-top"><button data-q="back">나가기</button><h2>'+name+'</h2><span class="tiny">'+(q.index+1)+' / '+q.queue.length+'</span></div><div class="progress" aria-label="학습 진행률"><i style="width:'+((q.index+1)/q.queue.length*100)+'%"></i></div><div class="quiz-body">';
if(q.mode==='flash'||q.mode==='blink'){let ko=q.reverse?!q.flipped:q.flipped;html+='<div class="question"><small>'+(ko?'MEANING':'ENGLISH')+'</small><div class="'+(ko?'meaning':type==='word'?'word':'phrase')+'">'+esc(ko?x.ko:x.en)+'</div>'+(q.flipped&&x.pron?'<small>'+esc(x.pron)+'</small>':'')+image(q.mode==='flash'?'flash':'blink')+'</div><button class="control wide" data-q="flip">'+(q.flipped?'앞면 보기':q.reverse?'영어 확인':'뜻 확인')+'</button><div class="actions"><button class="control" data-q="direction">'+(q.reverse?'한 → 영':'영 → 한')+'</button><button class="control" data-q="speak">발음 듣기</button></div>'+(q.mode==='flash'?'<div class="actions"><button class="control" data-q="miss">다시 보기</button><button class="control primary" data-q="known">외웠어요</button></div>':'<div class="actions"><button class="control" data-q="auto">'+(timer?'일시 정지':'자동 반복')+'</button><button class="control primary" data-q="next">다음 표현</button></div>');}
else if(q.mode==='grammar'){const parts=grammarParts(x);if(!q.target)q.target=shuffle(parts)[0];html+='<div class="grammar-question"><p>'+esc(x.type==='sentence'?x.en:x.exampleEn)+'</p><div class="grammar-target">'+esc(q.target.phrase)+'</div><p class="tiny">이 영어 구의 문장 성분은?</p></div><div class="quiz-options">'+GRAMMAR_ROLES.map(r=>'<button data-option="'+r+'" '+(q.checked?'disabled':'')+' class="'+(q.checked?(r===q.target.role?'correct':r===q.answer?'wrong':''):'')+'">'+r+'</button>').join('')+'</div>'+(q.checked?grammarChips(parts):'');}
else if(q.mode==='choice'){if(!q.options)q.options=shuffle([...new Set([x.ko,...shuffle(entries().filter(z=>z.id!==x.id)).map(z=>z.ko)])].slice(0,4));html+='<div class="question" style="min-height:200px"><small>올바른 뜻을 골라보세요</small><div class="'+(type==='word'?'word':'phrase')+'">'+esc(x.en)+'</div>'+image('choice')+'</div><div class="quiz-options">'+q.options.map(v=>'<button data-option="'+esc(v)+'" '+(q.checked?'disabled':'')+' class="'+(q.checked?(v===x.ko?'correct':v===q.answer?'wrong':''):'')+'">'+esc(v)+'</button>').join('')+'</div>';}
else{html+='<div class="question" style="min-height:220px">'+image(q.mode==='dictation'?'dictation':'writing')+(q.mode==='dictation'?'<div class="meaning">듣고 적어 보세요</div><button class="play" data-q="speak" aria-label="영어 발음 듣기">▶</button>':'<small>영어로 표현해 보세요</small><div class="meaning">'+esc(x.ko)+'</div>')+'</div><form id="quiz-form" class="quiz-form"><textarea name="answer" class="quiz-answer" rows="'+(type==='word'?1:3)+'" placeholder="영어 입력" '+(q.checked?'disabled':'')+' required>'+esc(q.answer)+'</textarea>'+(!q.checked?'<button class="control primary" type="submit">정답 확인</button>':'')+'</form>';}
if(q.checked)html+='<div class="quiz-feedback '+(q.right?'correct':'wrong')+'" role="status"><strong>'+(q.right?'정답이에요!':'저장된 정답')+'</strong><br>'+(q.mode==='grammar'?esc(q.target.phrase)+' · '+esc(q.target.role):esc(x.en)+'<br>'+esc(x.ko))+(q.mode==='writing'&&!q.right?'<br><small>다른 올바른 표현도 있을 수 있어요.</small>':'')+'</div><button class="control primary" data-q="graded">다음 문제</button>';main.innerHTML=html+'</div>';}
const paw=()=>'<span class="paw" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>';
/* Derive history from the immutable answer snapshot, never from a later edit.
   Pending review is calculated independently from current saved entries. */
const STAT_VERB_NAMES={'자동사':'자동사','타동사':'타동사','자동사·타동사':'자타동사'};
function grammarHistory(events,range='all',monthKey=today().slice(0,7)){
 const buckets=new Map();
 for(const e of events){
   if(e?.kind!=='structure-practice'||!STRUCTURE_MODES.includes(e.mode)||!Array.isArray(e.results)||range==='month'&&!String(e.date||'').startsWith(monthKey+'-'))continue;
   let sig;try{sig=JSON.parse(e.signature);}catch{continue;}
   if(!Array.isArray(sig))continue;
   const seen=new Set();
   for(const r of e.results){
     if(!r||!Number.isInteger(r.i)||r.i<0||typeof r.ok!=='boolean'||seen.has(r.i))continue;
     let role='',label='';
     if(e.mode==='voice'){
       if(r.i!==0||typeof sig[0]!=='string'||!VOICE_LABELS.includes(sig[1]))continue;role=sig[1];label=role;
     }else if(e.mode==='verb'){
       if(r.i!==0||!['word','sentence'].includes(sig[0])||!VERB_QUIZ_LABELS.includes(sig[3]))continue;
       role=sig[3];label=STAT_VERB_NAMES[role];
     }else{
       if(typeof sig[0]!=='string'||!Array.isArray(sig[1]))continue;
       if(e.mode==='arrange'){if(r.i!==0||sig[1].length<2)continue;label='문장 배열';}
       else{
         if(!Array.isArray(sig[1][r.i])||!GRAMMAR_ROLES.includes(sig[1][r.i][1]))continue;
         if(e.mode==='analysis'){role=sig[1][r.i][1];label=role;}else label='투명인간 찾기';
       }
     }
     seen.add(r.i);
     const key=e.mode+'|'+role,b=buckets.get(key)||{mode:e.mode,role,label,total:0,correct:0,wrong:0};
     b.total++;if(r.ok)b.correct++;else b.wrong++;buckets.set(key,b);
   }
 }
 const rows=[...buckets.values()];
 const total=rows.reduce((n,r)=>n+r.total,0),correct=rows.reduce((n,r)=>n+r.correct,0);
 return {rows,total,correct,wrong:total-correct,accuracy:total?Math.round(correct/total*100):null};
}
function grammarReviewQueue(mode,role='',source=structureMistakes(mode,data.entries)){
 return source.map(t=>({...t,targets:t.targets.filter(i=>!role||t.parts[i]?.role===role)})).filter(t=>t.targets.length);
}
function statsReviewCount(mode,role='',source){
 return grammarReviewQueue(mode,role,source).reduce((n,t)=>n+t.targets.length,0);
}
function calendarTabs(){
 return '<div class="segment calendar-tabs" role="group" aria-label="발자국 보기">'+[['calendar','달력'],['stats','문법 통계']].map(([k,label])=>'<button data-calendar-view="'+k+'" aria-pressed="'+(calendarView===k)+'" class="'+(calendarView===k?'selected':'')+'">'+label+'</button>').join('')+'</div>';
}
function statsReviewButton(r,pending){
 const n=statsReviewCount(r.mode,r.role,pending.get(r.mode));
 return n?'<button class="stats-review" data-stats-mode="'+esc(r.mode)+'" data-stats-role="'+esc(r.role)+'">오답 '+n+'개 복습</button>':'';
}
function statsRow(r,pending){
 const pct=Math.round(r.correct/r.total*100),cls=r.mode==='analysis'?' role-'+grammarRoleCode(r.role):'';
 return '<div class="stats-row"><div class="stats-row-head"><span class="stats-name'+cls+'">'+esc(r.label)+'</span><span class="stats-percent">'+pct+'%</span></div><div class="stats-meter" aria-label="정답률 '+pct+'%"><i style="width:'+pct+'%"></i></div><div class="stats-row-foot"><span>'+r.correct+'/'+r.total+' 정답 · <b>오답 '+r.wrong+'</b></span>'+statsReviewButton(r,pending)+'</div></div>';
}
function renderGrammarStats(){
 const history=grammarHistory(data.events,statsRange),pending=new Map(STRUCTURE_MODES.map(mode=>[mode,structureMistakes(mode,data.entries)])),remaining=[...pending.values()].flat().reduce((n,t)=>n+t.targets.length,0);
 const top=history.rows.filter(r=>r.wrong>0).sort((a,b)=>b.wrong-a.wrong||b.wrong/b.total-a.wrong/a.total||b.total-a.total).slice(0,3);
 const roles=history.rows.filter(r=>r.mode==='analysis').sort((a,b)=>GRAMMAR_ROLES.indexOf(a.role)-GRAMMAR_ROLES.indexOf(b.role));
 const other=history.rows.filter(r=>r.mode!=='analysis').sort((a,b)=>STRUCTURE_MODES.indexOf(a.mode)-STRUCTURE_MODES.indexOf(b.mode)||VERB_QUIZ_LABELS.indexOf(a.role)-VERB_QUIZ_LABELS.indexOf(b.role));
 const controls='<div class="stats-range" role="group" aria-label="통계 기간">'+[['all','전체'],['month','이번 달']].map(([k,label])=>'<button data-stats-range="'+k+'" aria-pressed="'+(statsRange===k)+'" class="'+(statsRange===k?'selected':'')+'">'+label+'</button>').join('')+'</div>';
 const group=(name,rows,note='')=>rows.length?'<section class="stats-card"><h2>'+name+'</h2>'+(note?'<p class="tiny">'+note+'</p>':'')+rows.map(r=>statsRow(r,pending)).join('')+'</section>':'';
 return '<div class="stats-head"><h2>문법 학습 통계</h2>'+controls+'</div>'+
 '<section class="stats-card stats-summary"><div><small>정답률</small><strong>'+(history.accuracy===null?'—':history.accuracy+'%')+'</strong></div><div><small>채점 항목</small><strong>'+history.total+'</strong></div><div><small>오답</small><strong>'+history.wrong+'</strong></div></section>'+
 (history.total?'<p class="stats-note">기간 내 퀴즈의 모든 채점 기록(재도전 포함)이에요. 성분별 문제와 문장 배열은 채점 단위가 달라요.</p>':'<section class="stats-card stats-empty">'+image('calendar')+'<h2>아직 채점 기록이 없어요.</h2><p>문장 성분, 투명인간, 문장 배열 또는 동사 구분 퀴즈를 풀면 통계가 쌓여요.</p><button class="control primary" data-nav="quiz">퀴즈 풀기</button></section>')+
 (top.length?'<section class="stats-card"><h2>자주 틀린 유형</h2>'+top.map(r=>'<div class="stats-top-row"><div><b>'+esc(r.label)+'</b><small>오답 '+r.wrong+'회 / '+r.total+'회</small></div>'+statsReviewButton(r,pending)+'</div>').join('')+'</section>':'')+
 group('문장 성분별 정답률',roles,'문장 성분 선택 퀴즈 기준')+group('다른 문법 퀴즈',other,'투명인간은 구절별, 배열과 태 구분은 문장별, 동사 구분은 동사별로 집계해요.')+
 '<section class="stats-card"><h2>남은 오답 <span class="stats-remaining">'+remaining+'개</span></h2><p class="tiny">전체 기간의 현재 미해결 오답이에요. 수정하거나 삭제한 표현은 복습 대상에서 제외해요.</p>'+
 (remaining?STRUCTURE_MODES.filter(m=>pending.get(m).length).map(m=>'<div class="stats-top-row"><b>'+esc(modes.find(z=>z[0]===m)[2])+'</b>'+statsReviewButton({mode:m,role:''},pending)+'</div>').join(''):'<p class="stats-note">남아 있는 오답이 없어요.</p>')+'</section>';
}

function renderCalendar(){if(calendarView==='stats'){main.innerHTML=heading('나의 공부 발자국','')+calendarTabs()+renderGrammarStats();return;}const first=new Date(year,month,1).getDay(),count=new Date(year,month+1,0).getDate(),ym=year+'-'+String(month+1).padStart(2,'0')+'-';let recorded=d=>data.entries.filter(x=>!x.sample&&x.date===d).length,studied=d=>data.events.filter(e=>e.date===d&&['quiz','review'].includes(e.kind)).reduce((a,e)=>a+e.count,0);main.innerHTML=heading('나의 공부 발자국','공부한 날짜에 작은 발자국이 남아요.')+calendarTabs()+'<div class="calendar"><div class="month"><button data-month="-1" aria-label="이전 달">‹</button><strong>'+year+'.'+String(month+1).padStart(2,'0')+'</strong><button data-month="1" aria-label="다음 달">›</button></div><div class="days">'+['일','월','화','수','목','금','토'].map(d=>'<span class="weekday">'+d+'</span>').join('')+Array(first).fill('<span></span>').join('')+Array.from({length:count},(_,i)=>{let d=i+1,k=ym+String(d).padStart(2,'0'),marked=recorded(k)||studied(k);return '<button data-date="'+k+'" class="day '+(k===selected?'selected ':'')+(marked?'marked':'')+'" aria-label="'+k+(marked?', 학습 기록 있음':'')+'">'+d+(marked?paw():'')+'</button>';}).join('')+'</div></div><div class="calendar-msg">'+image('calendar')+'<span>기록하거나 퀴즈를 완료하면 발자국을 남겨요.</span></div><div class="day-detail"><h2>'+selected.replaceAll('-','.')+'</h2><p>등록한 표현 '+recorded(selected)+'개</p><p>복습·퀴즈 학습 '+studied(selected)+'개</p>'+data.entries.filter(x=>!x.sample&&x.date===selected).map(x=>'<div class="listitem"><div><h3>'+anchor(x.en)+'</h3><p>'+esc(x.ko)+'</p></div><button class="edit" data-edit="'+x.id+'">수정</button></div>').join('')+'</div>';}
function renderSettings(){main.innerHTML=heading('설정','나의 학습 데이터를 관리해요.')+cloudInfo()+ipaSetting()+'<div class="settings-row"><div><h2>영어 음성</h2><p>발음과 받아쓰기</p></div><select id="lang" class="control"><option value="en-US" '+(data.settings.lang==='en-US'?'selected':'')+'>미국식</option><option value="en-GB" '+(data.settings.lang==='en-GB'?'selected':'')+'>영국식</option></select></div><div class="settings-row"><div><h2>발음 속도</h2><p>브라우저가 지원하는 경우</p></div><select id="rate" class="control">'+[.65,.85,1].map(n=>'<option value="'+n+'" '+(data.settings.rate===n?'selected':'')+'>'+n+'배</option>').join('')+'</select></div><div class="settings-row"><h2>깜빡이 표시 간격</h2><select id="interval" class="control">'+[2,3,5].map(n=>'<option value="'+n+'" '+(data.settings.interval===n?'selected':'')+'>'+n+'초</option>').join('')+'</select></div><div class="section-gap"><h2>품사 자동 검색</h2><p class="subtext">기존 단어도 내장 검색 목록으로 표시해요. 직접 선택한 품사는 유지됩니다.</p><button class="control wide" data-pos-refresh>기존 단어 품사 확인</button></div><div class="section-gap"><h2>백업 및 복원</h2><p class="subtext" style="margin:8px 0 13px">기록은 현재 기기의 브라우저에 저장돼요. 다른 기기로 옮기거나 브라우저 데이터를 삭제하기 전 백업해 주세요.</p><div class="settings-list"><button class="control primary" data-backup>JSON 백업 다운로드</button><button class="control" data-csv>CSV 단어·문장 다운로드</button><label class="field"><span>백업 파일 복원</span><input id="restore" type="file" accept=".json,application/json"></label><button class="control danger" data-clear-samples>예시 표현 삭제</button></div></div><div class="section-gap"><p class="tiny">MEOW NOTE · 발음기호 v9</p></div>';}
function edit(id){let x=find(id);if(!x)return;stop();page='add';quiz=null;type=x.type;resetRegistration();editId=id;photo=x.photo||'';render();window.scrollTo(0,0);}
function download(name,body,mime){let a=document.createElement('a'),u=URL.createObjectURL(new Blob([body],{type:mime}));a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);}
function csvCell(x){return '"'+String(x??'').replace(/"/g,'""')+'"';}
document.addEventListener('click',e=>{let b=e.target.closest('button');if(!b)return;let d=b.dataset;if(d.bookVoice&&['all','passive'].includes(d.bookVoice)){bookVoice=d.bookVoice;bookPage=0;renderBook();return;}if(d.grammarVoice){const v=d.grammarVoice==='unset'?'':d.grammarVoice;if(d.formBatch!==undefined){const r=batchRows[Number(d.formBatch)];if(r){r.grammar=updateGrammarVoice(r.grammar,v);renderBatchReview();}}else if($('#grammar')){$('#grammar').value=updateGrammarVoice($('#grammar').value,v);grammarPreview();}return;}if(d.calendarView&&['calendar','stats'].includes(d.calendarView)){calendarView=d.calendarView;renderCalendar();return;}if(d.statsRange&&['all','month'].includes(d.statsRange)){statsRange=d.statsRange;renderCalendar();return;}if(d.statsMode&&STRUCTURE_MODES.includes(d.statsMode)){const queue=grammarReviewQueue(d.statsMode,d.statsRole||'');if(!queue.length){toast('남은 오답이 없어요.');renderCalendar();return;}navigate('quiz');startStructure(d.statsMode,queue,true);return;}if(d.grammarForm){if(d.formBatch!==undefined){const r=batchRows[Number(d.formBatch)];if(r){r.grammar=updateGrammarForm(r.grammar,d.grammarForm);renderBatchReview();}}else if($('#grammar')){$('#grammar').value=updateGrammarForm($('#grammar').value,d.grammarForm);grammarPreview();}return;}if('svToggle'in d){const panel=b.closest('.grammar-panel'),full=panel?.querySelector('.grammar-full'),core=panel?.querySelector('.grammar-sv');if(full&&core){const show=core.hidden;core.hidden=!show;full.hidden=show;b.textContent=show?'전체 성분 보기':'주어·동사만 보기';b.setAttribute('aria-pressed',String(show));}return;}if(d.structureReview&&STRUCTURE_MODES.includes(d.structureReview)){startStructure(d.structureReview,structureMistakes(d.structureReview));return;}if(d.structure){structureAction(d);return;}if('ipaFill'in d){ipaFillForm();return;}if(d.cloud){cloudAction(d);return;}if(d.speakExample){const x=find(d.speakExample);if(x?.exampleEn)speak(x.exampleEn);return;}if(d.speakEntry){const x=find(d.speakEntry);if(x)speak(x.en);return;}if(d.nav){navigate(d.nav);return;}if(d.addMode){setAddMode(d.addMode);return;}if('batchPreview'in d){prepareBatch(registrationRows(addMode==='ocr'?ocrText:bulkText));return;}if('batchAdd'in d){if(batchRows.length>=MAX_BATCH){toast('최대 '+MAX_BATCH+'개까지 등록할 수 있어요.');return;}batchRows.push(makeBatchRow('','',type));renderBatchReview();return;}if(d.batchSelect){batchRows.forEach(r=>r.selected=d.batchSelect==='all');renderBatchReview();return;}if('batchSave'in d){commitBatch();return;}if(d.type){type=d.type;if(page==='add'&&addMode!=='direct'&&!editId){splitMode=addMode==='ocr'?(type==='sentence'?'sentencecards':'cards'):'lines';batchRows=[];renderAdd();return;}bookPage=0;cover={left:false,right:true};if(page==='add'&&!editId){let f=$('#entry-form');if(f){const v=Object.fromEntries(new FormData(f));render();for(const k of ['en','ko','pron','memo','exampleEn','exampleKo','grammar','posOverride'])if($('#'+k))$('#'+k).value=v[k]??'';return;}}render();return;}if(d.cover){cover[d.cover]=!cover[d.cover];renderBook();return;}if(d.pg){bookPage+=Number(d.pg);renderBook();return;}if(d.edit){edit(d.edit);return;}if(d.delete){let x=find(d.delete);if(x&&confirm('이 표현을 삭제할까요?')){data.entries=data.entries.filter(z=>z.id!==x.id);save();navigate('search');toast('삭제했어요.');}return;}if('clearSearch'in d){query='';renderSearch();return;}if('photoRemove'in d){photo='';$('#photo-preview').innerHTML='';return;}if(d.quiz){startQuiz(d.quiz);return;}if(d.option!==undefined){checkQuiz(d.option);return;}if(d.q&&quiz){let q=quiz,x=qCurrent();if(d.q==='back'){stop();quiz=null;render();return;}if(d.q==='retry'){startQuiz(q.mode,q.miss.map(find).filter(Boolean));return;}if(d.q==='flip'){q.flipped=!q.flipped;renderQuiz();return;}if(d.q==='direction'){q.reverse=!q.reverse;q.flipped=false;renderQuiz();return;}if(d.q==='speak'&&x){speak(x.en);return;}if(d.q==='known'){nextQuiz(true);return;}if(d.q==='miss'){nextQuiz(false);return;}if(d.q==='next'){nextQuiz();return;}if(d.q==='graded'){nextQuiz(q.right);return;}if(d.q==='auto'){if(timer!==null){stop();renderQuiz();}else{timer=setInterval(()=>{if(!quiz||quiz.mode!=='blink'){stop();return;}if(!quiz.flipped){quiz.flipped=true;renderQuiz();}else nextQuiz();},Number(data.settings.interval)*1000);renderQuiz();}return;}}
if(d.month){let date=new Date(year,month+Number(d.month),1);year=date.getFullYear();month=date.getMonth();selected=dayKey(date);renderCalendar();return;}if(d.date){selected=d.date;renderCalendar();return;}if('posRefresh'in d){const words=entries('word'),known=words.filter(x=>posCodes(x).length).length;toast(known+' / '+words.length+'개 품사를 표시할 수 있어요.');navigate('book');type='word';render();return;}if('backup'in d){download('meow-note-'+today()+'.json',JSON.stringify(data,null,2),'application/json');return;}if('csv'in d){let rows=[['종류','영어','한국어','발음','메모','날짜','암기 완료','예문','예문 해석','문장 구조 분석','동사 구분','품사 설정'],...data.entries.map(x=>[x.type,x.en,x.ko,x.pron,x.memo,x.date,x.done?'Y':'N',x.exampleEn||'',x.exampleKo||'',x.grammar||'',verbFull[normalizeVerb(x.verbType)]||'',storedPos(x)])];download('meow-note-'+today()+'.csv','\ufeff'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');return;}if('clearSamples'in d&&confirm('예시 표현만 삭제할까요? 직접 등록한 표현은 유지됩니다.')){data.entries=data.entries.filter(x=>!x.sample);save();toast('예시 표현을 삭제했어요.');renderSettings();}});
document.addEventListener('input',e=>{if(handleBatchEdit(e.target))return;if(e.target.id==='batch-source'){if(addMode==='ocr')ocrText=e.target.value;else bulkText=e.target.value;if(batchRows.length){batchRows=[];renderBatchReview();}return;}if(e.target.id==='search'){query=e.target.value;renderResults();}if(e.target.id==='en')$('#lookup').href=dict(e.target.value);if(['en','ko','exampleEn','grammar','posOverride'].includes(e.target.id)){if($('#pos-hint'))$('#pos-hint').textContent=posHint({en:$('#en').value,ko:$('#ko').value,posOverride:$('#posOverride').value});grammarPreview();}if(e.target.name==='answer'&&quiz)quiz.answer=e.target.value;});
document.addEventListener('change',async e=>{let t=e.target;const actionEpoch=cloudEpoch;if(handleBatchEdit(t))return;if(t.id==='batch-split'){splitMode=t.value;if(batchRows.length){batchRows=[];renderBatchReview();}return;}if(t.id==='batch-file'){await importBatchFile(t.files?.[0]);return;}if(t.id==='ocr-camera'||t.id==='ocr-gallery'){await scanPhoto(t.files?.[0]);return;}if(t.dataset.done){let x=find(t.dataset.done);if(x){x.done=t.checked;if(t.checked)log('review',1);else save();renderBook();}return;}if(t.id==='scope'){scope=t.value;if(page==='quiz'&&!quiz)renderQuiz();return;}if(t.id==='show-ipa'){data.settings.showIpa=t.checked;save();return;}if(t.id==='lang'||t.id==='rate'||t.id==='interval'){data.settings[t.id]=t.id==='lang'?t.value:Number(t.value);save();return;}if(t.id==='photo'&&t.files?.[0]){let f=t.files[0];if(!f.type.startsWith('image/')){toast('이미지 파일을 선택해 주세요.');return;}if(f.size>1.5*1024*1024){toast('1.5MB 이하 이미지를 선택해 주세요.');t.value='';return;}let reader=new FileReader();reader.onload=()=>{if(actionEpoch!==cloudEpoch||!$('#photo-preview'))return;photo=String(reader.result);$('#photo-preview').innerHTML='<img class="attached" src="'+esc(photo)+'" alt="첨부 사진"><button type="button" class="quiet" data-photo-remove>사진 삭제</button>';};reader.readAsDataURL(f);return;}if(t.id==='restore'&&t.files?.[0]){try{let obj=JSON.parse(await t.files[0].text());if(actionEpoch!==cloudEpoch)return;if(!Array.isArray(obj.entries)||!obj.entries.every(x=>typeof x.id==='string'&&/^[a-zA-Z0-9_-]+$/.test(x.id)&&typeof x.en==='string'&&typeof x.ko==='string'&&['word','sentence'].includes(x.type))||!Array.isArray(obj.events))throw Error('invalid');if(!confirm('현재 데이터를 이 백업으로 교체할까요?'))return;data={...data,entries:obj.entries.map(x=>({id:x.id,type:x.type,en:x.en,ko:x.ko,pron:String(x.pron||''),memo:String(x.memo||''),exampleEn:String(x.exampleEn||''),exampleKo:String(x.exampleKo||''),grammar:String(x.grammar||''),posOverride:storedPos(x),verbType:normalizeVerb(x.verbType),date:/^\d{4}-\d{2}-\d{2}$/.test(x.date)?x.date:today(),done:!!x.done,sample:!!x.sample,photo:typeof x.photo==='string'&&/^data:image\/(png|jpeg|webp|gif);base64,/.test(x.photo)?x.photo:''})),events:obj.events.filter(x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&typeof x.kind==='string'&&Number.isFinite(x.count)),settings:{rate:[.65,.85,1].includes(obj.settings?.rate)?obj.settings.rate:.85,lang:obj.settings?.lang==='en-GB'?'en-GB':'en-US',interval:[2,3,5].includes(obj.settings?.interval)?obj.settings.interval:3,showIpa:obj.settings?.showIpa!==false}};if(save()){toast('복원했어요.');navigate('book');}}catch{toast('올바른 MEOW NOTE 백업 파일을 선택해 주세요.');}}});
document.addEventListener('submit',e=>{if(e.target.id==='quiz-form'){e.preventDefault();if(quiz?.answer.trim())checkQuiz(quiz.answer.trim());return;}if(e.target.id!=='entry-form')return;e.preventDefault();let f=Object.fromEntries(new FormData(e.target)),en=String(f.en).trim(),ko=String(f.ko).trim();if(!en||!ko)return;let x=editId?find(editId):null;let next={id:x?.id??uid(),type,en,ko,pron:String(f.pron||'').trim(),memo:String(f.memo||'').trim(),exampleEn:type==='word'?String(f.exampleEn||'').trim():'',exampleKo:type==='word'?String(f.exampleKo||'').trim():'',grammar:String(f.grammar||'').trim(),posOverride:type==='word'?normalizePos(f.posOverride):'auto',verbType:'',photo,date:x?.date??today(),done:x?.done??false,sample:false};if(x)data.entries=data.entries.map(z=>z.id===x.id?next:z);else data.entries.push(next);if(!save()){return;}bookPage=Math.max(0,Math.ceil(entries().length/(type==='word'?8:1))-1);cover={left:false,right:false};navigate('book');toast(x?'수정 내용을 저장했어요.':'수첩에 기록했어요!');});
for(const x of data.entries)if(x.sample&&x.type==='sentence'&&x.grammar===undefined&&DEMO_GRAMMAR[x.en])x.grammar=DEMO_GRAMMAR[x.en];
installRegistrationStyles();installExampleStyles();ipaStyles();save();render();cloudInstall();cloudInit();
})();
