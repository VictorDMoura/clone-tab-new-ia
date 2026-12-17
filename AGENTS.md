# AGENTS.md — Memória e Diretrizes do Projeto

## Visão Geral

- **Nome:** `clone-tab-new-ia`
- **Objetivo:** Implementação do [TabNews](https://tabnews.com.br) para o [curso.dev](https://curso.dev).
- **Idioma:** Português (`pt-BR`) na interface e na comunicação com o usuário.

## Comandos Principais

- `npm run dev` — inicia o servidor de desenvolvimento
- `npm run build` — gera o build de produção
- `npm run start` — inicia o servidor em modo produção
- `npm run lint` — executa o ESLint (configuração flat em `eslint.config.mjs`, integrado com `eslint-config-prettier` e `@vitest/eslint-plugin` para testes)
- `npm run lint:fix` — executa o ESLint aplicando correções automáticas
- `npm run format` — formata os arquivos do projeto com Prettier (`.prettierrc` / `.prettierignore`)
- `npm run format:check` — verifica se os arquivos estão formatados conforme o Prettier
- `npm run prepare` — instala os hooks Git gerenciados pelo Husky (executado automaticamente no `npm install`)
- `npm run services:up` — sobe os serviços locais no Docker (PostgreSQL 19.0) em segundo plano
- `npm run services:stop` — para os serviços locais no Docker mantendo os containers
- `npm run services:down` — para e remove os containers locais no Docker (mantendo o volume de dados)
- `npm test` — executa os testes E2E (`scripts/run-tests.mjs` + Vitest em `vitest.config.mjs`) contra o servidor Next.js e o PostgreSQL reais

## Convenções e Manutenção

- Seguir a arquitetura do Next.js App Router dentro de `app/` (React e JavaScript).
- Banco de dados: PostgreSQL `19.0` local via Docker Compose (`compose.yaml`) com credenciais em `.env.development` (ignorado pelo Git via `.env*`) e volume persistente montado em `/var/lib/postgresql` (padrão do PostgreSQL 18+). O acesso centralizado em `infra/database.js` reconhece o ambiente via `VERCEL_ENV` (`production`, `preview`, `development`) com fallback para `NODE_ENV`, prioriza `DATABASE_URL` quando definida (com fallback para `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_USER`, `POSTGRES_DB` e `POSTGRES_PASSWORD`) e habilita SSL via `POSTGRES_CA`, `POSTGRES_SSL`, parâmetros SSL da `DATABASE_URL` ou automaticamente em `preview`/`production` para hosts não locais.
- **Regra obrigatória de testes E2E:** toda rota criada na aplicação precisa ter um teste E2E correspondente em `tests/e2e/` (ex.: `tests/e2e/api/v1/status/get.test.js`) que acesse o servidor HTTP e o banco de dados de verdade (sem mocks de servidor ou banco).
- O hook `pre-commit` (`.husky/pre-commit`, via Husky e `lint-staged`) valida os arquivos staged com `eslint --no-warn-ignored` e `prettier --check --ignore-unknown`, bloqueando o commit em caso de erro de lint ou formatação.
- Os workflows de CI em `.github/workflows/lint.yml` (ESLint e Prettier) e `.github/workflows/tests.yml` (testes E2E com `npm test` contra PostgreSQL `19.0`) são executados em todos os pull requests.
- Ao adicionar ou alterar comandos, testes, banco de dados, variáveis de ambiente ou convenções arquiteturais, atualizar este `AGENTS.md` mantendo apenas diretrizes duráveis e úteis para todas as sessões.

## Testes de Performance e MCP `chrome-devtools` (Windows)

- Manter o MCP `chrome-devtools` sem `--headless` (com `--isolated`) em `~/.gemini/config/mcp_config.json` e `opencode.json` para evitar travamentos do modo headless no Windows.
- Para o navegador acessar o servidor local, iniciar `npm run start` fora do sandbox e encerrar o processo ao final.
- Neste ambiente, o Kaspersky injeta script com polling contínuo em HTTP `localhost`/`127.0.0.1`, o que trava `navigate_page` e `new_page`. Para evitar travamentos, navegar usando `list_pages` + `evaluate_script` (`waitForStableDom: false`, disparando `window.location.href` / `window.location.reload()` via `setTimeout`), gravar traces com `performance_start_trace` (`reload: false, autoStop: false`) + reload + `performance_stop_trace`, e rodar `lighthouse_audit` em modo `snapshot`.
