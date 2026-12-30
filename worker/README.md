# Serviço de IA online — Diário Terapia

A análise diária e mensal é executada pelo Cloudflare Workers AI, via binding nativo `AI`. Não há chave de IA no aplicativo GitHub Pages. O serviço recebe apenas o texto selecionado, metadados necessários à análise e um ID token Firebase para confirmar que o usuário está autenticado. Não há leitura ou escrita direta no Firestore pelo Worker.

## Ativação

1. Use a conta Cloudflare que administrará o app. Mantenha o plano gratuito para evitar cobrança por excedentes. Confira a cota diária do Workers AI e sua política de uso antes de avançar.
2. No dashboard em **Workers & Pages → Create**, escolha a conexão com GitHub, repositório `3rdGames/diarioterapia`, branch `redesign/diario-terapia-v2`. Selecione `worker` como diretório raiz e use `npx wrangler deploy` como comando de deploy, ou use a alternativa CLI:
   ```sh
   cd worker
   npx wrangler login
   npx wrangler deploy
   ```
3. O arquivo `wrangler.toml` configura o modelo, binding Workers AI, limite aproximado de três análises por minuto por UID/location, projeto Firebase e origem de navegador permitida. Não inclua segredo no Git.
4. Copie o endereço público **real** do Worker exibido no deploy. Abra `<endereço>/health` para conferir que as bindings estão configuradas; essa chamada não executa IA nem usa o diário.
5. Defina o endereço público em `../ai-config.js` no repositório e ajuste a política CSP em `../index.html` para restringir a origem ao endereço específico do Worker. Não use endereço presumido.
6. Execute o teste com uma conta de homologação do Firebase e texto fictício. Aplique as regras revisadas em ambiente de homologação. Após validação, faça merge do PR para publicar pelo GitHub Pages.
7. Não utilize as credenciais reais de usuários nem registros sensíveis durante testes; se a cota gratuita acabar, a IA deve indicar indisponibilidade e o diário continua utilizável.

O endpoint é `POST /analyze` (Authorization Bearer com ID token Firebase, JSON com kind, text, period, mood). `GET /health` não revela dados do usuário ou credenciais. O backend valida assinatura RS256, emissor, audiência e expiração, além dos campos e tamanho do texto. A verificação não verifica revogação do token imediatamente. A chave pública do Firebase usa cache com TTL. A política CORS limita chamadas de navegador à origem GitHub Pages; autenticação e rate limit são controles independentes. O limite é aproximado, não impede abuso distribuído, e não substitui monitoramento de custo e política de acesso.

O modelo é `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, com saída JSON validada. A IA é apoio reflexivo, não diagnóstico nem tratamento. O texto do diário é transmitido à Cloudflare quando o usuário consente; o Worker não registra dados e não usa AI Gateway. O Firebase permanece inalterado.

## Testes

```sh
node --test worker/index.test.mjs
```

Testes locais usam chave RSA e provedor fictícios. Confirme conexão real, cota, modelo e regras no ambiente de homologação antes da publicação.
