# Fase 6 — Exercícios, programa e monitoramento

> Execução inline (executing-plans). Spec: `docs/superpowers/specs/2026-11-30-meufisio-gestao-design.md` §4.8.

**Goal:** o profissional monta a biblioteca de exercícios da organização, prescreve um programa ao paciente, envia o link `/p/[token]` pelo WhatsApp; o paciente marca "Fiz" e informa a dor sem login; o profissional acompanha adesão e dor, com alertas em Hoje.

**Architecture:** `exercicios`, `programas`, `programa_itens` e `registros_execucao` com RLS por organização (cliente autenticado escreve exercícios, programas e itens; só o servidor grava registros). Link público: `links_publicos` tipo `p`, `alvo_id` = programa; vale enquanto o programa estiver ativo. Um registro por programa e dia (`unique (programa_id, data)`), feito por RPC security definer.

## Global Constraints
- Dia sempre em São Paulo (`hojeSP`). Página pública só mostra primeiro nome, exercícios do dia e vídeo.
- Dados do usuário em `<Suspense>` após `await connection()`; `params` é Promise.
- Vídeo: só ID do YouTube de 11 caracteres (aceita URL e extrai o ID).

## Review Focus
- Token de programa encerrado/expirado/inexistente: mesma resposta, sem dados.
- Registro de item que não pertence ao programa; dor fora de 0–10; dia não prescrito; registro duplicado no dia (atualiza, não duplica).
- Exercício ou paciente de outra organização no programa.
- Adesão com programa sem dias prescritos no período; alertas só com dados suficientes.

## Tasks
1. `src/lib/exercicios.ts` (puro): constantes, `lerYoutube`, esquemas, `diasPrescritos`, `adesaoSemanal`, `alertasDoPrograma`.
2. Migração 0019 + pgTAP.
3. Servidor: ações da biblioteca e do programa; `src/lib/programa-servidor.ts` (`buscarPrograma`, `registrarExecucao`).
4. Telas: `/exercicios`, aba Exercícios da ficha (programas, novo programa, enviar link), `/p/[token]`, alertas em Hoje, link em Mais.
5. E2E e revisão final.

## Rulings
- Biblioteca global curada pelo admin e upload de vídeo ficam para depois: não há conteúdo curado nem fluxo de revisão para exercícios. Entram só exercícios da organização, com vídeo por ID do YouTube.
- Programa não se edita depois de criado: encerra-se e cria-se outro.
