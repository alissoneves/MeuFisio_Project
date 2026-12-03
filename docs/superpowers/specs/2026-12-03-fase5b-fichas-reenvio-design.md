# Fase 5b: fichas customizadas e reenvio programado — design

Decidido pelo autor (o usuário pediu "siga sem perguntas, decida você"); sem rodada de perguntas nem revisão prévia por um construtor. Tudo abaixo é chamada do autor, para o usuário conferir.

## Intenção

A Fase 5 deixou as avaliações presas ao que vem pronto: escalas de licença livre aplicadas pelo profissional e a END enviada ao paciente. Duas lacunas ficaram para a 5b:

1. O profissional tem fichas próprias (anamnese, medidas, o que cada consultório registra) que não cabem numa escala.
2. Acompanhar a dor ao longo do tratamento exige lembrar de reenviar o questionário. O app só avisa quando o paciente respondeu, nunca quando é hora de pedir de novo.

## O que entra

### 1. Fichas customizadas
- O profissional cria **modelos de ficha** (Mais > Fichas): nome e de 1 a 20 campos. Tipos de campo: `numero` (com unidade opcional, ex.: "graus"), `texto` (curto), `nota` (0 a 10) e `sim_nao`.
- Modelos podem ser renomeados, ter campos ajustados e ser arquivados. Arquivar não apaga fichas já preenchidas.
- Na aba Avaliações do paciente: "Preencher ficha" (escolhe o modelo) e o histórico de fichas preenchidas, da mais recente para a mais antiga.
- **A ficha preenchida guarda uma cópia (snapshot)** dos rótulos, tipos e valores: mudar o modelo depois não reescreve o histórico. A ficha preenchida não é editável nem apagável (como a evolução assinada), e entra na auditoria e na exportação de dados do paciente.
- Ficha não tem escore: não entra nos gráficos de evolução das escalas.

### 2. Reenvio programado (lembrete, não envio automático)
- O envio ao paciente é manual pelo WhatsApp (o app só abre a conversa). Por isso "programado" significa **lembrete**: na aba Avaliações, ao lado de cada escala que o paciente pode responder (hoje só a END), o profissional escolhe "Repetir a cada: não repetir, 7, 14 ou 30 dias".
- Quando chega o dia, a tela Hoje mostra "Reenviar END para Maria" com um link para a aba Avaliações do paciente. Enviar o questionário por lá (o fluxo que já existe) conta como cumprido e **avança a próxima data** em +intervalo a partir de hoje.
- Um lembrete por paciente e escala. Cancelar remove o lembrete.
- Paciente arquivado não gera lembrete em Hoje.

## Fora do escopo (não fazer)
- **PSFS: fora.** A licença não está verificada: uma fonte da NIH HEAL diz que a escala tem copyright do autor (Dr. Paul Stratford) e pede licença, enquanto outras dizem só que o uso é gratuito. A regra do projeto é só entrar com licença livre verificada. Entra se houver permissão por escrito. Fontes: heal.nih.gov (psfs-copyright-statement), sralab.org (rehabilitation-measures/patient-specific-functional-scale).
- Envio automático por WhatsApp, e-mail ou SMS (exigiria API paga e consentimento).
- Fichas respondidas pelo paciente por link, campos condicionais, anexos dentro da ficha, modelos prontos por segmento (decisão: o profissional monta os seus; cada consultório já tem um segmento).
- Escore ou gráfico para fichas.

## O que seria um fracasso
- Mudar um modelo alterar fichas antigas.
- Lembrete aparecer para paciente arquivado, ou nunca sair de Hoje depois de enviado.
- Perder ficha ao arquivar o modelo.
- Vazar ficha ou lembrete entre organizações.

## Como é feito
- Next.js + Supabase, como o resto: migração 0024 (tabelas `modelos_ficha`, `fichas_preenchidas`, `reenvios_programados` com RLS por organização e auditoria), regras puras em `src/lib/fichas.ts`, ações de servidor, telas.
- Leitura e gravação pelo cliente autenticado com RLS (não precisa do cliente admin).

## Deixado ao construtor
Layout exato das telas, textos de ajuda, ordem dos campos na tela, limites finos de texto.
