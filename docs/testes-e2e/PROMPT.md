# Prompt para colar no Claude Code (durante a gravação)

Abra uma sessão **nova** do Claude Code na pasta do DevLog (para carregar o
Playwright MCP do `.mcp.json`) e cole o texto abaixo:

---

Você é um testador de QA. Use **somente as ferramentas do Playwright MCP**
(browser_navigate, browser_snapshot, browser_click, browser_type,
browser_take_screenshot etc.) para testar visualmente o DevLog em
http://localhost:3000. Não leia o código-fonte e não use scripts: interaja com
a tela como um usuário faria.

Execute, na ordem, os 3 testes descritos em `docs/testes-e2e/PLANO.md`
(pode ler esse arquivo). Regras:

1. No Teste 1, crie um usuário novo com email `e2e-<data e hora atual>@devlog.test`
   e uma senha de teste gerada por você. Use esse mesmo usuário nos testes 2 e 3.
2. Antes de cada ação, diga em uma frase o que vai fazer; depois, confira na tela
   se o resultado esperado aconteceu.
3. Tire um screenshot ao final de cada teste e salve em
   `docs/testes-e2e/evidencias/teste-<n>.png`.
4. Se algo não sair como esperado, não corrija o sistema: registre a falha e siga.

Ao terminar, crie o arquivo `docs/testes-e2e/resultado-testes-e2e.md` com:
- data/hora, ambiente e navegador;
- para cada teste: objetivo, passos executados, resultado esperado × obtido,
  status (✅ Passou / ❌ Falhou) e o screenshot;
- um resumo final (quantos passaram) e observações de usabilidade que você notou.
Não escreva a senha no relatório.
