# Diário Terapia — v2

Diário pessoal responsivo em português brasileiro. A versão v2 mantém o Firebase existente e os documentos em `users/{uid}/entries/{YYYY-MM-DD}` e `users/{uid}/reports/{YYYY-MM}`. Não há migração destrutiva nem alteração de configuração de produção.

## Funcionalidades

- Cadastro, login por e-mail e senha, recuperação de senha e PIN local de seis dígitos.
- Início com resumo de registros, humor médio e histórico; diário com calendário e cinco humores; evolução mensal com gráfico e relatório opcional.
- Salvar sem IA; análises diárias e mensais com aviso junto ao botão e autorização pelo próprio clique antes do envio ao Cloudflare Workers AI. Dias analisados ficam bloqueados.
- Backup AES-GCM com PBKDF2, compatível com o formato v1. Importação de backup e diário local antigo não substitui registros já existentes.
- Tema claro, escuro ou do sistema; instalação pelo menu do navegador; interface adaptativa.
- Conta, saída e exclusão com reautenticação.

## Segurança e privacidade

- Configuração pública do Firebase Web não é uma credencial de administrador. As regras precisam estar publicadas no Firestore para limitar acesso ao UID autenticado. Não armazene chaves privadas no repositório.
- PIN local com PBKDF2 e sal aleatório, migração automática de hash legado após PIN correto, limitação local de tentativas. O PIN é uma proteção de interface, não um mecanismo de autenticação do servidor nem criptografia dos registros.
- A versão online usa um Worker autenticado por token de ID do Firebase. Não há chave privada de IA no navegador. A chave antiga pode ser removida em Ajustes. O backend limita chamadas por UID (3/minuto por localização Cloudflare, limite aproximado), valida entradas e não registra textos. Mantenha o plano gratuito ou configure controles de gasto antes de adotar plano pago.
- Textos enviados voluntariamente à IA são processados pelo Cloudflare Workers AI com Llama 3.3 70B. O Worker não grava textos nem respostas; a interface salva as análises válidas no Firestore. Confira as condições de privacidade do provedor antes do lançamento.
- O armazenamento do diário no Firestore não tem criptografia de ponta a ponta. Administradores do projeto podem acessar registros. Não declare conformidade integral com a LGPD sem avaliação jurídica/técnica e política de privacidade adequada ao uso real.
- Escritas usam transações para detectar versões conflitantes entre dispositivos. A interface não afirma sucesso se o servidor rejeitar a operação. A importação é limitada a 450 documentos alterados por transação; backups maiores precisam de processo de importação em lotes.
- CSP limita origens de scripts e conexões; não há analytics novo. Bibliotecas Firebase são carregadas de CDN; a versão v2 demanda conexão para autenticar/sincronizar, não oferece funcionamento offline.
- Exclusão é irreversível e exige senha. Se ocorrer uma falha de rede durante o processo, parte dos documentos pode ser excluída antes da conta; repita após verificar a conexão. Backups baixados e dados já enviados a terceiros não são apagados automaticamente.
- O app não é atendimento clínico nem oferece diagnósticos.

## Testar

```sh
node --check app.js
node tests/unit.cjs
node --test worker/index.test.mjs
npm install --no-save --package-lock=false playwright@1.58.2
npx playwright install chromium
node tests/smoke.cjs
```

Os testes usam Firebase e Workers AI simulados, sem consumir créditos, ler diários reais ou excluir contas reais. Execute testes de integração adicionais em um projeto de homologação antes da produção: criação/login/recuperação, regras entre dois usuários, análise com conta de teste, sincronização entre dispositivos, importação de backup v1 e exclusão.

## Publicar com segurança

1. Backup do código original: branch `backup/pre-redesign-2026-12-30`. Nova versão: `redesign/diario-terapia-v2`.
2. Verificar os testes e revisar o pull request. Exportar backup criptografado dos próprios registros, se necessário.
3. Conferir as regras atuais na Firebase Console; publicar a versão revisada de `firestore.rules` **somente após testar com o emulador/homologação**. O commit no GitHub não altera regras do Firebase.
4. Confirmar o domínio autorizado no Firebase Authentication, implantar o Worker seguindo worker/README.md e testar o endpoint real.
5. Após aprovação, fazer merge para `main`. GitHub Settings → Pages → Deploy from a branch → main → / (root).
6. Verificar https://3rdgames.github.io/diarioterapia/ em navegadores móveis e desktop usando conta de teste. Para rollback, reverta o merge e revise separadamente regras do Firebase.

Nenhum segredo de API, PIN, senha ou diário deve ser enviado ao GitHub.
