import type { Metadata } from "next";
import { Suspense } from "react";
import { AddWizard } from "@/components/add-wizard";

export const metadata: Metadata = { title: "Tambah anggota" };

export default function AddPage() {
  return (
    <Suspense>
      <AddWizard />
    </Suspense>
  );
}
