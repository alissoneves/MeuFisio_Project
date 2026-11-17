import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { FormEntrar } from "./FormEntrar";

export default function EntrarPage() {
  return (
    <>
      <CabecalhoApp />
      <main>
        <Suspense>
          <FormEntrar />
        </Suspense>
      </main>
    </>
  );
}
