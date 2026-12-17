import { CheckCircle2, LoaderCircle, XCircle } from "lucide-react";
import type { JobStatus, ServiceStatus } from "@/types";

export const SERVICE_STATUS_META: Record<
  ServiceStatus,
  { label: string; en: string; led: string; text: string; badge: string; hex: string }
> = {
  up: {
    label: "在线",
    en: "UP",
    led: "led-ok",
    text: "text-ok",
    badge: "border-ok/25 bg-ok/10 text-ok",
    hex: "#3ddc97",
  },
  down: {
    label: "离线",
    en: "DOWN",
    led: "led-bad",
    text: "text-bad",
    badge: "border-bad/28 bg-bad/10 text-bad",
    hex: "#ff6b6b",
  },
  unknown: {
    label: "待检测",
    en: "UNKNOWN",
    led: "led-warn",
    text: "text-warn",
    badge: "border-warn/25 bg-warn/10 text-warn",
    hex: "#f5b942",
  },
};

export function StatusLed({
  status,
  className = "",
}: {
  status: ServiceStatus;
  className?: string;
}) {
  return <span className={`led ${SERVICE_STATUS_META[status].led} ${className}`} aria-hidden="true" />;
}

export const JOB_STATUS_META: Record<
  JobStatus,
  { label: string; en: string; text: string; badge: string; iconBox: string; rowAccent: string; hex: string }
> = {
  success: {
    label: "成功",
    en: "SUCCESS",
    text: "text-ok",
    badge: "border-ok/25 bg-ok/10 text-ok",
    iconBox: "border-ok/20 bg-ok/8 text-ok",
    rowAccent: "bg-ok",
    hex: "#3ddc97",
  },
  failed: {
    label: "失败",
    en: "FAILED",
    text: "text-bad",
    badge: "border-bad/28 bg-bad/10 text-bad",
    iconBox: "border-bad/22 bg-bad/8 text-bad",
    rowAccent: "bg-bad",
    hex: "#ff6b6b",
  },
  running: {
    label: "运行中",
    en: "RUNNING",
    text: "text-warn",
    badge: "border-warn/25 bg-warn/10 text-warn",
    iconBox: "border-warn/22 bg-warn/8 text-warn",
    rowAccent: "bg-warn",
    hex: "#f5b942",
  },
};

export function JobStatusIcon({
  status,
  className = "size-4",
}: {
  status: JobStatus;
  className?: string;
}) {
  if (status === "success") {
    return <CheckCircle2 className={`${className} text-ok`} strokeWidth={2.1} aria-hidden="true" />;
  }
  if (status === "failed") {
    return <XCircle className={`${className} text-bad`} strokeWidth={2.1} aria-hidden="true" />;
  }
  return <LoaderCircle className={`${className} animate-spin text-warn`} strokeWidth={2.2} aria-hidden="true" />;
}

/** 右上角的小型「实时」指示 */
export function LiveBadge({ label = "实时同步" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/8 bg-white/3 px-2.5 py-1 font-mono text-[10px] tracking-[0.08em] text-muted uppercase">
      <span className="led led-ok led-xs" aria-hidden="true" />
      {label}
    </span>
  );
}
