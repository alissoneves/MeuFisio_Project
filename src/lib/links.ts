import { createHash, randomBytes } from "node:crypto";

/** Token do link público: 32 bytes aleatórios em base64url (43 caracteres). */
export function gerarToken(): string {
  return randomBytes(32).toString("base64url");
}

/** O banco guarda só o hash: quem lê a tabela não consegue montar um link. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** O link de confirmação expira 24 h depois do fim do atendimento. */
export function expiraConfirmacao(inicio: Date, duracaoMin: number): Date {
  return new Date(inicio.getTime() + duracaoMin * 60_000 + 24 * 60 * 60_000);
}
