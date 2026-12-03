import postgres from "postgres";

// Duas transações do mesmo usuário chamam criar_organizacao ao mesmo tempo (duas abas, retry de rede).
// A segunda precisa esperar a primeira e recusar; sem a trava, as duas criam uma organização.
// Não pode ser pgTAP: exige duas conexões. Cria um usuário de teste e apaga tudo no fim.
const ID = "00000000-0000-0000-0000-0000000000c0";

async function main() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error("SUPABASE_DB_URL não definida (.env.local).");
  const admin = postgres(url, { max: 1, onnotice: () => {} });
  const a = postgres(url, { max: 1, onnotice: () => {} });
  const b = postgres(url, { max: 1, onnotice: () => {} });
  let falhou = false;
  try {
    await admin.unsafe("update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico'");
    await admin.unsafe(
      `insert into auth.users (id, aud, role, email) values ('${ID}', 'authenticated', 'authenticated', 'concorrencia@teste.local')`,
    );
    await admin.unsafe("update public.config_app set valor = 'false'::jsonb where chave = 'cadastro_publico'");

    // Pré-conecta: a latência do pooler não pode decidir quem chega primeiro.
    await Promise.all([a`select 1`, b`select 1`]);

    const chamar = (tx: postgres.TransactionSql) =>
      tx.unsafe(`select set_config('request.jwt.claims', '{"sub":"${ID}","role":"authenticated"}', true)`).then(() =>
        tx.unsafe("set local role authenticated").then(() =>
          tx.unsafe("select public.criar_organizacao('Concorrência', 'clinica', null, null, null)"),
        ),
      );

    let liberarA!: () => void;
    let aInseriu!: () => void;
    const aberturaA = new Promise<void>((r) => (liberarA = r));
    const sinalA = new Promise<void>((r) => (aInseriu = r));
    const txA = a.begin(async (tx) => {
      await chamar(tx);
      aInseriu();
      await aberturaA; // A insere e só confirma depois que B já tentou
    });
    await sinalA; // B só começa depois que A inseriu (sem confirmar)
    const txB = b.begin((tx) => chamar(tx)).then(
      () => "criou",
      (e: Error) => e.message,
    );
    await new Promise((r) => setTimeout(r, 1500)); // B já executou a função; com a trava ele está esperando
    liberarA();
    await txA;
    const resultadoB = await txB;

    const { count } = (await admin.unsafe(`select count(*)::int as count from public.membros where user_id = '${ID}'`))[0] as unknown as {
      count: number;
    };
    console.log(`B: ${resultadoB}; organizações do usuário: ${count}`);
    if (resultadoB === "criou" || count !== 1) {
      falhou = true;
      console.error("FALHA: a segunda chamada simultânea criou outra organização.");
    } else if (!resultadoB.includes("Você já tem um consultório.")) {
      falhou = true;
      console.error(`FALHA: mensagem inesperada: ${resultadoB}`);
    } else {
      console.log("ok - chamadas simultâneas criam uma única organização");
    }
  } finally {
    const orgs = await admin.unsafe(`select org_id from public.membros where user_id = '${ID}'`);
    await admin.unsafe(`delete from auth.users where id = '${ID}'`);
    for (const o of orgs) await admin.unsafe(`delete from public.organizacoes where id = '${o.org_id}'`);
    await admin.unsafe("update public.config_app set valor = 'false'::jsonb where chave = 'cadastro_publico'");
    await Promise.all([admin.end(), a.end(), b.end()]);
  }
  process.exit(falhou ? 1 : 0);
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exit(1);
});
