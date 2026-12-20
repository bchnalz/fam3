import type { Metadata } from "next";
import { LinkView } from "@/components/link-view";

export const metadata: Metadata = { title: "Sambungkan pohon" };

export default function LinkPage() {
  return <LinkView />;
}
