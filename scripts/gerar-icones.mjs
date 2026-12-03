// Gera os ícones PNG do app (o iOS não usa SVG) a partir de public/icone.svg. Rodar: node scripts/gerar-icones.mjs
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const svg = await readFile(new URL("../public/icone.svg", import.meta.url));
const saidas = [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["icon-maskable-512.png", 512], // o desenho já fica dentro da zona segura (75% do quadrado)
  ["apple-touch-icon.png", 180],
];
for (const [nome, tamanho] of saidas) {
  await sharp(svg, { density: 384 }).resize(tamanho, tamanho).png().toFile(new URL(`../public/icons/${nome}`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  console.log("ok", nome);
}
