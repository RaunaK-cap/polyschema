import type { Metadata } from "next";
import { Workspace } from "@/components/workspace/workspace";

export const metadata: Metadata = { title: "Canvas · Polyschema" };

export default function CanvasPage() {
  return <Workspace />;
}
