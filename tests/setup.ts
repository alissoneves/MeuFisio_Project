import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { definirFonteUsuario } from "@/lib/casos/fila-offline";

// Casos no IndexedDB têm dono: nos testes, o usuário é sempre "u1".
beforeEach(() => definirFonteUsuario(async () => "u1"));

afterEach(() => {
  if (typeof document === "undefined") return; // testes com @vitest-environment node
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-tema");
});
