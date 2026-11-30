# Fase 5 — Avaliações e questionários automáticos

> Execução inline (executing-plans). Spec: `docs/superpowers/specs/2026-11-30-meufisio-gestao-design.md` §4.7.

**Goal:** registrar avaliações por escala na ficha do paciente (com histórico e evolução) e permitir que o paciente responda uma escala pelo celular, sem login, em `/q/[token]`, com o escore calculado no servidor.

**Architecture:** o escore é sempre calculado no servidor, com `calcularEscala` da v1 sobre o pacote compilado (`public/conteudo/<versão>.json`, lido por fs). Escrita de `avaliacoes` só pelo servidor (client admin, depois de checar organização e paciente); o cliente autenticado só lê. Link público: `links_publicos` tipo `q`, `alvo_id` = `questionarios_enviados.id`, expira em 7 dias, guarda só o hash.

## Global Constraints
- Só escalas com `licenca: livre` e com itens entram (protegidas ficam fora).
- Auto-resposta pelo paciente: só `ESCALAS_PACIENTE = ["end_dor"]` (as demais são testes aplicados pelo profissional).
- Páginas com dados do usuário em `<Suspense>` após `await connection()`; `params` é Promise.
- Link inválido, expirado ou já respondido: a mesma resposta, sem dados.

## Review Focus
- Token expirado, inexistente, já respondido; resposta dupla simultânea (só uma grava).
- Respostas forjadas: item inexistente, valor fora das opções, itens faltando → recusa.
- Escala protegida ou inexistente nunca pontua.
- Paciente de outra organização nunca recebe questionário nem avaliação.
- Variação entre avaliações com escalas de faixa diferente e primeira avaliação (sem "antes").

## Tasks
1. **`src/lib/avaliacoes.ts` (puro):** `ESCALAS_PACIENTE`, `pontuar`, `variacao`, `agruparPorEscala`.
2. **Migração 0017 + pgTAP:** `avaliacoes`, `questionarios_enviados`, `links_publicos` aceita `q`.
3. **Servidor:** `src/lib/escalas-servidor.ts`, `(app)/avaliacoes/acoes.ts` (`registrarAvaliacao`, `criarQuestionario`, `avaliacoesDoPaciente`, `respostasRecentes`), `src/lib/questionario-servidor.ts` (`buscarQuestionario`, `responderQuestionario`).
4. **Telas:** `PerguntasEscala` (uma pergunta por tela), `/q/[token]`, `pacientes/[id]/avaliar/[escala]`, `AbaAvaliacoes` (histórico, evolução, enviar no WhatsApp), aviso em Hoje.
5. **E2E `e2e/avaliacoes.spec.ts`** e revisão final.

## Rulings
- Ficha customizada por segmento (`modelos_avaliacao`) e reenvio programado ficam para a Fase 5b: a escala é a unidade de avaliação.
- PSFS e outros questionários novos exigem verificar a licença antes; só a END entra para o paciente.
