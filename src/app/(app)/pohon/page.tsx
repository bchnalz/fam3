import type { Metadata } from "next";
import { TreeView } from "@/components/tree-view";

export const metadata: Metadata = { title: "Pohon keluarga" };

export default function TreePage() {
  return <TreeView />;
}
