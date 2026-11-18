# B2 — Testes end-to-end com IA e Playwright

| Arquivo | O que é |
|---------|---------|
| [PLANO.md](PLANO.md) | Os 3 testes: passos e resultado esperado |
| [PROMPT.md](PROMPT.md) | Texto para colar no Claude Code durante a gravação |
| `resultado-testes-e2e.md` | Gerado pela IA no fim da execução (**entregar no AVA**) |
| `evidencias/` | Screenshots que a IA salva em cada teste |
| [video.txt](video.txt) | Link do vídeo (**entregar no AVA**) |

A IA (Claude Code) controla o navegador pelo **Playwright MCP**, configurado em
[`.mcp.json`](../../.mcp.json) na raiz do projeto (Microsoft Edge, 1280×800).
O pacote fica instalado em `node_modules` (devDependency da raiz), então rode
`npm install` na raiz antes da primeira vez.

## Roteiro da gravação

Veja [ROTEIRO-VIDEO.md](ROTEIRO-VIDEO.md).

## Entrega no AVA (individual)

1. `resultado-testes-e2e.md`
2. `video.txt` com o link do vídeo. Suba no YouTube como **Não listado** ou no
   Google Drive com **"Qualquer pessoa com o link"**, e teste o link numa aba
   anônima antes de entregar.
