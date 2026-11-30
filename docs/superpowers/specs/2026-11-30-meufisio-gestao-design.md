# MeuFisio 2.0: gestão do dia a dia do fisioterapeuta

Data: 30/11/2026. Este documento substitui o foco do spec `2026-11-15-meufisio-assistente-estudante-design.md`, que continua guardado como histórico na branch `feat/meufisio-v1`.

## 1. Produto

O MeuFisio passa a ser o app que o fisioterapeuta abre de manhã e fecha à noite. Ele mostra quem atender e onde, avisa o paciente pelo WhatsApp, registra a sessão por voz, controla o que entrou e o que falta receber, prescreve exercícios e devolve ao paciente um relatório da evolução.

- **Público da v1:** o profissional autônomo. O segmento prioritário é a **fisioterapia domiciliar**; a v1 também atende **clínica** e **estúdio de Pilates**.
- **Benchmark:** Vedius (R$ 79,90/mês). Ele cobra cotas de WhatsApp automático, IA e armazenamento.
- **Diferenciais que buscamos:**
  - O dia do domiciliar organizado como **roteiro**, com ordem das visitas, endereço, tempo de deslocamento e botões Maps/Waze.
  - **Ditado da sessão**: o profissional fala no carro, entre uma visita e outra, e a evolução sai em SOAP.
  - **Questionários que o paciente responde sozinho**, com pontuação calculada e gráfico de evolução.
  - **PDF de resultados** que o paciente entende, bom para fidelizar e gerar indicação.

## 2. Decisões tomadas

| Tema | Decisão |
|---|---|
| Código | Reaproveitar a base da v1: Next.js 16, Supabase, auth com convite, PWA (Serwist), Tailwind 4, Vitest e Playwright. O motor de diagnóstico sai da navegação. |
| WhatsApp v1 | O botão abre `wa.me` com a mensagem pronta e o profissional só toca em enviar. A Cloud API oficial fica para a fase 8. |
| Usuários | O banco é multiempresa (`organizacoes` + `membros`). A v1 tem um membro "dono" por organização. |
| IA | Ditado por voz: transcrição (STT) seguida do Claude, que gera a evolução em SOAP. **Nada é salvo sem revisão** do profissional. |
| Provedor de STT | **Pendente.** Recomendação: ElevenLabs Scribe (bom em pt-BR, com diarização). A alternativa é OpenAI `gpt-4o-transcribe`. O provedor fica atrás da interface `src/lib/ia/transcricao.ts`. |
| Modelo de IA | `claude-sonnet-5-5` para gerar a evolução e os resumos. |

## 3. Segmentos

O segmento muda **rótulos e módulos visíveis**, não o código. A configuração fica em `src/lib/segmento.ts`.

| | Domiciliar | Clínica | Pilates |
|---|---|---|---|
| Pessoa atendida | paciente | paciente | aluno |
| Unidade | visita | sessão | aula |
| Local padrão | domicílio (endereço obrigatório) | consultório | estúdio |
| Extras | Roteiro do dia, deslocamento, taxa de deslocamento | salas (futuro) | turmas com capacidade, planos mensais, reposições |
| Avaliação padrão | funcional/geriátrica (Berg, TUG, TC6M) | por região | postural + objetivos |

## 4. Módulos

### 4.1 Hoje (tela inicial)
- Mostra o próximo atendimento em destaque, com hora, nome, endereço e os botões **Ir** (Maps/Waze), **WhatsApp** e **Iniciar sessão**.
- A linha do dia lista todos os atendimentos com status.
- Pendências:
  - lembretes de amanhã ainda não enviados;
  - evoluções não assinadas;
  - pagamentos vencidos;
  - questionários respondidos;
  - pacientes sem registrar exercícios há 7 dias.
- Números do dia: atendimentos e receita prevista.

### 4.2 Agenda
- **Visões:**
  - **Dia:** timeline. No domiciliar, os atendimentos aparecem ligados pelo deslocamento estimado entre eles.
  - **Semana:** grade.
  - **Mês:** pontos de ocupação.
- No celular, uma tira de dias deslizável fica no topo.
- **Status e cores:**
  - agendado: neutro;
  - confirmado: verde;
  - realizado: verde cheio com ✓;
  - faltou: âmbar;
  - cancelado: riscado e cinza.
- **Criação** pelo botão "+":
  - campos: paciente, data e hora, duração, tipo (avaliação, sessão, retorno, aula), local e valor;
  - recorrência semanal com dias e data de fim;
  - vínculo com um pacote.
- **Regras:**
  - O sistema avisa conflito de horário. Ele não bloqueia.
  - Remarcar é arrastar (desktop) ou editar.
  - Marcar como **realizado** cria um lançamento a receber, quando há valor e nenhum pacote pago, e baixa 1 sessão do pacote.
- **Pilates:**
  - Cada turma tem horário fixo, capacidade e alunos fixos. As aulas são geradas por mês.
  - A reposição entra numa vaga livre de outra turma.
- **Roteiro do dia (domiciliar):**
  - Lista ordenada por horário. Quando há lat/lng, mostra a distância em linha reta.
  - Links: `https://www.google.com/maps/dir/?api=1&destination=<endereço>` e `https://waze.com/ul?q=<endereço>`.
  - O tempo real de trânsito fica fora da v1.

### 4.3 WhatsApp (v1, links)
- **Modelos editáveis** em Configurações:
  - confirmação;
  - lembrete da véspera;
  - remarcação;
  - cobrança;
  - envio de exercícios;
  - envio de questionário;
  - envio de relatório.
- **Variáveis:** `{nome}`, `{primeiro_nome}`, `{data}`, `{hora}`, `{endereco}`, `{profissional}`, `{valor}`, `{link}`.
- `src/lib/whatsapp.ts` normaliza o telefone para E.164 BR e gera `https://wa.me/55DDDNUMERO?text=...`.
- Cada toque registra uma linha em `mensagens_enviadas` (tipo, atendimento, data). A interface mostra "lembrete enviado às 18h12".
- **Link de confirmação** `/c/[token]`:
  - É uma página pública, sem login, com os dados mínimos: primeiro nome, data e hora, profissional.
  - Botões **Confirmar** e **Preciso remarcar**. O status do atendimento muda e o evento aparece em Hoje.
  - O token é aleatório (32 bytes) e expira 24 h depois do horário do atendimento.

### 4.4 Pacientes
- **Cadastro:**
  - nome, nascimento, telefone/WhatsApp, CPF (opcional);
  - endereço completo com complemento e ponto de referência (domiciliar);
  - contato de emergência ou cuidador, convênio;
  - queixa principal e diagnóstico clínico/médico (texto);
  - observações;
  - **consentimento LGPD** com data e hora;
  - ativo/arquivado.
- **Ficha com abas:**
  - **Resumo:** queixa, próximas sessões, último EVA, adesão e saldo do pacote;
  - **Agenda;**
  - **Prontuário;**
  - **Avaliações;**
  - **Exercícios;**
  - **Financeiro.**

### 4.5 Prontuário eletrônico com IA
- A **evolução** é ligada a um atendimento e tem estes campos:
  - Subjetivo, Objetivo, Avaliação e Plano;
  - dor (0–10);
  - condutas, como lista de tags reutilizáveis;
  - `origem` (manual ou ia);
  - `assinada_em`.
- **Ditado:**
  1. O profissional segura o botão do microfone e grava até 5 min com `MediaRecorder`.
  2. O áudio vai para `POST /api/ia/transcrever`, onde o STT gera o texto. O áudio é descartado logo depois.
  3. `POST /api/ia/evolucao` recebe a transcrição, a última evolução e a queixa/diagnóstico. O Claude devolve JSON `{subjetivo, objetivo, avaliacao, plano, dor, condutas[]}`, validado com zod.
  4. O formulário é preenchido. Os campos vindos da IA ficam marcados até o profissional editá-los ou aceitá-los. Ele toca em **Assinar**.
- O ditado por **texto livre** passa pelo mesmo fluxo, sem o passo 2.
- **Assinatura:**
  - A evolução assinada não pode mais ser editada. Correções viram **adendo** (texto, autor, data).
  - Sessão realizada sem evolução assinada vira pendência em Hoje.
- **Anexos:** fotos, exames e PDFs ficam no bucket privado `prontuario` e abrem por URL assinada de 10 min.
- **Outras ações de IA:**
  - "Resumir histórico", para a passagem de caso ou para o relatório;
  - "Sugerir objetivos e plano", a partir da avaliação.
  - Ambas mostram o aviso fixo: *"Sugestão gerada por IA. A decisão clínica é sua."*
- **Cota:** a tabela `uso_ia` (org, tipo, segundos de áudio, tokens) é conferida no servidor antes de cada chamada. O limite mensal da v1 é configurável em `config_app`.

### 4.6 Financeiro
- **Lançamento:**
  - tipo receita ou despesa, categoria, descrição, valor;
  - vencimento, `pago_em`;
  - forma: pix, dinheiro, cartão débito, cartão crédito, transferência, convênio;
  - paciente, atendimento e pacote (todos opcionais).
- **Pacotes:**
  - Um pacote vendido gera uma receita (à vista ou em parcelas) e guarda o saldo de sessões.
  - O mensal do Pilates é um pacote recorrente por mês.
- **Telas:**
  - **Resumo do mês:** recebido, a receber, despesas e resultado.
  - **Fluxo de caixa:** barras por semana com o realizado e a previsão. A previsão soma os atendimentos agendados × valor e os lançamentos em aberto.
  - **Caixa do dia:** abertura, entradas, saídas e fechamento, com histórico por dia.
  - **A receber:** lista por paciente, com o botão **Cobrar no WhatsApp**.
  - **Exportar CSV** do período.
- As categorias padrão são criadas no onboarding: Atendimentos, Pacotes, Deslocamento/combustível, Material, Aluguel, Impostos, Cursos e Outros.

### 4.7 Avaliações e questionários automáticos
- **Modelos de avaliação** são definidos em JSON de campos (texto, número, escala, checklist, medida bilateral, mapa de dor). O seed é feito por segmento.
- Reaproveitamos `EtapaEscala`, `EtapaMedida` e `TotalEscala` da v1, e os dados de `conteudo/escalas` e `conteudo/testes`.
- **Licenças:** o app agora é comercial. Só entram no envio ao paciente as escalas livres para uso comercial, como END/EVA, PSFS, TUG, Berg, TC6M e velocidade de marcha.
  - Oswestry, MIF, MEEM, AIMS e Borg exigem licença. Barthel (Maryland) não permite uso comercial.
  - Essas escalas ficam fora até haver licença. A regra usa o `fonte_licenca` que já existe.
  - Antes de ativar qualquer questionário novo (NDI, Lysholm, LEFS, QuickDASH etc.), é preciso verificar a licença dele.
- **Questionário automático:**
  1. O profissional escolhe o questionário e toca em **Enviar no WhatsApp**. O app gera o link `/q/[token]`, que vale 7 dias.
  2. O paciente responde no celular, sem login, com uma pergunta por tela e botões grandes.
  3. O escore é calculado no servidor. Aparece em Hoje como "Maria respondeu a PSFS: 6,3 (antes 3,7)".
  4. **Reenvio programado:** o profissional pode marcar "a cada N sessões" ou "a cada N dias". O app então cria a pendência "enviar questionário" em Hoje; na v1 o envio continua manual.
- **Gráfico de evolução** por escala na ficha do paciente, com data e escore.

### 4.8 Exercícios e monitoramento
- **Biblioteca:**
  - Há exercícios globais, curados pelo admin com o fluxo de revisão da v1, e exercícios próprios da organização.
  - Cada exercício tem nome, região, objetivo (mobilidade, força, equilíbrio, respiratório, alongamento), nível, instruções, cuidados e vídeo (YouTube ID ou upload).
- **Programa:**
  - Itens com séries, repetições ou tempo, carga e observação.
  - Também guarda a frequência semanal, as datas de início e fim e a ordem dos itens.
- **Página do paciente** `/p/[token]`:
  - Sem login. O link é enviado no WhatsApp e o paciente pode "Adicionar à tela inicial".
  - Mostra os exercícios do dia com vídeo e o botão **Fiz** em cada um.
  - No fim, pergunta a dor de 0 a 10 e abre um campo de comentário opcional.
  - O token vale enquanto o programa estiver ativo.
- **Monitoramento:**
  - adesão semanal: dias com registro ÷ dias prescritos;
  - tendência de dor;
  - alertas em Hoje: 7 dias sem registro, ou dor média da semana 2 pontos acima da anterior.
- Este é o embrião do app do paciente da fase 8.

### 4.9 Resultados e PDF
- **Montagem:** o profissional escolhe o período e as seções:
  - identificação;
  - queixa e objetivos;
  - avaliações inicial × atual, com o escore e a variação de cada escala;
  - gráfico de dor;
  - adesão aos exercícios;
  - número de sessões;
  - resumo da evolução;
  - próximos passos.
- **Resumo por IA:** opcional. É escrito em linguagem simples para o paciente e sempre revisado pelo profissional antes de gerar o PDF.
- **Geração:** `@react-pdf/renderer` no servidor. O PDF leva logo, nome e CREFITO do profissional, contato e data. O arquivo fica no bucket `relatorios`.
- **Compartilhamento:** link assinado de 7 dias e botão WhatsApp. O relatório também fica guardado na ficha.

## 5. Modelo de dados (resumo)

Todas as tabelas de negócio têm `id uuid`, `org_id`, `criado_em` e `atualizado_em`. A RLS usa `public.is_membro(org_id)` (security definer). Dados de outra organização nunca aparecem.

| Migration | Tabelas |
|---|---|
| 0006_organizacoes | `organizacoes`(nome, segmento, documento, crefito, telefone, cidade, logo_path, config jsonb), `membros`(org_id, user_id, papel dono/profissional/recepcao), `auditoria`(org_id, user_id, tabela, registro_id, acao, em) |
| 0007_pacientes | `pacientes` |
| 0008_agenda | `atendimentos`, `recorrencias`, `pacotes`, `turmas`, `turma_alunos`, `mensagens_enviadas`, `modelos_mensagem`, `links_publicos`(token_hash, tipo c/q/p, alvo_id, expira_em) |
| 0009_prontuario | `evolucoes`, `adendos`, `anexos`, `uso_ia` |
| 0010_financeiro | `categorias`, `lancamentos`, `caixas` |
| 0011_avaliacoes | `modelos_avaliacao`, `avaliacoes`, `questionarios_enviados` |
| 0012_exercicios | `exercicios`, `programas`, `programa_itens`, `registros_execucao` |
| 0013_relatorios | `relatorios` |

Regras de acesso:
- **Links públicos (`/c`, `/q`, `/p`):** o banco guarda só o hash do token. O acesso passa por route handlers no servidor com o client admin, que fazem validação estrita. Nada é exposto via RLS para `anon`.
- **Auditoria:** gravada por trigger em `evolucoes`, `adendos`, `pacientes` e `lancamentos`.

## 6. Navegação e visual

- **Barra inferior:** Hoje · Agenda · **+** (flutuante) · Pacientes · Mais. O menu Mais leva a Financeiro, Exercícios, Avaliações, Relatórios e Configurações.
  - O Financeiro fica no "Mais" porque o domiciliar usa mais Agenda e Pacientes no campo.
  - No desktop vira uma barra lateral, com o Financeiro visível.
- **Identidade:** continuamos com o verde-água da v1 (`#0a8a5f`, `#3ee6a8`, `#1fb6d4`). Há tema claro e escuro, ambos com contraste AA.
- **Tipografia:** Manrope com números tabulares para horários e valores. Uma única família.
- **Elemento marcante:** a linha do dia. Os atendimentos são paradas de um trajeto, ligadas por um traço com o deslocamento entre elas. Os mockups estão em `docs/superpowers/specs/mockups/gestao-*.html`.

## 7. LGPD e COFFITO

- O consentimento do paciente é registrado no cadastro. O texto padrão é editável.
- Prontuário:
  - a evolução assinada é imutável;
  - correções são feitas por adendo;
  - a trilha de auditoria fica gravada;
  - a guarda é de longo prazo e o app não apaga prontuário. Ao arquivar um paciente, os dados são mantidos.
- **Exportação:** o paciente pode pedir seus dados. Na v1 isso é um botão "Exportar dados do paciente" (JSON + PDFs).
- O áudio do ditado não é armazenado. A transcrição só é guardada se o profissional anexá-la.
- Provedores de IA e STT: o envio é feito sem nome nem CPF, com o paciente referido por papel ("paciente"). O texto de privacidade é atualizado.
- As páginas `privacidade` e `termos` serão reescritas para o novo produto.

## 8. Fora da v1 (fase 8)

- App do paciente com login.
- WhatsApp Cloud API com lembretes automáticos.
- Equipe: recepcionista, permissões e produtividade.
- Cobrança Pix/boleto (Asaas ou Mercado Pago) e conciliação.
- Assinatura do SaaS com planos e cotas.
- Teste grátis.
- Importação de pacientes por CSV.
- Tempo de trânsito real.
- Salas da clínica.
- Convênios com TISS.

## 9. Critérios de pronto da v1

O fluxo ponta a ponta precisa passar no E2E:
1. Onboarding no segmento domiciliar.
2. Cadastro do paciente.
3. Agendamento recorrente.
4. Link `wa.me` correto.
5. Paciente confirma pelo link.
6. Atendimento marcado como realizado, gerando o lançamento.
7. Ditado com STT mockado, seguido de revisão e assinatura.
8. Questionário enviado e respondido.
9. Programa prescrito e "Fiz" registrado pelo paciente.
10. PDF gerado.

Também é preciso:
- RLS testada entre duas organizações;
- `npm run lint` e `npm run build` limpos.
