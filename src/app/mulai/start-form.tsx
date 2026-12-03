"use client";

import { useRouter } from "next/navigation";
import { startTreeAction } from "@/app/(app)/actions";
import { emptyPerson, PersonForm, toInput } from "@/components/person-form";

export function StartForm({ suggestedName }: { suggestedName: string }) {
  const router = useRouter();
  const [given, ...rest] = suggestedName.includes("@") ? [""] : suggestedName.split(" ");
  return (
    <PersonForm
      initial={{ ...emptyPerson, givenName: given ?? "", surname: rest.join(" ") }}
      submitLabel="Buat pohon saya"
      self
      onCancel={() => router.push("/")}
      onSubmit={async (v) => {
        const res = await startTreeAction({ ...toInput(v), isDeceased: false });
        if (!res.ok) return res.error;
        router.replace("/pohon");
        return null;
      }}
    />
  );
}
