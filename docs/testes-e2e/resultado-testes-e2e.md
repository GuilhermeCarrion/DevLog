# Resultado dos testes end-to-end — DevLog

- **Data/hora:** 28/11/2026, 16:27–16:31 (horário local)
- **Ambiente:** local — web `http://localhost:3000`, API `http://localhost:3001`
- **Navegador:** Microsoft Edge (canal `msedge`), viewport 1280×800, controlado pelo Playwright MCP
- **Executor:** Claude Code, interagindo apenas pela tela (snapshot de acessibilidade + screenshots), sem ler código-fonte nem rodar scripts
- **Usuário de teste:** `e2e-20261128-162709@devlog.test` (nome "Usuário E2E"; senha omitida)
- **Plano seguido:** [PLANO.md](PLANO.md)

---

## Teste 1 — Cadastro, logout e login — ✅ Passou

**Objetivo:** garantir que um usuário novo consegue criar conta, sair e voltar a entrar, e que a área logada fica protegida.

| # | Passo executado | Esperado | Obtido | Status |
|---|-----------------|----------|--------|--------|
| 1 | Abri `/registro` | Formulário com Nome, Email e Senha | Card "Criar conta" com os campos Nome, Email e Senha (placeholder "mínimo 6 caracteres") | ✅ |
| 2 | Preenchi "Usuário E2E", email único e senha de teste, cliquei em **Criar conta** | Vai para `/` logado | Foi para `/`; sidebar mostra "Usuário E2E" e o email; saudação "Boa tarde, Usuário" | ✅ |
| 3 | Cliquei em **Sair** (ícone no rodapé da sidebar) | Volta para `/login` | Foi para `/login` | ✅ |
| 4 | Abri `/carteira` deslogado | Vai para `/login` | Foi para `/login` cerca de 1–2 s depois (redirecionamento feito no navegador) | ✅ |
| 5 | Entrei com email certo e senha errada | Mensagem de erro, continua em `/login` | Mensagem "Email ou senha inválidos", continua em `/login` | ✅ |
| 6 | Entrei com a senha correta | Vai para a home logado | Foi para `/` logado como "Usuário E2E" | ✅ |

![Teste 1](evidencias/teste-1.png)

## Teste 2 — Projeto e task — ✅ Passou

**Objetivo:** validar o fluxo principal: organizar trabalho em projetos e tasks.

| # | Passo executado | Esperado | Obtido | Status |
|---|-----------------|----------|--------|--------|
| 1 | Na home, cliquei em **Novo Projeto** | Abre o diálogo "Novo projeto" | Diálogo "Novo projeto" com Nome, Descrição, Tags | ✅ |
| 2 | Nome "Projeto E2E", descrição "Criado pelo teste automatizado", **Criar** | Card aparece na lista | Card "Projeto 01 · Projeto E2E" com a descrição | ✅ |
| 3 | Abri o projeto | Página do projeto com aba de tasks | `/projetos/<id>` com a aba **Tasks** selecionada ("Nenhuma task.") | ✅ |
| 4 | **Nova task**, título "Escrever testes E2E", prioridade Alta, **Criar** | Task na lista com status Backlog | Task em "Sem grupo" com os selos **Backlog** e **Alta**, progresso 0% | ✅ |
| 5 | Cliquei na task, mudei Status para **Em andamento**, **Salvar** | Task mostra o novo status | Selo mudou para **Em andamento** | ✅ |
| 6 | Recarreguei a página | Projeto e task continuam lá | Depois de recarregar: "Projeto E2E", "1 tasks", task **Em andamento / Alta** | ✅ |

> Nota sobre o passo 6: o F5 enviado pelo teclado do Playwright não recarregou a página (a árvore da página veio idêntica). Para fazer um recarregamento de verdade, naveguei de novo para a mesma URL. Isso é uma limitação da ferramenta, não do DevLog.

![Teste 2](evidencias/teste-2.png)

## Teste 3 — Carteira: lançamento de despesa — ✅ Passou

**Objetivo:** validar que um lançamento financeiro é salvo e entra nos totais do mês.

| # | Passo executado | Esperado | Obtido | Status |
|---|-----------------|----------|--------|--------|
| 1 | Cliquei em **Carteira** no menu lateral | "Carteira do mês", mês atual, lista vazia | "Carteira do mês", **novembro de 2026**, "Nenhum lançamento em novembro de 2026" | ✅ |
| 2 | Anotei os totais | R$ 0,00 nos três | Entra R$ 0,00 · Sai previsto R$ 0,00 · Sobra R$ 0,00 | ✅ |
| 3 | Tipo **−** (Saída, já selecionado), "Mercado E2E", valor 150, data 28/11/2026 → **Lançar** | O lançamento aparece na lista | "28 · Mercado E2E · −R$ 150,00" no grupo "Pago / recebido" | ✅ |
| 4 | Conferi os totais | Sai previsto R$ 150,00 e Sobra −R$ 150,00 | Sai previsto **R$ 150,00** · Sobra **−R$ 150,00** (acumulado −R$ 150,00) | ✅ |
| 5 | Recarreguei a página (nova navegação para `/carteira`) | Lançamento e totais iguais | Mesmo lançamento e mesmos totais | ✅ |

![Teste 3](evidencias/teste-3.png)

---

## Resumo

| Teste | Status |
|-------|--------|
| 1 — Cadastro, logout e login | ✅ Passou |
| 2 — Projeto e task | ✅ Passou |
| 3 — Carteira: lançamento de despesa | ✅ Passou |

**3 de 3 testes passaram.** Os únicos erros no console foram os 401 esperados (`/auth/me` sem sessão e `/auth/login` com senha errada).

## Observações de usabilidade

Nada aqui impediu um teste; são pontos para avaliar.

1. **Rota protegida aparece antes do redirect:** ao abrir `/carteira` deslogado, a URL fica em `/carteira` por 1–2 s antes de ir para `/login`. Um redirect no servidor/middleware evitaria esse "pisca".
2. **Despesa do dia entra como "Pago":** um gasto com a data de hoje foi direto para "Pago / recebido" e o card mostra "R$ 0,00 ainda a pagar". Pode confundir quem esperava lançar algo pendente; vale deixar claro na barra de lançamento.
3. **Plural:** o cabeçalho do projeto mostra "1 tasks · 0 sessões · 0 notas" (o certo seria "1 task").
4. **Mês com maiúscula estranha:** o seletor mostra "Novembro **De** 2026" (o "de" não deveria ser maiúsculo).
5. **Título da Carteira para leitor de tela:** o nome acessível do título é lido como "Carteirado mês." (falta o espaço entre as duas partes do texto).
6. **Botão Sair só com ícone:** fica discreto no rodapé da sidebar, ao lado do email truncado. Tem rótulo acessível ("Sair"), mas visualmente não tem texto.
7. **Ambiente de dev:** o selo "N" do Next.js Dev Tools fica por cima do avatar do usuário no canto inferior esquerdo (só em desenvolvimento).
8. **Pontos positivos:** mensagem de erro de login clara, diálogos com foco automático no primeiro campo, data de hoje e tipo "Saída" já preenchidos na Carteira, botão de tipo com rótulo acessível ("Saída (clique p/ entrada)") e totais atualizados na hora, sem precisar recarregar.
