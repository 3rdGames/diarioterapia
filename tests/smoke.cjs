// Testes isolados: nenhum dado real, credencial ou serviço remoto é utilizado.
// Execute com Node 20+, Playwright e Chromium: node tests/smoke.cjs
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const server=http.createServer((req,res)=>{const p=path.join(root,req.url==='/'?'index.html':req.url.split('?')[0]);if(!p.startsWith(root)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404);return res.end()}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'})[path.extname(p)]||'text/plain');res.end(fs.readFileSync(p))});
const auth=`
const u={uid:'test-user',email:'teste@example.invalid',displayName:'Pessoa Teste',getIdToken:async()=> 'token-teste'};
const a={currentUser:null};let cb;export const getAuth=()=>a;
export function onAuthStateChanged(a,f){cb=f;queueMicrotask(()=>f(null))}
export async function signInWithEmailAndPassword(a,e,p){if(p!=='senha-teste')throw {code:'auth/invalid-credential'};a.currentUser=u;cb(u)}
export async function createUserWithEmailAndPassword(a,e,p){a.currentUser=u;cb(u);return {user:u}}
export async function updateProfile(u,o){Object.assign(u,o)}
export async function sendPasswordResetEmail(){window.resetRequested=true}
export async function signOut(a){a.currentUser=null;cb(null)}
export async function deleteUser(){window.deleted=true;await signOut(a)}
export async function reauthenticateWithCredential(u,c){if(c.password!=='senha-teste')throw {code:'auth/wrong-password'}}
export const EmailAuthProvider={credential:(email,password)=>({email,password})};
`;
const db=`
window.mockDB={'entries/2026-01-02':{day:'Entrada legada',mood:3,an:{resumo:'Reflexão histórica',conselhos:['Respirar']}},'reports/2026-01':{resumo:'Resumo histórico'}};window.dbReads=0;
export const getFirestore=()=>({});export const collection=(db,users,uid,n)=>n;export const doc=(db,users,uid,n,k)=>n+'/'+k;
const snap=(k)=>({id:k.split('/')[1],ref:k,data:()=>structuredClone(window.mockDB[k]),exists:()=>Object.hasOwn(window.mockDB,k)});
export async function getDocs(n){window.dbReads++;const docs=Object.keys(window.mockDB).filter(k=>k.startsWith(n+'/')).map(snap);return {docs,forEach:f=>docs.forEach(f)}}
export async function runTransaction(db,f){if(window.failWrite)throw Error('falha simulada');const pending=[];await f({get:async k=>snap(k),set:(k,o)=>pending.push([k,o])});for(const [k,o] of pending)window.mockDB[k]=structuredClone(o)}
export async function deleteDoc(k){delete window.mockDB[k]}
`;
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{
 browser=await chromium.launch({headless:true,...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844},acceptDownloads:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));const dialogs=[];page.on('dialog',d=>{dialogs.push(d.message());d.accept()});
 await page.route('https://www.gstatic.com/firebasejs/**',r=>r.fulfill({contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:r.request().url().includes('firebase-auth')?auth:r.request().url().includes('firebase-firestore')?db:'export const initializeApp=()=>({});'}));
 let calls=0;await page.route('https://diario-terapia-ai.contato3rd.workers.dev/**',r=>{const headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});if(r.request().url().endsWith('/health'))return r.fulfill({contentType:'application/json',headers,body:JSON.stringify({ok:true})});calls++;const monthly=JSON.parse(r.request().postData()).kind==='monthly';return r.fulfill({contentType:'application/json',headers,body:JSON.stringify({analysis:monthly?{resumo:'Relatório fictício',conselhos:['; Pausa']}:{analise:'Reflexão fictícia',dicas:['; Pausa','• Escrever','3. Conversar']}})})});
 await page.goto('http://127.0.0.1:'+server.address().port);
 const click=t=>page.getByRole('button',{name:t,exact:true}).click(), visible=async s=>{await page.getByText(s,{exact:false}).first().waitFor({state:'visible'})};
 await visible('Entre para acessar');await click('Esqueci minha senha');await page.locator('#em').fill('teste@example.invalid');await click('Enviar link de recuperação');await visible('enviamos o link');await click('Voltar');await click('Criar conta');await page.locator('#nm').fill('Teste');await page.locator('#em').fill('teste@example.invalid');await page.locator('#p1').fill('123');await page.locator('#p2').fill('123');await click('Criar conta');await visible('pelo menos 8');await click('Voltar');await page.locator('#em').fill('teste@example.invalid');await page.locator('#p1').fill('errada');await click('Entrar');await visible('incorretos');await page.locator('#p1').fill('senha-teste');await click('Entrar');await visible('Crie seu PIN');assert.equal(await page.evaluate(()=>window.dbReads),0);
 await page.locator('#p1').fill('123456');await page.locator('#p2').fill('123456');await click('Salvar PIN');await visible('Um momento para você');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await click('Escrever no diário');await click('Bom');await page.locator('textarea').fill('Texto de teste, não pessoal.');await click('Salvar registro');await visible('Registro salvo na nuvem');assert.equal(calls,0);
 await page.locator('textarea').fill('Alteração de teste');await page.evaluate(()=>window.failWrite=true);await click('Salvar registro');await visible('Não foi possível confirmar');await page.evaluate(()=>window.failWrite=false);await click('Salvar registro');await visible('Registro salvo na nuvem');
 await click('Ajustes');await click('Verificar conexão com a IA');await visible('Serviço online');assert.equal(await page.evaluate(()=>localStorage.getItem('diario:apikey')),null);
 await click('Diário');await visible('Ao analisar, seu texto e humor');const beforeAnalysisDialogs=dialogs.length;await click('Salvar e analisar com IA');await visible('Reflexão fictícia');assert.deepEqual(await page.locator('#an li').allTextContents(),['Pausa','Escrever','Conversar']);assert.equal(dialogs.length,beforeAnalysisDialogs);assert.equal(await page.locator('textarea').getAttribute('readonly'),'');assert(calls>0);
 await click('Evolução');await visible('Ao gerar, os textos e humores');await click('Gerar relatório do mês');await visible('Relatório fictício');assert.deepEqual(await page.locator('#mr li').allTextContents(),['Pausa']);assert.equal(dialogs.length,beforeAnalysisDialogs);
 await click('Ajustes');await page.locator('#themeChoice').selectOption('dark');assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 await page.getByPlaceholder('Senha do backup').fill('senha-backup');const download=page.waitForEvent('download');await click('Exportar');const file=await download;await visible('Backup exportado');const local=await file.path();const encrypted=JSON.parse(fs.readFileSync(local));assert.equal(encrypted.app,'diario-terapia');assert(!JSON.stringify(encrypted).includes('Alteração de teste'));
 await page.getByPlaceholder('Senha do backup').fill('senha-incorreta');await page.locator('input[type=file]').setInputFiles(local);await visible('Não foi possível importar');await page.getByPlaceholder('Senha do backup').fill('senha-backup');await page.locator('input[type=file]').setInputFiles(local);await visible('Backup importado');
 await page.getByRole('button',{name:'Bloquear diário',exact:true}).first().click();await visible('Desbloquear');await page.locator('#p1').fill('000000');await click('Entrar');await visible('PIN incorreto');await page.locator('#p1').fill('123456');await click('Entrar');await visible('Um momento para você');
 await click('Ajustes');await visible('Não é necessário informar uma chave privada');await click('Excluir conta e dados');await visible('Excluir definitivamente');await page.locator('#p1').fill('senha-teste');await click('Excluir definitivamente');await visible('Entre para acessar');assert.equal(await page.evaluate(()=>Object.keys(window.mockDB).length),0);
 assert.deepEqual(errors,[]);console.log('PASS: recuperação, validação de cadastro/login, PIN, isolamento antes do PIN, diário, erro de escrita, IA com aviso discreto e dicas limpas, bloqueio após análise, relatório mensal, tema, backup AES-GCM e senha incorreta, exclusão e layout móvel.');
 }finally{await browser?.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
