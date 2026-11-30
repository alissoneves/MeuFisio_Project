export type EstadoAcesso = {
  logado: boolean;
  emailConfirmado: boolean;
  termosAceitos: boolean;
  temOrganizacao: boolean;
};

const ROTAS_PUBLICAS = ["/entrar", "/cadastrar", "/recuperar", "/auth/confirmar", "/termos", "/privacidade", "/c", "/q", "/p"];

function ehPublica(caminho: string): boolean {
  return ROTAS_PUBLICAS.some((r) => caminho === r || caminho.startsWith(`${r}/`));
}

/** Para onde redirecionar (ou null para seguir) dado o estado do usuário e a rota pedida. */
export function destinoDeAcesso(estado: EstadoAcesso, caminho: string): string | null {
  const publica = ehPublica(caminho);
  if (!estado.logado) return publica ? null : "/entrar";
  if (publica) {
    const completo = estado.emailConfirmado && estado.termosAceitos;
    return completo && (caminho === "/entrar" || caminho === "/cadastrar") ? "/" : null;
  }
  if (!estado.emailConfirmado) return "/entrar?confirme=1";
  if (!estado.termosAceitos) return "/termos?aceitar=1";
  if (!estado.temOrganizacao) return caminho === "/boas-vindas" ? null : "/boas-vindas";
  if (caminho === "/boas-vindas") return "/";
  return null;
}

/**
 * Resultado da consulta de `membros` no proxy. Se a consulta falhar (instabilidade, código novo antes da
 * migração), segue como se houvesse organização: o erro não pode mandar todos os usuários ao onboarding.
 */
export function resolverTemOrganizacao(vinculos: unknown[] | null, erro: unknown): boolean {
  if (erro) return true;
  return (vinculos?.length ?? 0) > 0;
}

/** Rotas do assistente de diagnóstico da v1: o código fica no repositório, mas não são mais servidas. */
const ROTAS_DESATIVADAS = ["/avaliar", "/investigar", "/casos", "/buscar", "/glossario", "/api/casos"];

export function rotaDesativada(caminho: string): boolean {
  return ROTAS_DESATIVADAS.some((r) => caminho === r || caminho.startsWith(`${r}/`));
}

const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Código de convite de 8 caracteres, sem caracteres ambíguos (O, 0, I, 1, L). */
export function gerarCodigoConvite(): string {
  const limite = 256 - (256 % ALFABETO.length); // evita viés de módulo
  let codigo = "";
  while (codigo.length < 8) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) {
      if (b < limite && codigo.length < 8) codigo += ALFABETO[b % ALFABETO.length];
    }
  }
  return codigo;
}

export const MSG_SO_CONVITE = "Cadastro apenas por convite. Peça um convite a quem te indicou o MeuFisio.";

/** Traduz mensagens de erro do Supabase Auth para texto amigável. */
export function mensagemDeErroAuth(mensagem: string): string {
  const m = mensagem.toLowerCase();
  if (m.includes("cadastro apenas por convite") || m.includes("database error saving new user")) {
    return MSG_SO_CONVITE;
  }
  if (m.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (m.includes("already registered")) return "Este e-mail já está cadastrado. Tente entrar.";
  if (m.includes("email not confirmed")) return "Confirme seu e-mail antes de entrar.";
  if (m.includes("password") && m.includes("characters")) return "A senha precisa ter ao menos 8 caracteres.";
  return "Não foi possível concluir. Tente novamente.";
}

/** Aceita apenas caminhos internos (evita redirecionamento aberto). */
export function caminhoInterno(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/";
}

/** Linha de um convite novo (script `convite:criar`): código já no formato do formulário. */
export function dadosNovoConvite(email: string | null, agora: Date = new Date(), dias = 14) {
  return {
    codigo: gerarCodigoConvite(),
    email,
    expira_em: new Date(agora.getTime() + dias * 24 * 60 * 60 * 1000).toISOString(),
  };
}
