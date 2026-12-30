# Serviço de IA online — Diário Terapia

A análise diária e mensal é executada pelo Cloudflare Workers AI, via binding nativo `AI`. Não há chave de IA no aplicativo GitHub Pages. O serviço recebe apenas o texto selecionado, metadados necessários à análise e um ID token Firebase para confirmar que o usuário está autenticado. Não há leitura ou escrita direta no Firestore pelo Worker.

## Implantação

O Worker dedicado foi publicado manualmente no Cloudflare, sem conceder autorização ampla à integração GitHub e sem adicionar segredos no repositório. Endpoint: `https://diario-terapia-ai.contato3rd.workers.dev`. A configuração inclui o binding `AI`, o limitador `AI_LIMIT`, variáveis `FIREBASE_PROJECT_ID` e `ALLOWED_ORIGIN` e logs desativados. Para futuras versões, use `cd worker && npx wrangler deploy` com credenciais autorizadas e escopo restrito ao Worker.

Validação: `/health` respondeu `ok: true` na URL pública; a inferência diária em prévia produziu JSON válido com uma análise e três sugestões, usando exclusivamente texto fictício. A versão temporária de teste foi substituída pela versão protegida antes do deploy. Teste real na prévia com conta descartável Firebase: token emitido pelo projeto real, POST sem token 401, origem indevida 403, análise diária 200 com exatamente três dicas, CORS correto, relatório mensal 200 com resumo, conta descartável excluída. A versão ativa final respondeu `ok: true`. A validação visual do frontend completo depende do workflow de smoke test; não houve uso de dados reais. Não use registros reais durante testes.

O endpoint é `POST /analyze` (Authorization Bearer com ID token Firebase, JSON com kind, text, period, mood). `GET /health` não revela dados do usuário ou credenciais. O backend valida assinatura RS256, emissor, audiência e expiração, além dos campos e tamanho do texto. A verificação não verifica revogação do token imediatamente. A chave pública do Firebase usa cache com TTL. A política CORS limita chamadas de navegador à origem GitHub Pages; autenticação e rate limit são controles independentes. O limite é aproximado, não impede abuso distribuído, e não substitui monitoramento de custo e política de acesso.

O modelo é `@cf/meta/llama-3.3-70b-instruct-fp8-fast`, com saída JSON validada. A IA é apoio reflexivo, não diagnóstico nem tratamento. O texto do diário é transmitido à Cloudflare quando o usuário consente; o Worker não registra dados e não usa AI Gateway. O Firebase permanece inalterado.

## Testes

```sh
node --test worker/index.test.mjs
```

Testes locais usam chave RSA e provedor fictícios. Confirme conexão real, cota, modelo e regras no ambiente de homologação antes da publicação.
