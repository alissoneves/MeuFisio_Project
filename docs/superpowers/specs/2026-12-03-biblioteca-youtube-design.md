# Biblioteca de exercícios com busca no YouTube: design

## Intenção e por quê

Hoje o fisioterapeuta procura o vídeo no YouTube a cada paciente e manda o link pelo WhatsApp. O link se perde na conversa e, no atendimento seguinte, ele não lembra o que passou. Ele quer: (1) achar vídeos de exercício sem sair do app, por área da fisioterapia; (2) guardar os bons numa biblioteca própria, organizada por categoria; (3) ligar um exercício a um paciente em poucos toques e ver, na ficha dele, o que precisa ser feito no próximo atendimento.

O uso é só do fisioterapeuta: o paciente não recebe nada deste fluxo. (O programa de exercícios com link `/p/[token]`, já existente, continua como está e é independente.)

## Escopo

Três telas (mockups em `.superpowers/brainstorm/991-1796301276/content/biblioteca-fluxo.html`, aprovadas pelo usuário):

1. **Exercícios > Descobrir no YouTube.** Botões de categoria (Neuro, Ortopedia, Respiratório, Idoso, Pilates, e "+" para criar outra). Escolher a categoria faz uma busca no YouTube com termos próprios dela, e há um campo de busca livre dentro da categoria. Cada resultado mostra miniatura, título, canal e duração, com o botão "+ Biblioteca"; o que já está na biblioteca mostra "Na biblioteca".
2. **Exercícios > Minha biblioteca.** Os vídeos guardados, filtrados por categoria (com contagem), cada um com "Adicionar a paciente": escolhe o paciente por busca de nome e, opcionalmente, escreve uma observação. Dá para remover da biblioteca.
3. **Ficha do paciente > aba Exercícios.** Lista "Para o próximo atendimento" com os exercícios ligados ao paciente, a observação e o botão Remover; botão "+ Adicionar da biblioteca".

## Regras de comportamento

- A biblioteca é da organização (multiempresa já existente: tudo filtrado por `org_id`, com RLS).
- Um mesmo vídeo entra uma vez só na biblioteca da organização (duplicata é evitada pelo id do vídeo).
- O mesmo exercício não pode estar duas vezes na lista pendente do mesmo paciente.
- "Remover" da lista do paciente não apaga o exercício da biblioteca. Remover da biblioteca tira também das listas pendentes dos pacientes (com aviso antes).
- A lista do paciente é um lembrete para o próximo atendimento. Não há data nem séries/repetições nesta versão.
- Os vídeos tocam com o player do YouTube em modo sem cookies de rastreamento, como já é feito hoje.

## Como é feito

- **Busca:** YouTube Data API v3 (`search.list` e `videos.list` para a duração), chamada só pelo servidor. A chave é gratuita e criada pelo próprio usuário no Google Cloud; fica em variável de ambiente (`YOUTUBE_API_KEY`) e nunca no navegador. Cota gratuita: cerca de 100 buscas por dia (cada busca custa 100 de 10.000 unidades). Resultados guardados em cache curto para poupar cota. Sem a chave, a tela Descobrir mostra um aviso claro e o resto do app funciona (a biblioteca ainda aceita cadastrar um vídeo colando o link, como hoje).
- **Dados:** reaproveitar a tabela `exercicios` (já tem nome e `youtube_id`) em vez de criar outra biblioteca; acrescentar categoria. Os campos região, objetivo e nível hoje são obrigatórios: para itens vindos do YouTube eles precisam passar a ser opcionais (decisão do construtor, sem quebrar os exercícios e programas existentes). Nova tabela para a lista pendente do paciente (organização, paciente, exercício, observação, criado em, criado por), com RLS e trilha de auditoria como as demais.
- **Categorias:** as cinco iniciais acima vêm prontas, cada uma com seus termos de busca em português; o usuário pode criar outras (decisão minha: lista inicial; ele disse "Neuro e outras áreas da fisio").
- Segue o padrão do projeto: Next.js e Supabase, ações no servidor, textos em português, testes unitários e pgTAP, E2E do fluxo principal.

## Fora do escopo (não fazer agora)

- Enviar esses exercícios ao paciente por link ou WhatsApp.
- Séries, repetições, agenda do exercício, registro de execução (isso já existe no "programa").
- Subir vídeo próprio do fisioterapeuta ou baixar vídeos.
- Curadoria ou moderação de conteúdo dos vídeos: o fisioterapeuta escolhe o que guardar.

## O que seria um fracasso

- A busca gastar a cota do dia rapidamente ou a chave aparecer no navegador.
- Exercícios e programas que já existem pararem de funcionar ou perderem dados.
- Mais de três toques para ligar um exercício guardado a um paciente.

## Deixado ao construtor

Estrutura exata das tabelas e migração, termos de busca de cada categoria, paginação dos resultados, tempo de cache, layout fino e o texto dos avisos.

## Decisões tomadas depois da revisão (chamadas do autor, para o usuário conferir)

- **O que a "Minha biblioteca" mostra:** todos os exercícios ativos da organização, inclusive os cadastrados antes por formulário. Os que não têm categoria aparecem em "Sem categoria" e podem receber uma categoria a qualquer momento.
- **Remover da biblioteca = esconder.** Usa o campo `ativo` que já existe: o exercício some da biblioteca e das listas pendentes dos pacientes, mas programas existentes (`/p/[token]`) continuam funcionando com ele. Adicionar de novo o mesmo vídeo reativa a linha antiga, sem duplicar.
- **Vídeo que já existe** (mesmo `youtube_id` na mesma organização, mesmo que cadastrado por link e sem categoria): aparece como "Na biblioteca" em Descobrir; em vez de "+ Biblioteca", oferece só definir a categoria se ele não tiver uma. Haverá índice único por organização e vídeo; a migração trata duplicatas antigas, se houver.
- **Categorias:** cada vídeo tem uma só categoria. As categorias são por organização (as cinco iniciais são criadas no primeiro uso), com nome e termos de busca; podem ser criadas e renomeadas, e só excluídas quando estiverem vazias.
- **Cota:** sem contador por organização. Cache de 24 h por busca; se a API responder cota esgotada, a tela diz "limite diário do YouTube atingido, volta amanhã"; chave ausente tem aviso próprio.
