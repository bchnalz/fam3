import type { Metadata } from "next";
import { ListView } from "@/components/list-view";

export const metadata: Metadata = { title: "Daftar keluarga" };

export default function ListPage() {
  return <ListView />;
}
