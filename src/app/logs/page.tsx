import type { Metadata } from "next";
import { LogsClient } from "@/components/logs/logs-client";

export const metadata: Metadata = {
  title: "任务日志",
};

export default function LogsPage() {
  return <LogsClient />;
}
