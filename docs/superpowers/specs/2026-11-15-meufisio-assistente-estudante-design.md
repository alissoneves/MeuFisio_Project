# MeuFisio — Assistente de raciocínio clínico para estudantes (v1)

Data: 2026-11-15 · Revisado: 2026-11-17 (troca de IA ao vivo por base de conhecimento pronta; escopo ampliado para todas as áreas) · Domínio: meufisio.com.br

## 1. Intenção e o porquê

A esposa do autor é estudante de fisioterapia em fase de estágio. Hoje, para investigar cada caso clínico, ela junta informação de vídeos do YouTube e livros — lento e disperso. O MeuFisio reúne isso num só lugar com uma **consulta rápida guiada**: o estudante descreve a queixa ou toca no corpo, o app conduz perguntas como um preceptor faria ("qual região?", "dói ao apertar?", "em qual movimento piora?"), chega a **hipóteses** de condição e mostra **testes clínicos** para confirmar e **condutas/exercícios** baseados em evidência.

Ela é a primeira usuária; o objetivo seguinte é vender como SaaS. Depois deste produto virá um segundo, separado: gestão de consultório para fisioterapeutas formados (prontuário, agenda, financeiro, WhatsApp — referência: vedius.com.br). **Este documento cobre apenas o assistente do estudante.**

Contexto de uso: no celular, com uma mão, em qualquer lugar — chegando ao hospital, na sala de aula, em casa, no ônibus. O autor pediu um design **inovador e com ótima experiência de uso**.

### Mudança de rumo (2026-11-17)
A primeira versão do design usava IA ao vivo (API do Claude) a cada pergunta. O autor não quer custo por uso nem a preocupação de controlar gastos de IA. Decisão: **nenhuma IA roda enquanto o app é usado**. Em vez disso, o app usa uma **base de conhecimento pronta** (árvores de perguntas, condições, regras de pontuação, testes, condutas com artigos do PubMed já escolhidos), escrita durante a construção (com ajuda do Claude Code, sem custo por uso) e **revisada pela estudante**. IA ao vivo pode voltar no futuro como recurso pago, coberto por assinatura.

### Escopo ampliado (2026-11-17)
O autor quer uma v1 **robusta**: ortopedia no **corpo inteiro (10 regiões)** e também as áreas **Neurológica, Cardiorrespiratória, Pélvica, Pediátrica e Geriatria**. Nessas áreas o paciente geralmente chega com diagnóstico médico e o estudante precisa **avaliar** (escalas, sinais de alerta, objetivos, conduta). Por isso o app tem **dois caminhos**: **Investigar caso** (queixa sem diagnóstico, ortopedia) e **Avaliar paciente** (diagnóstico conhecido, todas as áreas, incluindo ortopedia pós-operatória/diagnosticada). O conteúdo é **liberado área por área (e região por região)** à medida que a estudante revisa; o app começa **só para convidados** e abre o cadastro ao público quando houver conteúdo revisado.

## 2. Metas, não-metas, anti-metas

**Metas (v1)**
- A estudante consegue, em poucos minutos no celular, ir da queixa às hipóteses, testes e conduta com fontes citadas.
- Casos ficam salvos e reencontráveis; o app avisa quando um caso novo parece com um antigo.
- Visual marcante e agradável, instalável no celular.
- **Custo de operação praticamente zero** e previsível: sem cobrança por uso de IA.

**Não-metas (v1)** — ficam para depois:
- v1.1: código de amigo, "Enviar para amigo", área "Recebidos" (seção 6.6; o modelo de dados não deve fechar portas).
- Depois: busca por voz; integração com PEDro; bibliotecas próprias de Testes clínicos e Exercícios navegáveis; corpo 3D; planos pagos; **IA ao vivo como recurso pago**; toda a parte de gestão de consultório; app nativo nas lojas.

**Anti-metas** (falharia mesmo "funcionando"):
- Apresentar resultado como **diagnóstico fechado**. São hipóteses para o estudante confirmar com testes e com o preceptor.
- Conduta **sem fonte**, ou citação que não existe / não sustenta a recomendação.
- Guardar **dados que identificam o paciente**.
- Experiência lenta/travada no celular ou que exija as duas mãos para o fluxo principal.
- **Qualquer custo variável por uso** que o autor precise vigiar.

## 3. Restrições

- **Idioma**: interface e conteúdo em português do Brasil.
- **LGPD / dados de saúde**: nenhum campo de nome do paciente; apenas sexo e idade. Aviso visível junto do texto livre: "Não inclua dados que identifiquem o paciente." Dados hospedados no Brasil (Supabase região São Paulo; funções da Vercel em `gru1`). Como não há IA externa, **nenhum dado do caso sai do Brasil**.
- **Fontes**: artigos do **PubMed** escolhidos e conferidos durante a escrita do conteúdo. PEDro fica para depois.
- **Custo**: camadas gratuitas de Supabase e Vercel; nenhuma API paga por uso.
- O autor é programador experiente e vai acompanhar e revisar o código.
- **Cadastro**: começa **só por convite** (o autor/revisor gera convites); um interruptor de configuração abre o **cadastro ao público** quando houver conteúdo revisado. Em ambos os casos: confirmação de e-mail, recuperação de senha, aceite de termos de uso e política de privacidade.
- **Escalas protegidas por direitos autorais** (ex.: MIF/FIM) **não** têm seus itens reproduzidos; o app cita o nome e a referência. Só escalas de uso livre são implementadas com itens e cálculo. A v1 é gratuita; o perfil guarda um campo `plano` (padrão `gratuito`) para a cobrança futura não exigir migração.

## 4. Decisões já tomadas (pelo autor)

### 4.1 Stack
| Camada | Escolha |
|---|---|
| Front + back | Next.js (React + TypeScript), App Router |
| Mobile | PWA na v1; React Native/Expo só se fizer falta |
| Banco + auth | Supabase (Postgres), região São Paulo |
| Hospedagem | Vercel (app) + Supabase (dados) |
| Pagamentos (futuro) | Asaas ou Mercado Pago (Pix/boleto) |
| IA ao vivo | **Nenhuma na v1** |

### 4.2 Experiência — aprovada via mockups
Mockups de referência em `docs/superpowers/specs/mockups/`:
- `pagina-inicial.html` — página inicial (layout aprovado).
- `mapa-corpo-v2.html` — tela de investigação (direção "B", aprovada).
- `icones.html` — conjunto de ícones; **estilo escolhido: C (círculo com gradiente)**.
- `meus-casos.html` — aviso de caso parecido, lista e detalhe de caso. (O "PEDro 7/10" ali é ilustrativo; v1 mostra só PubMed.)
- `avaliar-paciente.html` — os dois caminhos na página inicial, escolha de área/diagnóstico e avaliação guiada (aprovado). **Todas as telas têm o logo MeuFisio fixo no topo**, como na página inicial, com a ação contextual (Voltar/Salvar) à direita.

**Página inicial**: logo "MeuFisio"; saudação "Qual é o caso de hoje?"; **uma barra de busca única** (texto) que entende queixa ("dor no ombro" → Investigar) ou diagnóstico ("AVC" → Avaliar), com atalho para o mapa do corpo (sem botão de voz na v1); dois cartões de destaque, **"Investigar caso"** e **"Avaliar paciente"**; atalhos **Glossário** e **Meus casos**; navegação inferior Início · Buscar · Casos · Perfil.

**Investigar caso** (direção B): silhueta humana 2D com alternância **frente/costas**; o estudante toca onde dói **ou** digita a queixa. Uma pergunta por vez, com respostas em botões. Uma **gaveta inferior** mostra as **hipóteses** com níveis **Alta / Média / Baixa** (nunca porcentagens), reordenando a cada resposta. Cartão de **próximo teste sugerido** com vídeo curto e botões Positivo / Negativo / Não fiz. Ao final: conduta/exercícios com **citação** de cada artigo.

**Avaliar paciente**: escolher **área** (Ortopedia, Neurológica, Cardiorrespiratória, Pélvica, Pediátrica, Geriatria) e **diagnóstico** (busca); ficha (sexo, idade); **roteiro de avaliação** em etapas para o diagnóstico; **escalas e testes com pontuação calculada na hora e interpretação** (ex.: Berg 38/56 → risco de queda moderado); **critérios de segurança** (quando interromper e avisar o preceptor) sempre visíveis no topo; no fim, **resumo, objetivos e conduta** com artigos do PubMed. Áreas/diagnósticos ainda sem conteúdo revisado aparecem como "em breve".

**Meus casos**: guarda casos dos dois caminhos; salvar a qualquer momento; lista com busca e filtro por região; status **Confirmado** / **Em investigação** (o estudante marca); detalhe com ficha (sexo, idade, região, duração), hipótese final (editável), testes com resultado, conduta com fonte e **anotações pessoais**.

**Aviso de caso parecido**: enquanto digita a queixa na página inicial (e ao concluir uma investigação), se houver caso salvo parecido, aparece "Você teve um caso parecido há N dias" com **Ver caso**, **Comparar** e **Novo caso**.

**Glossário**: lista pronta de termos e siglas com busca.

**Visual**: tema claro e escuro seguindo o sistema, com alternância manual; acentos verde-menta `#3ee6a8` + azul `#1fb6d4`; ícones em círculo com gradiente nos itens de menu e navegação. **Somente ícones SVG próprios — nenhum emoji** (vários não aparecem no Windows 10). **Barra inferior: opção A de `mockups/nav-inferior.html`** — aba ativa numa bolha com gradiente que "salta" da barra, demais abas com ícone e rótulo em verde-água `#0a8a5f`, linha em gradiente no topo da barra.

## 5. Como funciona sem IA ao vivo

### 5.1 A base de conhecimento
Conteúdo estruturado, versionado no repositório (arquivos de dados) e carregado no banco. Para cada **região** da v1:
- **Perguntas** de investigação, cada uma com respostas em botões (ex.: Sim / Não / Não sei, ou opções específicas), o texto "por que perguntamos isso" e uma **condição de exibição** (só aparece se respostas anteriores indicarem relevância).
- **Condições** (hipóteses possíveis) com nome, descrição curta e **pesos**: cada resposta e cada resultado de teste soma ou subtrai pontos de cada condição.
- **Testes clínicos** associados às condições (como fazer, como interpretar, vídeo do YouTube opcional, peso do resultado positivo/negativo para cada condição).
- **Sinais de alerta (red flags)**: respostas que disparam um alerta destacado para encaminhar o paciente/avisar o preceptor, interrompendo o fluxo.
- **Conduta/exercícios** por condição, cada item com **um ou mais artigos do PubMed** (PMID, título, ano), escolhidos porque o resumo sustenta a recomendação. Item sem artigo não entra como conduta.

**Regiões da v1 (Investigar caso)**: cabeça/ATM, coluna cervical, coluna torácica, coluna lombar, ombro, cotovelo, punho e mão, quadril, joelho, tornozelo e pé. Meta: **cerca de 8–12 condições por região** (~100 no total). Regiões ainda não revisadas aparecem no mapa como "em breve".

**Avaliar paciente**: para cada área, os diagnósticos mais comuns no estágio (meta inicial ~6–10 por área), cada um com: roteiro de avaliação (etapas), escalas/testes indicados, critérios de segurança/interrupção, objetivos por fase e conduta com PubMed. **Escalas** são itens reutilizáveis da base (itens, opções de pontuação, cálculo do total, faixas de interpretação, referência), compartilhados entre diagnósticos.

**Escrita e revisão do conteúdo**: escrito durante a construção com ajuda do Claude Code, com os PMIDs conferidos no PubMed. Todo item nasce marcado **"não revisado"**; a estudante revisa (ver 5.5). O app mostra um selo discreto "conteúdo em revisão" nos itens ainda não revisados.

**Validação automática**: um comando do projeto checa a base inteira (estrutura válida, toda condição tem ao menos um teste e uma conduta com fonte, todo PMID existe no PubMed e o título confere, nenhuma pergunta inalcançável). Roda nos testes e antes de publicar.

### 5.2 O motor de raciocínio (regras, no próprio app)
- A cada resposta, soma os pesos e recalcula a pontuação de cada condição da região.
- Converte a pontuação em **Alta / Média / Baixa** por faixas relativas (a melhor condição e as próximas a ela).
- Escolhe a **próxima pergunta**: a próxima da sequência da região cuja condição de exibição é satisfeita.
- Quando as perguntas da região se esgotam ou uma condição fica claramente à frente, sugere **testes** da(s) condição(ões) líder(es) ainda não feitos; o resultado do teste também ajusta as pontuações.
- **Termina** quando não há mais perguntas nem testes úteis, ou quando o estudante pede para ver o resultado. Mostra então hipóteses, testes feitos e conduta da condição principal (e das outras em nível Alta).
- Tudo determinístico: mesmas respostas → mesmo resultado. Funciona **inclusive offline** depois que o conteúdo foi baixado (o PWA guarda a base).

### 5.3 Entrada por texto
O texto livre é usado para **descobrir a região e o lado** por palavras-chave e sinônimos (ex.: "ombro", "manguito", "deltoide" → ombro; "direito"/"esquerdo"), e às vezes para pré-responder perguntas simples (ex.: "à noite" → "dói à noite? Sim"), sempre mostrando o que foi entendido para o estudante corrigir. Se não reconhecer a região, pede para tocar no mapa do corpo. O texto fica salvo como **queixa** do caso.

### 5.4 Caso parecido
Calculado no banco, sem serviço externo: mesmos casos do próprio usuário, ponderando **mesma região/lado**, **mesma hipótese principal** e **semelhança de texto da queixa** (busca textual do Postgres em português). Mostra o mais parecido acima de um limiar.

### 5.5 Revisão do conteúdo pela estudante
Usuários com papel **revisor** veem, em cada pergunta, condição, teste e item de conduta, um botão **"Marcar como revisado"** e um campo **"Sugerir correção"** (texto livre). As sugestões ficam numa lista para o autor aplicar no conteúdo. Também é ali que o revisor cadastra/troca o **link do vídeo** de cada teste.

### 5.6 Glossário
Lista pronta de termos e siglas da fisioterapia (meta inicial: ~150), com definição curta e contexto clínico, busca sem acento. Também passa pela revisão.

## 6. Comportamentos detalhados

### 6.1 Ciclo de uma investigação
1. Entrada: texto livre e/ou toque no corpo (região + lado + frente/costas).
2. Ficha mínima: sexo e idade (primeiras perguntas, puláveis).
3. Perguntas da região, uma por vez; hipóteses atualizam a cada resposta; alerta interrompe se houver red flag.
4. Testes sugeridos com registro do resultado.
5. Resultado: hipóteses, testes, conduta com fontes.
6. Salvar em Meus casos (pode salvar e retomar a qualquer momento; cada resposta é gravada na hora).

### 6.2 Meus casos
Ver 4.2. Status muda manualmente. Hipótese final começa como a condição principal e pode ser editada.

### 6.3 Privacidade
Sem campo de nome. Aviso no texto livre e nas anotações. Casos privados do usuário na v1.

### 6.4 Conteúdo versionado
O caso salvo guarda as respostas e o resultado calculado **com a versão do conteúdo** usada, para que uma atualização da base não mude silenciosamente casos antigos.

### 6.5 Termos e privacidade
Páginas de termos de uso e política de privacidade com texto-base em português; aceite no cadastro. Antes de vender, revisão por advogado de LGPD.

### 6.6 (v1.1) Compartilhamento entre amigos — desenho acordado
- Cada usuário tem um **código de amigo curto e fixo**, estilo ICQ, ex.: `MF-7K3Q` (4–6 caracteres, sem caracteres ambíguos como O/0, I/1), compartilhável por link ou QR code.
- Adicionar amigo exige **aceitar convite**.
- "Enviar para amigo" → o amigo recebe uma **cópia** em "Recebidos"; pode salvar no próprio Meus casos.
- **Anotações pessoais não vão por padrão**; o remetente escolhe incluir.
- Edições posteriores do original não alteram a cópia.

## 7. Decisões do Claude (revisáveis)
- Ordem sugerida de escrita/liberação: Ortopedia (ombro, joelho, lombar, cervical primeiro), depois Neurológica, Cardiorrespiratória, Geriatria, Pediátrica, Pélvica — ajustável conforme o estágio da estudante.
- Conteúdo como arquivos de dados no repositório (histórico no git) + carga no banco; revisão e vídeos pelo app (papel "revisor"); correções sugeridas aplicadas pelo autor no conteúdo.
- Vídeos: YouTube incorporado (modo sem cookies), cadastrados pelo revisor.
- Login: e-mail e senha.
- Hipóteses Alta/Média/Baixa por faixas relativas de pontuação.
- Caso parecido por região + hipótese + busca textual do Postgres (sem serviço externo).
- Sem limites de uso/cotas na v1 (não há custo variável); proteção básica contra abuso no cadastro (limites padrão do Supabase Auth).
- **Escrever o conteúdo faz parte da construção**, em etapas próprias com pontos de revisão (é provavelmente mais trabalho que o próprio app).
- **Offline**: a investigação (motor + conteúdo) funciona sem internet; as respostas ficam guardadas no aparelho e o caso é enviado ao servidor quando a conexão volta (fila simples, um caso por vez, sem edição concorrente). Login, Meus casos e glossário exigem internet na v1, exceto o que já estiver em cache.
- **Versões do conteúdo**: cada item da base tem um **ID estável**. O caso guarda as respostas, o resultado calculado (cópia) e a versão usada. Ao **retomar** um caso, o motor recalcula com a versão atual e, se o resultado mudar, avisa "o conteúdo foi atualizado desde a última vez". O servidor não precisa manter versões antigas.
- **Quem manda em cada dado**: texto, pesos e PMIDs vêm dos arquivos do repositório; **status de revisão, sugestões e links de vídeo** vivem no banco, ligados ao ID estável, e sobrevivem à recarga. Se o texto de um item mudar (hash diferente), ele volta para "não revisado".
- **Red flag**: abre um alerta que exige "Entendi". O estudante pode **continuar a investigação para estudo**, mas o caso fica marcado com o alerta, e o resultado mostra **"Encaminhar / discutir com o preceptor"** no lugar da conduta de exercícios.
- **Aba "Buscar"**: busca unificada no **glossário** e em **Meus casos**. Não navega por condições ou testes (bibliotecas ficam para depois).

## 8. Deixado para quem for construir
- Formato exato dos arquivos de conteúdo e do modelo de dados; RLS (cada usuário só lê os próprios casos).
- Fórmula exata de pontuação e faixas, desde que determinística e testada com casos-exemplo.
- Dicionário de palavras-chave/sinônimos para a entrada por texto.
- Bibliotecas de UI/animação, PWA/offline, estratégia de testes, CI/deploy.
- Desenho final do logo.
