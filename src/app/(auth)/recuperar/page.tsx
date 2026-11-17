import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { FormRecuperar } from "./FormRecuperar";

export default function RecuperarPage() {
  return (
    <>
      <CabecalhoApp />
      <main>
        <Suspense>
          <FormRecuperar />
        </Suspense>
      </main>
    </>
  );
}
