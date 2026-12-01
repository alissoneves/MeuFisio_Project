import { Suspense } from "react";
import { CabecalhoAuth } from "@/components/CabecalhoAuth";
import { FormRecuperar } from "./FormRecuperar";

export default function RecuperarPage() {
  return (
    <>
      <CabecalhoAuth />
      <main>
        <Suspense>
          <FormRecuperar />
        </Suspense>
      </main>
    </>
  );
}
