import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { Relatorio } from "@/lib/relatorio";

const VERDE = "#0a8a5f";
const CINZA = "#555555";

const estilos = StyleSheet.create({
  pagina: { padding: 40, fontSize: 11, fontFamily: "Helvetica", color: "#111111" },
  cabecalho: { borderBottomWidth: 2, borderBottomColor: VERDE, paddingBottom: 8, marginBottom: 14 },
  consultorio: { fontSize: 16, fontFamily: "Helvetica-Bold", color: VERDE },
  contato: { fontSize: 9, color: CINZA, marginTop: 2 },
  titulo: { fontSize: 14, fontFamily: "Helvetica-Bold", marginBottom: 2 },
  periodo: { fontSize: 10, color: CINZA, marginBottom: 12 },
  secao: { marginBottom: 12 },
  secaoTitulo: { fontSize: 12, fontFamily: "Helvetica-Bold", color: VERDE, marginBottom: 4 },
  linha: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  barraFundo: { height: 8, backgroundColor: "#e6e6e6", flexGrow: 1, marginHorizontal: 8, alignSelf: "center" },
  barra: { height: 8, backgroundColor: VERDE },
  rodape: { position: "absolute", bottom: 24, left: 40, right: 40, fontSize: 8, color: CINZA, textAlign: "center" },
});

/** AAAA-MM-DD → dd/mm/aaaa. */
export function dataBR(d: string): string {
  const [a, m, dia] = d.split("-");
  return `${dia}/${m}/${a}`;
}

function sinal(v: number): string {
  return v > 0 ? `+${v}` : v < 0 ? `-${Math.abs(v)}` : "0";
}

export function RelatorioPdf({ r }: { r: Relatorio }) {
  const contato = [r.org.crefito, r.org.telefone, r.org.cidade].filter(Boolean).join("  |  ");
  return (
    <Document title={`Relatório de evolução - ${r.paciente.nome}`} author={r.org.nome}>
      <Page size="A4" style={estilos.pagina}>
        <View style={estilos.cabecalho}>
          <Text style={estilos.consultorio}>{r.org.nome}</Text>
          {contato ? <Text style={estilos.contato}>{contato}</Text> : null}
        </View>
        <Text style={estilos.titulo}>Relatório de evolução</Text>
        <Text style={estilos.periodo}>{`Período: ${dataBR(r.periodo.de)} a ${dataBR(r.periodo.ate)}`}</Text>

        <View style={estilos.secao}>
          <Text style={estilos.secaoTitulo}>Paciente</Text>
          <Text>{r.paciente.nome + (r.paciente.idade !== null ? `, ${r.paciente.idade} anos` : "")}</Text>
          {r.paciente.queixa ? <Text>{`Queixa: ${r.paciente.queixa}`}</Text> : null}
        </View>

        {r.sessoes !== undefined ? (
          <View style={estilos.secao}>
            <Text style={estilos.secaoTitulo}>Sessões</Text>
            <Text>{`${r.sessoes} ${r.sessoes === 1 ? "sessão realizada" : "sessões realizadas"} no período.`}</Text>
          </View>
        ) : null}

        {r.avaliacoes ? (
          <View style={estilos.secao}>
            <Text style={estilos.secaoTitulo}>Avaliações</Text>
            {r.avaliacoes.length === 0 ? <Text>Nenhuma avaliação no período.</Text> : null}
            {r.avaliacoes.map((a) => (
              <View key={a.nome} style={estilos.linha} wrap={false}>
                <Text>{a.nome}</Text>
                <Text>
                  {a.quantidade > 1
                    ? `${a.inicial.total}/${a.inicial.maximo} (${dataBR(a.inicial.data)}) para ${a.atual.total}/${a.atual.maximo} (${dataBR(a.atual.data)}), variação ${sinal(a.variacao ?? 0)}`
                    : `${a.atual.total}/${a.atual.maximo} (${dataBR(a.atual.data)})`}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {r.dor ? (
          <View style={estilos.secao}>
            <Text style={estilos.secaoTitulo}>Dor ao longo do período (0 a 10)</Text>
            {r.dor.length === 0 ? <Text>Sem registros de dor no período.</Text> : null}
            {r.dor.map((p) => (
              <View key={p.data} style={estilos.linha} wrap={false}>
                <Text>{dataBR(p.data)}</Text>
                <View style={estilos.barraFundo}>
                  <View style={{ ...estilos.barra, width: `${p.dor * 10}%` }} />
                </View>
                <Text>{String(p.dor)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {r.adesao ? (
          <View style={estilos.secao}>
            <Text style={estilos.secaoTitulo}>Adesão aos exercícios</Text>
            {r.adesao.length === 0 ? <Text>Sem programa de exercícios no período.</Text> : null}
            {r.adesao.map((a) => (
              <View key={a.programa} style={estilos.linha} wrap={false}>
                <Text>{a.programa}</Text>
                <Text>
                  {a.percentual === null ? "sem dias prescritos no período" : `${a.feitos} de ${a.prescritos} dias (${a.percentual}%)`}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {r.resumo ? (
          <View style={estilos.secao}>
            <Text style={estilos.secaoTitulo}>Resumo da evolução</Text>
            <Text>{r.resumo}</Text>
          </View>
        ) : null}

        {r.proximos ? (
          <View style={estilos.secao}>
            <Text style={estilos.secaoTitulo}>Próximos passos</Text>
            <Text>{r.proximos}</Text>
          </View>
        ) : null}

        <Text style={estilos.rodape} fixed>{`Gerado em ${dataBR(r.geradoEm)} pelo MeuFisio`}</Text>
      </Page>
    </Document>
  );
}

export async function gerarPdfRelatorio(r: Relatorio): Promise<Buffer> {
  return renderToBuffer(<RelatorioPdf r={r} />);
}
