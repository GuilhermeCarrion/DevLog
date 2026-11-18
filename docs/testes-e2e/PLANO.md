# Plano de testes end-to-end — DevLog

Testes executados por IA (Claude Code) controlando o navegador de forma visual
pelo **Playwright MCP**. A IA lê a tela (snapshot de acessibilidade +
screenshots), decide onde clicar/digitar e confere o resultado na própria tela,
sem script de teste pré-gravado.

- **Sistema:** DevLog (web Next.js + API NestJS + PostgreSQL)
- **Ambiente:** local — web `http://localhost:3000`, API `http://localhost:3001`
- **Navegador:** Microsoft Edge, controlado pelo Playwright (janela visível)
- **Dados:** cada execução cria um usuário novo (`e2e-<data-hora>@devlog.test`),
  então os testes não dependem de dados existentes.

---

## Teste 1 — Cadastro, logout e login

**Objetivo:** garantir que um usuário novo consegue criar conta, sair e voltar
a entrar, e que a área logada fica protegida.

| # | Passo | Resultado esperado |
|---|-------|--------------------|
| 1 | Abrir `http://localhost:3000/registro` | Formulário com Nome, Email e Senha |
| 2 | Preencher nome `Usuário E2E`, email único e senha (mín. 6 caracteres) e enviar | Redireciona para a home (`/`) logado |
| 3 | Sair pelo botão de logout | Volta para `/login` |
| 4 | Abrir `http://localhost:3000/carteira` sem estar logado | Redireciona para `/login` (rota protegida) |
| 5 | Entrar com email e **senha errada** | Mensagem de erro, continua em `/login` |
| 6 | Entrar com email e senha corretos | Redireciona para a home logado |

## Teste 2 — Projeto e task

**Objetivo:** validar o fluxo principal do sistema: organizar trabalho em
projetos e tasks.

| # | Passo | Resultado esperado |
|---|-------|--------------------|
| 1 | Na home, clicar em **Novo Projeto** | Abre o diálogo "Novo projeto" |
| 2 | Nome `Projeto E2E`, descrição `Criado pelo teste automatizado`, salvar | Card do projeto aparece na lista |
| 3 | Abrir o projeto | Página do projeto com a aba de tasks |
| 4 | Clicar em **Nova task**, título `Escrever testes E2E`, prioridade Alta, salvar | Task aparece na lista com status inicial (Backlog) |
| 5 | Editar a task e mudar o status para **Em andamento** | Task exibe o novo status |
| 6 | Recarregar a página (F5) | Projeto e task continuam lá (dados persistidos na API) |

## Teste 3 — Carteira: lançamento de despesa

**Objetivo:** validar que um lançamento financeiro é salvo e reflete nos
totais do mês.

| # | Passo | Resultado esperado |
|---|-------|--------------------|
| 1 | Ir em **Carteira** pelo menu lateral | Tela "Carteira do mês" com o mês atual e a lista vazia |
| 2 | Anotar os totais **Entra**, **Sai previsto** e **Sobra** | R$ 0,00 nos três (usuário novo) |
| 3 | Na barra de lançamento, com o tipo **−** (gasto): descrição `Mercado E2E`, valor `150`, data de hoje → **Lançar** | O lançamento aparece na lista do mês |
| 4 | Conferir os totais do mês | **Sai previsto** = R$ 150,00 e **Sobra** = −R$ 150,00 |
| 5 | Recarregar a página (F5) | Lançamento e totais continuam iguais |

---

**Critério de aprovação:** cada teste passa quando todos os resultados
esperados são vistos na tela. Qualquer divergência é registrada como falha no
relatório, com o passo, o esperado e o obtido.
