import { CabecalhoApp } from "@/components/CabecalhoApp";

const h2 = { fontSize: 18 } as const;

export default function PrivacidadePage() {
  return (
    <>
      <CabecalhoApp />
      <main style={{ maxWidth: 640, margin: "0 auto", padding: "0 16px 32px", lineHeight: 1.6 }}>
        {/* revisar com advogado de LGPD antes de vender */}
        <h1 style={{ fontSize: 24 }}>Política de privacidade</h1>
        <p>
          O MeuFisio ajuda fisioterapeutas a organizar agenda, prontuário, exercícios e financeiro. Tratamos os dados conforme a Lei
          Geral de Proteção de Dados (LGPD). Dados de saúde são dados sensíveis, e por isso coletamos só o necessário.
        </p>

        <h2 style={h2}>Quem é responsável pelos dados dos pacientes</h2>
        <p>
          O profissional ou o consultório que usa o MeuFisio é o responsável (controlador) pelos dados dos seus pacientes e por obter o
          consentimento deles. O MeuFisio atua como operador: guarda e processa esses dados apenas para entregar o serviço.
        </p>

        <h2 style={h2}>Dados que tratamos</h2>
        <ul>
          <li>Da sua conta: nome, e-mail e a data em que você aceitou estes termos.</li>
          <li>Do consultório: nome, CREFITO, telefone e cidade.</li>
          <li>
            Dos pacientes: identificação, CPF, convênio, contato e endereço, nome e telefone do contato de emergência (dado de outra pessoa, informado pelo paciente), queixa e diagnóstico, atendimentos, evoluções e adendos, avaliações e
            questionários, programas de exercícios e registros de execução, pacotes e lançamentos financeiros, as fichas de avaliação que você preenche (campos criados por você) e os lembretes de reenvio de questionário, e fotos, exames e PDFs anexados à ficha
            (guardados em área privada, acessíveis só por link temporário).
          </li>
          <li>
            Registros de uso: quem alterou os prontuários, os pacientes, os lançamentos e os atendimentos, turmas e pacotes, e quando
            (trilha de auditoria).
          </li>
        </ul>

        <h2 style={h2}>Com quem os dados passam</h2>
        <p>Não vendemos dados nem os usamos para publicidade. Para o serviço funcionar, alguns terceiros participam:</p>
        <ul>
          <li>
            <strong>Hospedagem e banco de dados (Supabase):</strong> guarda a conta e todos os dados do app, com acesso restrito por
            consultório.
          </li>
          <li>
            <strong>Hospedagem do aplicativo (Vercel):</strong> as páginas e a lógica do app rodam na Vercel, por onde passam as
            requisições do app, inclusive as que levam dados de pacientes.
          </li>
          <li>
            <strong>Ditado por voz:</strong> usa o reconhecimento de voz do seu navegador (por exemplo, Chrome ou Edge). O áudio é
            enviado ao fornecedor do navegador para virar texto, e o MeuFisio não recebe nem guarda o áudio.
          </li>
          <li>
            <strong>Organizar com IA (opcional):</strong> se você usar, o texto do ditado, a queixa principal, o diagnóstico clínico e a última evolução assinada
            do paciente são enviados à Anthropic (Claude) para virar uma evolução. O mesmo vale ao pedir para resumir o histórico ou sugerir objetivos e plano:
            nesses casos seguem a queixa, o diagnóstico, as evoluções assinadas mais recentes e os resultados das avaliações mais recentes (escala, pontuação e data). Os anexos nunca são enviados à IA. O pedido não leva nome, CPF, telefone nem endereço
            do cadastro do paciente, mas esses textos foram escritos por você e podem conter nomes: evite escrevê-los. Não guardamos
            o que foi enviado além da evolução que você revisar e salvar. A decisão clínica é sempre sua.
          </li>
          <li>
            <strong>Rota no mapa:</strong> o botão de rota abre o Google Maps. O endereço do paciente é enviado ao Google Maps quando
            você toca nele.
          </li>
          <li>
            <strong>WhatsApp:</strong> os botões abrem o seu WhatsApp com a mensagem pronta. A mensagem passa pelo WhatsApp (Meta), e o
            MeuFisio só registra que você tocou no botão.
          </li>
          <li>
            <strong>Busca de vídeos de exercícios:</strong> a aba &ldquo;Descobrir&rdquo; consulta o YouTube (Google) pelo nosso servidor.
            Vai ao Google só o termo que você digita e o da categoria escolhida, nunca dados de pacientes.
          </li>
          <li>
            <strong>Vídeos de exercícios (YouTube):</strong> quando o exercício tem vídeo, a página do paciente carrega o player do
            YouTube, em modo sem cookies de rastreamento.
          </li>
        </ul>

        <p>
          Alguns desses fornecedores processam dados fora do Brasil (a Anthropic e o reconhecimento de voz do navegador, por exemplo).
          Ao usar esses recursos, você concorda com essa transferência.
        </p>

        <h2 style={h2}>Dados guardados no seu aparelho</h2>
        <p>
          O aplicativo não guarda telas de pacientes no aparelho: só arquivos do próprio aplicativo (imagens, estilos e programa) ficam
          guardados para abrir mais rápido. Ele precisa de internet para mostrar dados. Arquivos baixados, como o relatório em PDF e a
          exportação de dados, ficam na pasta de downloads do aparelho, e a guarda deles é sua responsabilidade. Em aparelho
          compartilhado, saia da conta ao terminar.
        </p>

        <h2 style={h2}>Links enviados ao paciente</h2>
        <p>
          Confirmação de consulta, questionários e programa de exercícios abrem por um link único, sem login. Quem tiver o link acessa
          aquela página, que mostra só o primeiro nome do paciente e o necessário. Os links expiram ou deixam de valer quando o
          programa é encerrado ou o questionário é respondido.
        </p>

        <h2 style={h2}>Quanto tempo guardamos</h2>
        <p>
          O prontuário tem dever de guarda de longo prazo. Por isso o MeuFisio não apaga evolução nem anexo: a evolução assinada não pode ser
          alterada, e correções são feitas por adendo. As fichas preenchidas não são alteradas nem apagadas: mudar um modelo de ficha não muda as já preenchidas. Arquivar um paciente mantém os dados.
        </p>

        <h2 style={h2}>Direitos dos titulares</h2>
        <p>
          O paciente pode pedir acesso, correção e cópia dos seus dados ao profissional que o atende. O profissional exporta tudo em um
          arquivo (com a lista dos anexos) pelo botão &ldquo;Exportar dados do paciente&rdquo;, na ficha. Pedidos de eliminação respeitam o dever de guarda do
          prontuário. Para dados da sua conta, fale com quem convidou você para o MeuFisio.
        </p>
      </main>
    </>
  );
}
