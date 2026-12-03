# Fase 3b — Anexos do prontuário e IA sobre o histórico

> Execução inline. Spec: `docs/superpowers/specs/2026-11-30-meufisio-gestao-design.md` §4.5 (Anexos, Outras ações de IA).

**Goal:** anexar fotos, exames e PDFs ao paciente (bucket privado, URL assinada de 10 min) e oferecer "Resumir histórico" e "Sugerir objetivos e plano" com IA opcional, sempre como sugestão.

**Architecture:** o upload passa por route handler (sem o limite de 1 MB das server actions) e grava no Storage e na tabela `anexos` pelo client admin, depois de conferir organização e paciente. O cliente autenticado só lê `anexos`. O arquivo abre por redirecionamento a uma URL assinada de 10 minutos. A IA reaproveita `chamarClaude` e a cota de `uso_ia`; o prompt não leva nome, CPF, contato nem endereço.

## Global Constraints
- Tipos aceitos: JPEG, PNG, WEBP e PDF; até 10 MB; o conteúdo é conferido pelos primeiros bytes, não só pelo tipo declarado.
- Anexo não se apaga (guarda do prontuário). Nome de arquivo saneado; caminho `org/paciente/uuid-nome`.
- Exportação e abertura de anexo nunca ficam em cache do aparelho (NetworkOnly).
- IA: mesmo aviso fixo "Sugestão gerada por IA. A decisão clínica é sua."; sem chave, mensagem clara e nada quebra.

## Review Focus
- Arquivo com tipo falso (executável renomeado), arquivo vazio ou grande demais, nome com caminho (`../`).
- Anexo de paciente de outra organização (leitura e URL assinada).
- Falha no meio: arquivo no Storage sem linha na tabela (desfazer).
- IA: cota, ausência de dados do paciente além do necessário, resposta vazia.

## Tasks
1. `src/lib/anexos.ts` (puro): validação, magic bytes, nome seguro, caminho.
2. Migração 0021: tabela `anexos`, bucket `prontuario`, tipos de `uso_ia`; pgTAP.
3. Rotas: POST `/pacientes/[id]/anexos`, GET `/pacientes/[id]/anexos/[anexoId]`.
4. UI: seção Anexos na aba Prontuário.
5. IA: `src/lib/ia/historico.ts`, `POST /api/ia/historico`, botões na aba Prontuário.
6. E2E e revisão final.

## Rulings
- Anexo ligado ao paciente (não a uma evolução): simples e suficiente para fotos e exames.
- Sem apagar anexo nem renomear: coerente com a guarda do prontuário; erro de arquivo errado fica registrado.
