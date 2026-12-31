import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendPasswordResetEmail,signOut,updateProfile,deleteUser,reauthenticateWithCredential,EmailAuthProvider} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {getFirestore,collection,getDocs,doc,runTransaction,deleteDoc} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {firebaseConfig} from './firebase-config.js';
import {AI_ENDPOINT} from './ai-config.js';
const $=s=>document.querySelector(s),app=$('#app'),mem={};
const st={get(k){try{return localStorage.getItem(k)}catch(e){return mem[k]??null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){mem[k]=v}},del(k){try{localStorage.removeItem(k)}catch(e){}delete mem[k]}};
let E={},R={},sel,view=new Date(),mood=0,page='inicio',busy=false,dirty=false,unlocked=false;
const theme=st.get('diario:theme');if(['light','dark'].includes(theme))document.documentElement.dataset.theme=theme;
const pad=n=>String(n).padStart(2,'0'),key=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()),mkey=d=>d.getFullYear()+'-'+pad(d.getMonth()+1);
const NOCFG=String(firebaseConfig.apiKey).startsWith('COLE');
let me=null,snap={},auth,db;
if(!NOCFG){const fb=initializeApp(firebaseConfig);auth=getAuth(fb);db=getFirestore(fb);auth.languageCode='pt-BR'}
const col=n=>collection(db,'users',me.id,n);
const stable=o=>JSON.stringify(o,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
async function load(){
  const uid=me.id;const [a,b]=await Promise.all([getDocs(col('entries')),getDocs(col('reports'))]);
  if(me?.id!==uid)throw Error('Sessão alterada');E={};R={};snap={};
  a.forEach(d=>{E[d.id]=d.data();snap['e'+d.id]=stable(d.data())});
  b.forEach(d=>{R[d.id]=d.data();snap['r'+d.id]=stable(d.data())});
}
async function save(){
  const w=[];
  for(const [m,n,o] of [['e','entries',E],['r','reports',R]])for(const k in o){const j=stable(o[k]);if(snap[m+k]!==j)w.push([m+k,j,doc(db,'users',me.id,n,k)])}
  if(w.length>450)throw Error('Importação acima de 450 registros. Divida o backup em arquivos menores antes de importar.');
  if(!w.length)return;
  await runTransaction(db,async tx=>{
    const current=await Promise.all(w.map(([, ,d])=>tx.get(d)));
    for(let i=0;i<w.length;i++){const [k]=w[i],remote=current[i],actual=remote.exists()?stable(remote.data()):undefined;if(actual!==snap[k])throw Error('Registro alterado em outro aparelho. Recarregue e tente novamente.')}
    for(const [,j,d] of w)tx.set(d,JSON.parse(j));
  });
  for(const [k,j] of w)snap[k]=j;
}
const txtOf=e=>e.txt!=null?e.txt:[e.day,e.emo,e.sat,e.ach].filter(Boolean).join('\n\n');
const IC={lock:'<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
book:'<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/></svg>'};
const MOUTH=['M8 16.5q4-4 8 0','M8 15.5q4-2 8 0','M8 15h8','M8 14q4 3 8 0','M7 13.5q5 5 10 0'],MN=['Péssimo','Ruim','Neutro','Bom','Ótimo'],COL=['#ff453a','#ff9f0a','#ffd60a','#a4d65e','#30d158'];
const face=i=>`<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r=".5"/><circle cx="15" cy="10" r=".5"/><path d="${MOUTH[i]}"/></svg>`;
function el(t,p,x){const e=document.createElement(t);if(p)Object.assign(e,p);if(x!=null)e.textContent=x;return e}
async function hash(p){try{const d=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('diario:'+p));return[...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){let h=5381;for(const c of 'diario:'+p)h=(h*33+c.charCodeAt(0))|0;return 'f'+h}}

const ERR={'auth/invalid-credential':'E-mail ou senha incorretos.','auth/invalid-email':'E-mail inválido.','auth/email-already-in-use':'Este e-mail já tem cadastro.','auth/weak-password':'Senha fraca. Use pelo menos 8 caracteres.','auth/too-many-requests':'Muitas tentativas. Aguarde um pouco.','auth/network-request-failed':'Sem conexão com a internet.','auth/user-not-found':'E-mail incorreto.','auth/wrong-password':'Senha incorreta.'};
const em=e=>ERR[e.code]||'Erro: '+(e.code||e.message);
function authScreen(mode){
  mode=mode||'login';const nw=mode==='new',rs=mode==='reset';
  app.innerHTML=`<div class="lock"><div class="ic">${IC.book}</div><h1>Diário Terapia</h1><p class="mut" id="hi"></p>
  ${nw?'<input id="nm" type="text" maxlength="30" autocomplete="name" placeholder="Seu nome">':''}
  <input id="em" type="email" autocomplete="email" placeholder="E-mail">
  ${rs?'':`<input id="p1" type="password" autocomplete="${nw?'new-password':'current-password'}" placeholder="Senha${nw?' (mínimo 8 caracteres)':''}">`}
  ${nw?'<input id="p2" type="password" autocomplete="new-password" placeholder="Repita a senha">':''}
  <div class="err" id="err"></div><button class="btn" id="go">${nw?'Criar conta':rs?'Enviar link de recuperação':'Entrar'}</button>
  ${mode==='login'?'<button class="mut u" id="a1">Esqueci minha senha</button><button class="mut u" id="a2">Criar conta</button>':'<button class="mut u" id="a1">Voltar</button>'}</div>`;
  labelInputs();$('#hi').textContent=nw?'Crie sua conta para guardar seu diário na nuvem.':rs?'Informe seu e-mail para receber o link de nova senha.':'Entre para acessar seu diário.';
  $('#a1').onclick=()=>authScreen(mode==='login'?'reset':'login');
  $('#p1')?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!$('#go').disabled)$('#go').click()});
  if($('#a2'))$('#a2').onclick=()=>authScreen('new');
  $('#go').onclick=async()=>{
    const err=$('#err'),mail=$('#em').value.trim(),n=nw&&$('#nm').value.trim(),a=rs?'':$('#p1').value;err.textContent='';
    if(nw&&!n){err.textContent='Digite seu nome.';return}
    if(!/^\S+@\S+\.\S+$/.test(mail)){err.textContent='Digite um e-mail válido.';return}
    if(!rs&&a.length<(nw?8:1)){err.textContent=nw?'A senha precisa ter pelo menos 8 caracteres.':'Digite a senha.';return}
    if(nw&&a!==$('#p2').value){err.textContent='As senhas não coincidem.';return}
    $('#go').disabled=true;
    try{
      if(rs){await sendPasswordResetEmail(auth,mail);err.textContent='Se este e-mail tiver conta, enviamos o link. Confira também o spam.'}
      else if(nw){const c=await createUserWithEmailAndPassword(auth,mail,a);await updateProfile(c.user,{displayName:n});if(me){me.name=n}}
      else await signInWithEmailAndPassword(auth,mail,a);
    }catch(e){err.textContent=em(e)}
    if($('#go'))$('#go').disabled=false;
  };
}
function labelInputs(){document.querySelectorAll('input[placeholder],textarea[placeholder]').forEach(e=>{if(!e.getAttribute('aria-label'))e.setAttribute('aria-label',e.placeholder)});document.querySelectorAll('.err').forEach(e=>e.setAttribute('role','status'))}
function clearPrivate(){E={};R={};snap={};unlocked=false;dirty=false}
async function exitAccount(){if(busy)return;try{await signOut(auth)}catch{alert('Não foi possível sair. Tente novamente.')}}
function pinScreen(){
  clearPrivate();
  const k='diario:pin:'+me.id,has=st.get(k);
  app.innerHTML=`<div class="lock"><div class="ic">${IC.lock}</div><h1>${has?'Desbloquear':'Crie seu PIN'}</h1><p class="mut" id="hi"></p>
  <input id="p1" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="PIN de 6 dígitos">
  ${has?'':'<input id="p2" type="password" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="Repita o PIN">'}
  <div class="err" id="err"></div><button class="btn" id="go">${has?'Entrar':'Salvar PIN'}</button><button class="mut u" id="so">${has?'Esqueci o PIN (sair da conta)':'Sair'}</button></div>`;
  labelInputs();$('#hi').textContent=has?'Olá, '+me.name+'.':'Este PIN bloqueia o app neste aparelho. Em outros aparelhos você entra com e-mail e senha.';
  $('#so').onclick=()=>{if(has&&!confirm('Sair da conta e redefinir o PIN deste aparelho?'))return;st.del(k);exitAccount()};
  let tries=0,until=0;const go=async()=>{
    if($('#go').disabled)return;if(Date.now()<until){$('#err').textContent='Aguarde alguns segundos para tentar novamente.';return}
    const a=$('#p1').value,err=$('#err');
    if(!/^\d{6}$/.test(a)){err.textContent='O PIN precisa ter 6 números.';return}
    $('#go').disabled=true;try{if(has){if(!await verifyPin(a,has)){tries++;if(tries>=5){until=Date.now()+30000;tries=0}err.textContent='PIN incorreto.';$('#p1').value='';$('#go').disabled=false;return}if(!has.startsWith('v2:'))st.set(k,await newPin(a))}
    else{if(a!==$('#p2').value){err.textContent='Os PINs não coincidem.';$('#go').disabled=false;return}st.set(k,await newPin(a))}
    await load();unlocked=true;sel=null;view=new Date();page='inicio';home()}
    catch(e){err.textContent='Não foi possível carregar seu diário. Verifique a conexão e tente novamente.';if($('#go'))$('#go').disabled=false}
  };
  $('#go').onclick=go;$('#p1').onkeydown=e=>{if(e.key==='Enter'&&has)go()};
}
async function newPin(p){const salt=crypto.getRandomValues(new Uint8Array(16)),raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveBits']),bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},raw,256);return 'v2:'+b64(salt)+':'+b64(new Uint8Array(bits))}
async function verifyPin(p,v){if(!v.startsWith('v2:'))return await hash(p)===v;const [,salt,expected]=v.split(':'),raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(p),'PBKDF2',false,['deriveBits']),bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:ub(salt),iterations:250000,hash:'SHA-256'},raw,256);return b64(new Uint8Array(bits))===expected}
function delScreen(){
  app.innerHTML=`<div class="lock"><div class="ic">${IC.lock}</div><h1>Excluir conta</h1><p class="mut" id="hi" style="text-align:justify;max-width:260px;margin:0 auto"></p><input id="p1" type="password" autocomplete="current-password" placeholder="Senha da conta"><div class="err" id="err"></div><button class="btn" id="go">Excluir definitivamente</button><button class="mut u" id="sw">Cancelar</button></div>`;
  labelInputs();$('#hi').textContent='Isso apaga para sempre a conta '+me.email+' e todo o seu diário na nuvem. Digite a senha da conta para confirmar.';
  $('#sw').onclick=()=>{page='conta';home()};
  $('#go').onclick=async()=>{
    const err=$('#err'),u=auth.currentUser;$('#go').disabled=true;
    try{
      await reauthenticateWithCredential(u,EmailAuthProvider.credential(u.email,$('#p1').value));
      for(const n of ['entries','reports']){const q=await getDocs(col(n));await Promise.all(q.docs.map(d=>deleteDoc(d.ref)))}
      st.del('diario:pin:'+me.id);st.del('diario:apikey');clearPrivate();await deleteUser(u);
    }catch(e){err.textContent=em(e);$('#go').disabled=false}
  };
}
function accountCard(){
  const box=$('#ac');box.innerHTML='';
  const c=el('div',{className:'sec'}),msg=el('p',{className:'mut',style:'margin:8px 0 0'});
  c.append(el('h2',0,'Conta'),el('p',{className:'mut'},me.email));
  const so=el('button',{className:'btn o'},'Sair'),dl=el('button',{className:'btn o'},'Excluir conta e dados');
  so.onclick=()=>{if(leave())exitAccount()};dl.classList.add('danger');dl.onclick=()=>{if(leave())delScreen()};c.append(so,dl);
  if(st.get('diario:e')){
    const lg=el('button',{className:'btn o'},'Importar diário antigo deste aparelho');
    lg.onclick=async()=>{if(busy||!confirm('Importar registros antigos que ainda não existem nesta conta?'))return;busy=true;const oldE={...E},oldR={...R};try{const e=JSON.parse(st.get('diario:e')||'{}'),r=JSON.parse(st.get('diario:r')||'{}');mergeE(e);mergeReports(r);await save();refresh();msg.textContent='Importação concluída. Registros existentes foram preservados.'}catch(x){E=oldE;R=oldR;msg.textContent='Não foi possível importar: '+x.message}finally{busy=false}};
    c.append(lg);
  }
  c.append(msg);box.append(el('hr'),c);
}

const NAV={inicio:['Início','<svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/></svg>'],diario:['Diário',IC.book],evolucao:['Evolução','<svg viewBox="0 0 24 24"><path d="M3 18h18M5 14l5-5 4 3 5-8"/></svg>'],conta:['Ajustes','<svg viewBox="0 0 24 24"><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></svg>']};
const datestr=k=>new Date(k+'T12:00:00').toLocaleDateString('pt-BR',{day:'numeric',month:'short'});
function leave(){return !busy&&(!dirty||confirm('Você tem alterações não salvas. Deseja descartá-las?'))}
function changePage(next){if(next===page)return;if(!leave())return;if(dirty){dirty=false;editor()}page=next;document.querySelectorAll('[data-panel]').forEach(x=>x.hidden=x.dataset.panel!==next);document.querySelectorAll('[data-nav]').forEach(x=>{if(x.dataset.nav===next)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});$('#title').textContent=next==='inicio'?'Seu espaço de cuidado':NAV[next][0];window.scrollTo(0,0)}
function selectDay(k){if(!leave())return;dirty=false;sel=k;view=new Date(k+'T12:00:00');cal();editor();showAn();monthly();changePage('diario')}
function refresh(){cal();editor();showAn();monthly();dashboard();labelInputs()}
function home(){
  sel=sel||key(new Date());
  app.innerHTML=`<div class="shell"><aside class="side"><div class="brand"><span class="brand-mark">${IC.book}</span>Diário Terapia</div>
  <nav class="nav" aria-label="Navegação principal">${Object.entries(NAV).map(([k,[n,i]])=>`<button data-nav="${k}">${i}<span>${n}</span></button>`).join('')}</nav><div class="side-foot"><p class="mut">Seu diário, no seu ritmo.</p><button class="btn o" id="sideLock">Bloquear diário</button></div></aside>
  <main class="main"><header class="row top"><div><h1 id="title"></h1><p class="mut" id="welcome"></p></div><button class="ic" id="lk" aria-label="Bloquear diário">${IC.lock}</button></header>
  <section class="panel" data-panel="inicio" id="dash"></section>
  <section class="panel" data-panel="diario" hidden><div class="journal-grid"><div class="sec"><div class="row"><button id="pv" class="ic" aria-label="Mês anterior"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2 id="mt" style="text-transform:capitalize"></h2><button id="nx" class="ic" aria-label="Próximo mês"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div><div class="cal" id="cal"></div><button class="btn o" id="today">Voltar para hoje</button></div><div class="editor-stack"><div class="sec" id="ed"></div><div id="an"></div></div></div></section>
  <section class="panel" data-panel="evolucao" hidden><div class="sec"><div class="row"><button class="ic" id="mp" aria-label="Mês anterior">‹</button><h2 id="monthLabel"></h2><button class="ic" id="mn" aria-label="Próximo mês">›</button></div><div id="trend"></div></div><div id="mr"></div></section>
  <section class="panel" data-panel="conta" hidden><div class="settings-grid"><div><div id="ac"></div><div id="themeCard" class="sec"><h2>Aparência</h2><label class="label" for="themeChoice">Tema</label><select id="themeChoice"><option value="auto">Sistema</option><option value="light">Claro</option><option value="dark">Escuro</option></select></div></div><div><div id="ak"></div><div id="bk"></div></div></div><div class="sec"><h2>Privacidade</h2><p class="mut">O diário fica no Firebase da aplicação. O acesso é vinculado à sua conta; os responsáveis pela infraestrutura podem ter acesso aos dados. Não há criptografia de ponta a ponta. O PIN é uma barreira local, não criptografia. As análises são opcionais. Ao solicitar uma análise ou relatório, você autoriza o envio do texto selecionado ao serviço Cloudflare Workers AI. Não compartilhe backups.</p></div></section>
  <p class="footnote">O Diário Terapia é um espaço de reflexão e não substitui acompanhamento psicológico ou psiquiátrico. Em situação de risco imediato, procure atendimento de emergência.</p></main></div>`;
  const current=page;page='';changePage(current);
  $('#welcome').textContent='Olá, '+me.name+'. '+new Date().toLocaleDateString('pt-BR',{day:'numeric',month:'long'});
  document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>changePage(b.dataset.nav));
  $('#lk').onclick=$('#sideLock').onclick=()=>{if(leave())pinScreen()};
  const shift=n=>{if(busy)return;view=new Date(view.getFullYear(),view.getMonth()+n,1);cal();monthly()};
  $('#pv').onclick=$('#mp').onclick=()=>shift(-1);$('#nx').onclick=$('#mn').onclick=()=>shift(1);
  $('#today').onclick=()=>selectDay(key(new Date()));
  $('#themeChoice').value=st.get('diario:theme')||'auto';$('#themeChoice').onchange=e=>{const v=e.target.value;st.set('diario:theme',v);if(v==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=v};
  refresh();backup();apiCard();accountCard();labelInputs();
}
function moodChart(box,days){box.innerHTML='';if(!days.length){box.append(el('p',{className:'mut',style:'margin-top:12px'},'Ainda não há registros de humor neste período.'));return}
 const chart=el('div',{className:'chart'});for(const k of days){const v=Number(E[k]?.mood)||0;const b=el('div',{className:'bar'}),tr=el('div',{className:'bar-track'}),f=el('div',{className:'bar-fill'});f.style.height=Math.max(0,Math.min(v,5))*20+'%';tr.append(f);b.append(el('strong',{},v?v+'/5':'—'),tr,el('span',{},k.slice(8)));b.setAttribute('aria-label',datestr(k)+': '+(v?MN[v-1]:'sem humor'));chart.append(b)}box.append(chart)}
function dashboard(){
 const box=$('#dash');box.innerHTML='';const days=Object.keys(E).sort().reverse(),month=days.filter(k=>k.startsWith(mkey(new Date()))),moods=month.map(k=>Number(E[k].mood)).filter(v=>v>=1&&v<=5);
 const hero=el('div',{className:'hero'});hero.append(el('h2',{},'Um momento para você'),el('p',{},'Reserve alguns minutos para registrar como se sente e refletir sobre o seu dia.'));const b=el('button',{className:'btn'},E[key(new Date())]?'Ver registro de hoje':'Escrever no diário');b.onclick=()=>selectDay(key(new Date()));hero.append(b);box.append(hero);
 const stats=el('div',{className:'stats'});for(const [label,value] of [['Registros neste mês',month.length],['Humor médio',moods.length?(moods.reduce((a,b)=>a+b,0)/moods.length).toFixed(1).replace('.',',')+'/5':'—'],['Total de registros',days.length]]){const c=el('div',{className:'stat'});c.append(el('span',{className:'mut'},label),el('strong',{},value));stats.append(c)}box.append(stats);
 const trend=el('div',{className:'sec'});trend.append(el('h2',{},'Últimos registros de humor'));const graph=el('div');moodChart(graph,days.slice(0,7).reverse());trend.append(graph);box.append(trend);
 const recent=el('div',{className:'sec'});recent.append(el('h2',{},'Histórico recente'));const items=el('div',{className:'recent'});if(!days.length)items.append(el('p',{className:'mut'},'Seu primeiro registro aparecerá aqui.'));for(const k of days.slice(0,5)){const btn=el('button');btn.append(el('span',{},datestr(k)),el('span',{className:'mut'},MN[(E[k].mood||0)-1]||'Sem humor'),el('span',{},'›'));btn.onclick=()=>selectDay(k);items.append(btn)}recent.append(items);box.append(recent);
}
function cal(){
  const y=view.getFullYear(),m=view.getMonth(),c=$('#cal'),tk=key(new Date());
  $('#mt').textContent=view.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});c.innerHTML='';
  ['D','S','T','Q','Q','S','S'].forEach(d=>c.append(el('div',{className:'h'},d)));
  for(let i=0;i<new Date(y,m,1).getDay();i++)c.append(el('div',{className:'d x'}));
  for(let d=1,n=new Date(y,m+1,0).getDate();d<=n;d++){
    const k=y+'-'+pad(m+1)+'-'+pad(d),b=el('button',{className:'d'+(k===sel?' sel':'')+(k===tk?' t':'')},d);
    if(E[k])b.append(el('i'));
    b.setAttribute('aria-label',datestr(k)+(E[k]?', com registro':''));b.setAttribute('aria-pressed',String(k===sel));b.onclick=()=>selectDay(k);c.append(b);
  }
}

function mergeE(src){if(!src||typeof src!=='object'||Array.isArray(src))throw Error('Backup inválido');for(const [k,x] of Object.entries(src)){if(!/^\d{4}-\d{2}-\d{2}$/.test(k)||!x||typeof x!=='object')throw Error('Entrada inválida');if(!E[k])E[k]={...x,...(x.an?{locked:true}:{})}}}
function mergeReports(src){if(!src||typeof src!=='object'||Array.isArray(src))throw Error('Backup inválido');for(const [k,x] of Object.entries(src)){if(!/^\d{4}-\d{2}$/.test(k)||!x||typeof x!=='object')throw Error('Relatório inválido');if(!R[k])R[k]=x}}

function editor(){
 const date=sel,e=E[date]||{},box=$('#ed');mood=e.mood||0;const lk=!!(e.locked||e.an);
 const dt=new Date(date+'T12:00:00').toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});box.innerHTML='';
 const h=el('h2',{style:'text-transform:capitalize'},dt),mv=el('div',{className:'moods'});
 MN.forEach((n,i)=>{const b=el('button',{title:n,className:mood===i+1?'on':'',disabled:lk});b.innerHTML=face(i);b.append(el('span',{},n));b.style.setProperty('--c',COL[i]);b.setAttribute('aria-pressed',String(mood===i+1));b.onclick=()=>{if(lk||busy)return;mood=mood===i+1?0:i+1;dirty=true;[...mv.children].forEach((c,j)=>{c.className=mood===j+1?'on':'';c.setAttribute('aria-pressed',String(mood===j+1))})};mv.append(b)});
 const ta=el('textarea',{placeholder:'Como foi seu dia? Escreva o que aconteceu, como se sentiu e o que gostaria de lembrar.',value:txtOf(e),readOnly:lk});ta.setAttribute('aria-label','Registro do dia');ta.oninput=()=>dirty=true;
 const sv=el('button',{className:'btn'},'Salvar registro'),ai=el('button',{className:'btn o'},'Salvar e analisar com IA'),msg=el('p',{className:'mut'});msg.setAttribute('role','status');
 box.append(h,el('p',{className:'mut'},'Como você está se sentindo?'),mv,el('p',{className:'label'},'Seu diário'),ta);
 if(lk){msg.textContent='Registro analisado e bloqueado para edição.';box.append(msg);return}const notice=el('p',{className:'mut',id:'daily-ai-notice'},'Ao analisar, seu texto e humor serão enviados ao Cloudflare Workers AI. O registro ficará bloqueado após a análise.');ai.setAttribute('aria-describedby',notice.id);box.append(sv,notice,ai,msg);
 async function persist(analyzeNow){
  if(busy)return;const t=ta.value.trim();if(!t){msg.textContent='Escreva sobre seu dia primeiro.';return}
  if(analyzeNow&&!AI_ENDPOINT){msg.textContent='A IA online ainda não foi configurada. Seu registro pode ser salvo normalmente.';return}
  const o={...e,mood,txt:t},previous=E[date];busy=true;sv.disabled=ai.disabled=true;ta.readOnly=true;msg.textContent='Salvando…';
  try{E[date]=o;await save();dirty=false;cal();dashboard();monthly();msg.textContent='Registro salvo na nuvem.';
   if(analyzeNow){msg.textContent='Analisando…';const analysis=await analyze(o,date);if(typeof analysis?.analise!=='string'||!analysis.analise.trim()||!Array.isArray(analysis.dicas)||!analysis.dicas.every(x=>typeof x==='string'))throw Error('Resposta de IA inválida.');const final={...o,an:analysis,locked:true};E[date]=final;try{await save()}catch(err){E[date]=o;throw err}editor();showAn();dashboard()}
  }catch(err){if(!snap['e'+date]||snap['e'+date]!==stable(o)){if(previous)E[date]=previous;else delete E[date];dirty=true;msg.textContent='Não foi possível confirmar o salvamento. Verifique a conexão e tente novamente.'}else msg.textContent='Registro salvo. A análise não foi concluída; ele continua editável. '+(err.message||'');}
  finally{busy=false;sv.disabled=ai.disabled=false;ta.readOnly=false}
 }
 sv.onclick=()=>persist(false);ai.onclick=()=>persist(true);
}
const AI_ERRORS={auth:'Sua sessão expirou. Entre novamente.',too_large:'O texto é longo demais para a análise. Reduza o texto ou salve sem análise.',rate_limit:'Limite temporário de análises atingido. Tente novamente em um minuto.',invalid_ai:'A IA não retornou uma reflexão válida. Tente novamente.',unavailable:'O serviço de IA está ocupado ou indisponível. Tente novamente mais tarde.',not_configured:'O serviço ainda não foi configurado.',invalid:'O registro não pôde ser processado.'};
async function ask(kind,text,period,mood=0){
 if(!AI_ENDPOINT)throw Error('O serviço de IA ainda não foi configurado.');
 if(!auth.currentUser)throw Error(AI_ERRORS.auth);
 const token=await auth.currentUser.getIdToken();
 const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),45000);
 try{
  const r=await fetch(AI_ENDPOINT.replace(/\/$/,'')+'/analyze',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},body:JSON.stringify({kind,text,period,mood}),signal:ctl.signal});
  const data=await r.json().catch(()=>({}));if(!r.ok)throw Error(AI_ERRORS[data.error]||AI_ERRORS.unavailable);
  if(!data.analysis||typeof data.analysis!=='object')throw Error(AI_ERRORS.invalid_ai);
  return data.analysis;
 }catch(e){if(e.name==='AbortError')throw Error('A análise demorou mais que o esperado. Tente novamente.');if(e instanceof TypeError)throw Error('Não foi possível conectar ao serviço de IA. Verifique a internet.');throw e}
 finally{clearTimeout(timeout)}
}
const analyze=(o,date)=>ask('daily',o.txt,date,Number(o.mood)||0);
// Remove marcadores duplicados da IA sem alterar os registros salvos.
function cleanListItem(x){
  if(typeof x!=='string')return '';
  return x.trim().replace(/\*\*([^*\n]+)\*\*/g,'$1').replace(/^(?:(?:[;:•●▪◦‣⁃·–—*#]+|&(?:bull|middot|#8226|#x2022);|\d+[.)](?=\s)|-(?=\s))\s*)+/iu,'').trim();
}
function list(t,a){const f=document.createDocumentFragment();if(!Array.isArray(a))return f;const items=a.map(cleanListItem).filter(Boolean);if(!items.length)return f;f.append(el('h3',0,t));const u=el('ul');items.forEach(x=>u.append(el('li',0,x)));f.append(u);return f}
function para(t,x){const f=document.createDocumentFragment();if(!x)return f;f.append(el('h3',0,t),el('p',0,x));return f}
function showAn(){
  const b=$('#an'),a=(E[sel]||{}).an;b.innerHTML='';if(!a)return;
  const c=el('div',{className:'sec rep'});c.append(el('h2',0,'Análise do dia'));
  c.append(para('Análise',a.analise||a.resumo),list('Dicas',a.dicas||a.conselhos));
  b.append(el('hr'),c);
}

function monthly(){
  const mk=mkey(view),box=$('#mr');box.innerHTML='';$('#monthLabel').textContent=view.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});moodChart($('#trend'),Object.keys(E).filter(k=>k.startsWith(mk)).sort());
  const days=Object.keys(E).filter(k=>k.startsWith(mk)).sort();if(!days.length)return;
  const c=el('div',{className:'sec rep'}),out=el('div'),ms=days.map(k=>E[k].mood).filter(Boolean);
  c.append(el('h2',0,'Relatório do mês'));
  c.append(el('p',{className:'mut'},days.length+' dias registrados'+(ms.length?' · humor médio '+(ms.reduce((a,b)=>a+b,0)/ms.length).toFixed(1)+' de 5':'')));
  const btn=el('button',{className:'btn o'},R[mk]?'Gerar novamente':'Gerar relatório do mês');
  const draw=r=>{out.innerHTML='';if(r)out.append(para('Visão geral',r.resumo),list('Padrões',r.padroes),list('Destaques',r.destaques),list('Pontos de atenção',r.atencao),list('Conselhos para o próximo mês',r.conselhos),para('Meta sugerida',r.meta))};
  draw(R[mk]);
  btn.onclick=async()=>{
    if(busy)return;if(!AI_ENDPOINT){out.append(el('p',{className:'err'},'A IA online ainda não foi configurada.'));return}busy=true;btn.disabled=true;btn.textContent='Gerando…';
    const txt=days.map(k=>`${k} | humor ${E[k].mood||'?'} | ${txtOf(E[k])}`).join('\n').slice(0,14000);
    try{const x=await ask('monthly',txt,mk);if(typeof x?.resumo!=='string'||!x.resumo.trim())throw Error('Resposta de IA inválida.');const prev=R[mk];R[mk]=x;try{await save()}catch(err){if(prev)R[mk]=prev;else delete R[mk];throw err}draw(x);btn.textContent='Gerar novamente'}
    catch(e){out.innerHTML='';out.append(el('p',{className:'err'},'Falha: '+e.message));btn.textContent='Tentar de novo'}
    busy=false;btn.disabled=false;
  };
  const notice=el('p',{className:'mut',id:'monthly-ai-notice'},'Ao gerar, os textos e humores deste mês serão enviados ao Cloudflare Workers AI (até 14.000 caracteres).');btn.setAttribute('aria-describedby',notice.id);c.append(notice,btn,out);box.append(el('hr'),c);
}

const b64=u=>{let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)},ub=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function kdf(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function enc(obj,pw){const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12)),k=await kdf(pw,salt),ct=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,new TextEncoder().encode(JSON.stringify(obj)));return JSON.stringify({app:'diario-terapia',v:1,salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(ct))})}
async function dec(txt,pw){const o=JSON.parse(txt);if(o.app!=='diario-terapia'||o.v!==1)throw 0;const k=await kdf(pw,ub(o.salt)),pt=await crypto.subtle.decrypt({name:'AES-GCM',iv:ub(o.iv)},k,ub(o.data));return JSON.parse(new TextDecoder().decode(pt))}
function backup(){
  const box=$('#bk');box.innerHTML='';
  const c=el('div',{className:'sec'}),msg=el('p',{className:'mut',style:'margin:8px 0 0'});
  c.append(el('h2',0,'Backup criptografado'),el('p',{className:'mut'},'Crie uma senha de backup com pelo menos 8 caracteres. Sem ela o arquivo não abre, e não há como recuperá-la.'));
  const pw=el('input',{type:'password',placeholder:'Senha do backup',autocomplete:'off'});
  const ex=el('button',{className:'btn'},'Exportar'),im=el('button',{className:'btn o'},'Importar'),fi=el('input',{type:'file',accept:'.json,application/json'});fi.style.display='none';
  const ok=()=>{if(pw.value.length<8){msg.textContent='A senha do backup precisa ter pelo menos 8 caracteres.';return false}return true};
  ex.onclick=async()=>{
    if(busy||!ok())return;busy=true;msg.textContent='Criptografando…';
    try{const txt=await enc({E,R,name:me.name},pw.value),a=document.createElement('a');
      a.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));a.download='diario-terapia-backup-'+key(new Date())+'.json';
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);msg.textContent='Backup exportado ✓'}
    catch(e){msg.textContent='Não foi possível exportar.'}finally{busy=false;pw.value=''}
  };
  im.onclick=()=>{if(!busy&&ok())fi.click()};
  fi.onchange=async()=>{
    const f=fi.files[0];if(!f||busy)return;busy=true;const oldE={...E},oldR={...R};msg.textContent='Descriptografando…';
    try{const o=await dec(await f.text(),pw.value);mergeE(o.E||{});mergeReports(o.R||{});
      await save();refresh();msg.textContent='Backup importado. Registros existentes foram preservados.'}
    catch(e){E=oldE;R=oldR;msg.textContent='Não foi possível importar. Confira a senha, o arquivo e a conexão.'}
    finally{busy=false;fi.value='';pw.value=''}
  };
  c.append(pw,ex,im,fi,msg);box.append(el('hr'),c);
}
function apiCard(){
 const box=$('#ak');box.innerHTML='';const c=el('div',{className:'sec'}),msg=el('p',{className:'mut'});msg.setAttribute('role','status');
 c.append(el('h2',{},'Reflexões com IA online'),el('p',{className:'mut'},'O diário usa um serviço de IA autenticado pela sua conta. Não é necessário informar uma chave privada. O envio do texto é sempre opcional.'));
 const status=el('p',{className:'privacy-note'},AI_ENDPOINT?'Verifique a disponibilidade do serviço.':'Serviço aguardando configuração pelo administrador. Você pode salvar seu diário sem IA.');
 c.append(status);
 if(AI_ENDPOINT){const check=el('button',{className:'btn o'},'Verificar conexão com a IA');check.onclick=async()=>{check.disabled=true;status.textContent='Verificando…';try{const r=await fetch(AI_ENDPOINT.replace(/\/$/,'')+'/health',{cache:'no-store',signal:AbortSignal.timeout(10000)});const d=await r.json();status.textContent=r.ok&&d.ok?'Serviço online. A disponibilidade do modelo depende da cota de uso.':'Serviço indisponível. Tente mais tarde.'}catch{status.textContent='Não foi possível conectar ao serviço.'}finally{check.disabled=false}};c.append(check)}
 if(st.get('diario:apikey')){const legacy=el('button',{className:'btn o'},'Remover chave antiga deste aparelho');legacy.onclick=()=>{st.del('diario:apikey');legacy.remove();msg.textContent='Chave antiga removida do navegador.'};c.append(legacy)}
 c.append(el('p',{className:'mut'},'A IA produz sugestões de reflexão, não diagnósticos ou atendimento psicológico. Em situação de risco imediato procure ajuda presencial.'),msg);box.append(c);
}
if(NOCFG)app.innerHTML='<div class="lock"><h1>Configuração pendente</h1><p class="mut" style="text-align:justify">Preencha o arquivo firebase-config.js com os dados do seu projeto Firebase. Veja o README.</p></div>';
else{
  app.innerHTML='<div class="lock"><p class="mut">Carregando…</p></div>';
  onAuthStateChanged(auth,async u=>{busy=false;
    if(!u){me=null;clearPrivate();authScreen('login');return}
    me={id:u.uid,name:u.displayName||u.email.split('@')[0],email:u.email};pinScreen();
  });
}
