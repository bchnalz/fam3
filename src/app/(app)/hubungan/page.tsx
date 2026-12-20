import type { Metadata } from "next";
import { Suspense } from "react";
import { RelationView } from "@/components/relation-view";

export const metadata: Metadata = { title: "Cek hubungan" };

export default function RelationPage() {
  return (
    <Suspense>
      <RelationView />
    </Suspense>
  );
}
