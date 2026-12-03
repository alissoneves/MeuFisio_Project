export const MAX_BYTES = 4 * 1024 * 1024; // a hospedagem corta pedidos maiores antes de chegarem ao servidor
export const TIPOS_ACEITOS = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export type TipoAnexo = (typeof TIPOS_ACEITOS)[number];

const ERRO_TIPO = "Envie uma foto (JPEG, PNG ou WEBP) ou um PDF.";

/** O tipo vem do conteúdo (primeiros bytes), nunca só do nome ou do tipo que o navegador declarou. */
export function tipoPeloConteudo(b: Uint8Array): TipoAnexo | null {
  const igual = (...bytes: number[]) => bytes.every((v, i) => b[i] === v);
  if (igual(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (igual(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (igual(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (igual(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "image/webp";
  return null;
}

export function validarArquivo(a: { nome: string; tipo: string; bytes: Uint8Array }): { ok: true; tipo: TipoAnexo } | { ok: false; erro: string } {
  if (a.bytes.length === 0) return { ok: false, erro: "O arquivo está vazio." };
  if (a.bytes.length > MAX_BYTES) return { ok: false, erro: "O arquivo passa de 4 MB." };
  const tipo = tipoPeloConteudo(a.bytes);
  // Alguns celulares mandam o tipo vazio, genérico ou image/jpg: o que vale é o conteúdo.
  const declaradoOk = a.tipo === tipo || a.tipo === "" || a.tipo === "application/octet-stream" || (a.tipo === "image/jpg" && tipo === "image/jpeg");
  if (!tipo || !declaradoOk) return { ok: false, erro: ERRO_TIPO };
  return { ok: true, tipo };
}

/** Nome de arquivo sem caminho, acento nem símbolo; mantém a extensão e cabe em 80 caracteres. */
export function nomeSeguro(nome: string): string {
  const base = nome.split(/[\\/]/).pop() ?? "";
  const limpo = base
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9.]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^[-.]+|[-.]+$/g, "")
    .replace(/-+\./g, ".");
  if (!limpo || !/[A-Za-z0-9]/.test(limpo)) return "arquivo";
  const ponto = limpo.lastIndexOf(".");
  const extensao = ponto > 0 ? limpo.slice(ponto).toLowerCase().slice(0, 6) : "";
  const corpo = (ponto > 0 ? limpo.slice(0, ponto) : limpo).slice(0, 80 - extensao.length);
  return corpo + extensao;
}

export function caminhoDoAnexo(orgId: string, pacienteId: string, id: string, nome: string): string {
  return `${orgId}/${pacienteId}/${id}-${nomeSeguro(nome)}`;
}

export function formatarTamanho(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
