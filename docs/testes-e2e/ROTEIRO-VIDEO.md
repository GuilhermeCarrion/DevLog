# Roteiro do vídeo (~6–8 min)

## Antes de gravar (fora do vídeo)

1. Abra o **Docker Desktop** e espere ficar verde.
2. Suba o sistema, cada comando num terminal (na pasta do DevLog):
   ```bash
   docker compose up -d postgres
   ```
   ```bash
   cd apps/api && npm run start:dev
   ```
   ```bash
   cd apps/web && npm run dev
   ```
3. **Aqueça as telas:** abra `http://localhost:3000`, entre com qualquer conta e
   visite Projetos, a página de um projeto e Carteira. Saia (logout) no fim.
   *(Evita o "Compiling…" travando o vídeo.)*
4. Abra uma **sessão nova do Claude Code** na pasta do DevLog. Se ele perguntar
   sobre o servidor `playwright`, aprove. Digite `/mcp` e confira que o
   `playwright` aparece **conectado**.
5. Deixe a tela organizada: Claude Code de um lado; o Edge abre sozinho do outro.
   Feche notificações e abas com dados pessoais.

## Gravando

| Tempo | O que fazer | O que falar (sugestão) |
|-------|-------------|------------------------|
| 0:00 | `Win + Alt + R` para começar a gravar. Mostre o DevLog aberto. | "Este é o DevLog, sistema de registro de projetos, tasks, sessões e finanças. Vou testá-lo de ponta a ponta usando IA com Playwright." |
| 0:30 | Abra o `PLANO.md` rapidamente. | "Defini 3 testes: cadastro e login, projeto com task, e lançamento na carteira." |
| 1:00 | Mostre o `.mcp.json`. | "O Claude Code controla o navegador pelo Playwright MCP: ele lê a tela, decide onde clicar e confere o resultado, sem script pronto." |
| 1:30 | Cole o texto do `PROMPT.md` no Claude Code e envie. Aprove as permissões que ele pedir. | "Agora a IA vai executar os testes sozinha." |
| 2:00 | **Teste 1** rodando: o Edge abre e cria a conta. | "Ela cria um usuário novo, sai, tenta acessar uma página protegida, erra a senha de propósito e entra de novo." |
| ~3:30 | **Teste 2** rodando. | "Agora cria um projeto e uma task, muda o status para Em andamento e recarrega para conferir que foi salvo." |
| ~5:00 | **Teste 3** rodando. | "Por fim, lança um gasto de R$ 150 na carteira e confere se os totais mudaram." |
| ~6:00 | Abra o `resultado-testes-e2e.md` gerado e role pelos 3 testes. | "Aqui está a síntese que a IA gerou: passos, esperado × obtido e status de cada teste." |
| ~7:00 | Pare a gravação (`Win + Alt + R`). | "Os três testes passaram. Obrigado." |

> Se a IA travar ou errar algo, **não pare**: explique o que aconteceu. Uma
> falha registrada também é resultado de teste.

## Depois de gravar

1. O vídeo fica em `Vídeos\Capturas`. Suba no YouTube como **Não listado** ou
   no Google Drive com **"Qualquer pessoa com o link"**.
2. Abra o link numa **aba anônima** para confirmar que está acessível.
3. Cole o link em `video.txt`.
4. Entregue no AVA: `resultado-testes-e2e.md` + `video.txt`.
5. Opcional: apague o usuário `e2e-...@devlog.test` criado no teste.
