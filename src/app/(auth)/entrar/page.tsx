import { Suspense } from "react";
import { CabecalhoAuth } from "@/components/CabecalhoAuth";
import { FormEntrar } from "./FormEntrar";

export default function EntrarPage() {
  return (
    <>
      <CabecalhoAuth />
      <main>
        <Suspense>
          <FormEntrar />
        </Suspense>
      </main>
    </>
  );
}
