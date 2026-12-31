import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler,verifyToken,validateAI} from './index.mjs';
const project='diario-terapia-app',origin='https://3rdgames.github.io',url='https://example.workers.dev/analyze';
const keypair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',keypair.publicKey),kid:'test-key',alg:'RS256'};
const now=Math.floor(Date.now()/1000),claims={iss:'https://securetoken.google.com/'+project,aud:project,sub:'test-user',iat:now,auth_time:now,exp:now+3600};
const b64=x=>Buffer.from(typeof x==='string'?x:JSON.stringify(x)).toString('base64url');
const sign=async(p=claims,h={alg:'RS256',kid:'test-key'})=>{const data=b64(h)+'.'+b64(p),sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keypair.privateKey,new TextEncoder().encode(data));return data+'.'+Buffer.from(sig).toString('base64url')};
const fakeKeys=async()=>Response.json({keys:[jwk]},{headers:{'cache-control':'max-age=300'}});
const token=await sign();
test('Firebase: assinatura RSA e claims; rejeita adulteração, expiração e projeto diferente',async()=>{
 assert.equal(await verifyToken(token,project,fakeKeys),'test-user');
 await assert.rejects(verifyToken(await sign({...claims,exp:now-1}),project,fakeKeys));
 await assert.rejects(verifyToken(await sign({...claims,aud:'outro'}),project,fakeKeys));
 const [h,p,s]=token.split('.');await assert.rejects(verifyToken(h+'.'+b64({...claims,sub:'outro'})+'.'+s,project,fakeKeys));
 await assert.rejects(verifyToken(await sign(claims,{alg:'none',kid:'test-key'}),project,fakeKeys));
});
const daily={analise:'Reflexão fictícia.',dicas:['Pausa','Escrever','Conversar']};
const monthly={resumo:'Mês de teste.',padroes:[],destaques:[],atencao:[],conselhos:['Pausa'],meta:'Registrar um pensamento.'};
let calls=0,limit=true,aiResponse=daily,fail=false;
const env={FIREBASE_PROJECT_ID:project,ALLOWED_ORIGIN:origin,AI_LIMIT:{limit:async()=>({success:limit})},AI:{run:async(_m,{messages,response_format})=>{calls++;assert(messages[0].role==='system');assert.equal(response_format.type,'json_schema');if(fail)throw Error('request error');return {response:aiResponse}}}};
const api=createHandler((t,p)=>verifyToken(t,p,fakeKeys));
const request=(body,opts={})=>new Request(url,{method:'POST',headers:{'content-type':'application/json',origin,authorization:'Bearer '+token,...opts},body:JSON.stringify(body)});
const data={kind:'daily',text:'Registro fictício.',mood:3,period:'2026-12-30'};
test('CORS e autenticação bloqueiam requisições indevidas sem chamar a IA',async()=>{
 const pre=await api.fetch(new Request(url,{method:'OPTIONS',headers:{origin}}),env);assert.equal(pre.status,204);assert.equal(pre.headers.get('access-control-allow-origin'),origin);
 assert.equal((await api.fetch(request(data,{origin:'https://evil.example'}),env)).status,403);
 assert.equal((await api.fetch(request(data,{authorization:'Bearer invalid'}),env)).status,401);
 assert.equal(calls,0);
});
test('Análise completa diária e mensal; resposta não é armazenada nem cacheada',async()=>{
 const res=await api.fetch(request(data),env);assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'no-store');assert.deepEqual(await res.json(),{analysis:daily});
 aiResponse=monthly;const r=await api.fetch(request({kind:'monthly',text:'Registro fictício.',period:'2026-12'}),env);assert.equal(r.status,200);assert.deepEqual(await r.json(),{analysis:monthly});
});
test('Limites de tamanho, campos, frequência, respostas inválidas e indisponibilidade',async()=>{
 assert.equal((await api.fetch(request({...data,text:'x'.repeat(12001)}),env)).status,413);
 assert.equal((await api.fetch(request({...data,mood:9}),env)).status,400);
 limit=false;assert.equal((await api.fetch(request(data),env)).status,429);limit=true;
 aiResponse={analise:'sem dicas'};assert.equal((await api.fetch(request(data),env)).status,502);
 fail=true;assert.equal((await api.fetch(request(data),env)).status,502);fail=false;
 assert.equal((await api.fetch(new Request('https://example.workers.dev/health',{headers:{origin}}),env)).status,200);
 assert.equal((await api.fetch(new Request('https://example.workers.dev/health',{headers:{origin}}),{...env,AI:null})).status,503);
 assert.deepEqual(validateAI({response:JSON.stringify(daily)},'daily'),daily);
});
