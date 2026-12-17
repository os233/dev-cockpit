import type { Metadata } from "next";
import { OverviewClient } from "@/components/overview/overview-client";

export const metadata: Metadata = {
  title: { absolute: "运行总览 · Dev Cockpit" },
};

export default function OverviewPage() {
  return <OverviewClient />;
}
