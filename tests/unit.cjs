// Testa a criptografia real e a compatibilidade de dados legados sem Firebase.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const code=fs.readFileSync(require('node:path').join(__dirname,'../app.js'),'utf8').replace(/^import .*;$/gm,'').split('if(NOCFG)app.innerHTML')[0];
const ctx=vm.createContext({document:{querySelector:()=>({}),documentElement:{dataset:{}}},firebaseConfig:{apiKey:'COLE'},localStorage:{getItem:()=>null},crypto:globalThis.crypto,TextEncoder,TextDecoder,Uint8Array,btoa,atob,console});
vm.runInContext(code,ctx);
for(const [input,expected] of [['; Respire.','Respire.'],['• ; - Faça uma pausa.','Faça uma pausa.'],['2. Escreva; depois descanse.','Escreva; depois descanse.'],['&bull; Converse.','Converse.'],['  **Reflita**','Reflita'],['-5 minutos','-5 minutos'],[';', ''],['Autocuidado: respire.','Autocuidado: respire.']]) assert.equal(vm.runInContext('cleanListItem('+JSON.stringify(input)+')',ctx),expected);
(async()=>{
 const result=await vm.runInContext(`(async()=>{
  const pin=await newPin('123456'),other=await newPin('123456');
  const old=await hash('123456');
  const data={E:{'2026-01-01':{txt:'Teste',mood:4}},R:{}};
  const encrypted=await enc(data,'senha-segura'),decoded=await dec(encrypted,'senha-segura');
  let wrong=false;try{await dec(encrypted,'outra-senha')}catch{wrong=true}
  E={'2026-01-01':{txt:'existente',locked:true}};
  mergeE({'2026-01-01':{txt:'não sobrescrever'},'2026-01-02':{day:'legado',an:{resumo:'R'}}});
  return {correct:await verifyPin('123456',pin),wrongPin:await verifyPin('000000',pin),salt:pin!==other,legacy:await verifyPin('123456',old),backup:decoded.E['2026-01-01'].txt,wrong,merge:E['2026-01-01'].txt,locked:E['2026-01-02'].locked,legacyText:txtOf(E['2026-01-02']),plaintext:encrypted.includes('Teste')};
 })()`,ctx);
 assert.equal(result.correct,true);assert.equal(result.wrongPin,false);assert.equal(result.salt,true);assert.equal(result.legacy,true);assert.equal(result.backup,'Teste');assert.equal(result.wrong,true);assert.equal(result.merge,'existente');assert.equal(result.locked,true);assert.equal(result.legacyText,'legado');assert.equal(result.plaintext,false);
 console.log('PASS: 10 verificações de PIN, criptografia AES-GCM e compatibilidade de registros antigos.');
})().catch(e=>{console.error(e);process.exitCode=1});
