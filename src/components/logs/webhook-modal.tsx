"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Braces,
  Check,
  Copy,
  Info,
  Lock,
  SquareTerminal,
  Terminal,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { copyToClipboard } from "@/lib/client";

type SampleTab = "curl" | "python" | "shell";

const TABS: Array<{ id: SampleTab; label: string; icon: typeof Terminal }> = [
  { id: "curl", label: "cURL", icon: Terminal },
  { id: "python", label: "Python", icon: Braces },
  { id: "shell", label: "Shell", icon: SquareTerminal },
];

const FIELDS: Array<{ name: string; required: boolean; desc: string }> = [
  { name: "job_name", required: true, desc: "任务 / 脚本名称，1–120 个字符" },
  { name: "status", required: true, desc: "success · failed · running 三选一" },
  { name: "duration_ms", required: false, desc: "执行耗时（毫秒），非负数字" },
  { name: "output_summary", required: false, desc: "输出摘要或完整日志，最多 20000 字符" },
];

function buildSamples(endpoint: string): Record<SampleTab, { filename: string; code: string }> {
  const curl = [
    `curl -sS -X POST '${endpoint}' \\`,
    `  -H 'Content-Type: application/json' \\`,
    `  -d '{`,
    `    "job_name": "nightly-backup",`,
    `    "status": "success",`,
    `    "duration_ms": 1840,`,
    `    "output_summary": "Backup completed: 128 MB uploaded to s3://local-archive"`,
    `  }'`,
  ].join("\n");

  const python = `import json
import time
import urllib.request

LOG_URL = "${endpoint}"

def report_job(job_name: str, status: str, duration_ms: int, output_summary: str) -> None:
    payload = json.dumps({
        "job_name": job_name,
        "status": status,
        "duration_ms": duration_ms,
        "output_summary": output_summary,
    }).encode("utf-8")
    request = urllib.request.Request(
        LOG_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            print(f"[dev-cockpit] log accepted: HTTP {response.status}")
    except Exception as exc:
        print(f"[dev-cockpit] log report failed: {exc}")

# 在脚本结束前调用；任务异常时把 status 改成 "failed"
started_at = time.perf_counter()
# ... your job logic here ...
duration_ms = int((time.perf_counter() - started_at) * 1000)
report_job("nightly-backup", "success", duration_ms, "Backup completed: 128 MB uploaded")
`;

  const shell = `# 在脚本末尾调用：report_job <status> <job_name> <start_ms> [summary]
report_job() {
  local status="$1" job_name="$2" start_ms="$3" summary="\${4:-completed}"
  local duration_ms=$(( $(date +%s) * 1000 - start_ms ))
  curl -sS -X POST "${endpoint}" \\
    -H "Content-Type: application/json" \\
    --data-binary @- >/dev/null <<EOF
{"job_name":"\${job_name}","status":"\${status}","duration_ms":\${duration_ms},"output_summary":"\${summary}"}
EOF
}

START_MS=$(( $(date +%s) * 1000 ))
# ... your job logic ...
report_job success "sync-dotfiles" "$START_MS" "Dotfiles synced"
`;

  return {
    curl: { filename: "request.sh", code: curl },
    python: { filename: "report_job.py", code: python },
    shell: { filename: "job.sh", code: shell },
  };
}

interface WebhookModalProps {
  open: boolean;
  onClose: () => void;
}

export function WebhookModal({ open, onClose }: WebhookModalProps) {
  const { toast } = useToast();
  const [origin, setOrigin] = useState("http://localhost:3000");
  const [tab, setTab] = useState<SampleTab>("curl");
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setTab("curl");
      setCopied(false);
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    };
  }, []);

  const endpoint = `${origin}/api/logs`;
  const samples = useMemo(() => buildSamples(endpoint), [endpoint]);
  const active = samples[tab];

  const handleCopy = async () => {
    const ok = await copyToClipboard(active.code);
    if (!ok) {
      toast({
        variant: "error",
        title: "复制失败",
        description: "浏览器拒绝了剪贴板访问，请手动选中代码复制。",
      });
      return;
    }
    setCopied(true);
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      icon={<Terminal className="size-4" />}
      title="接入示例"
      description="把任意一段代码粘贴到你的 Python / Shell 脚本末尾。脚本每执行一次，就会把状态与输出写入这台机器上的 Dev Cockpit。"
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          完成
        </button>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-[11.5px] leading-[1.6] text-muted">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-ok" />
            <span>
              <span className="font-medium text-[#d3d9e2]">免鉴权本地 Webhook</span>
              <span className="mx-1.5 text-white/15">·</span>
              仅监听 127.0.0.1，无需 Token，直接 POST 即可。
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 rounded-lg border border-white/[0.08] bg-black/35 px-2.5 py-1.5 font-mono text-[11px]">
            <span className="rounded border border-accent/25 bg-accent/10 px-1.5 py-0.5 text-[9.5px] font-medium tracking-[0.08em] text-accent">
              POST
            </span>
            <span className="max-w-[260px] truncate text-[#cdd4df]" title={endpoint}>
              {endpoint}
            </span>
          </div>
        </div>

        <div>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex rounded-[10px] border border-white/[0.07] bg-black/25 p-1"
              role="tablist"
              aria-label="接入示例语言"
            >
              {TABS.map((item) => {
                const Icon = item.icon;
                const selected = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setTab(item.id);
                      setCopied(false);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-mono text-[11.5px] transition-colors ${
                      selected
                        ? "bg-white/[0.09] text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    <Icon className="size-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
            <span className="font-mono text-[10px] tracking-[0.06em] text-faint">
              {active.filename}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-white/[0.085] bg-[#07090c] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)]">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.06] bg-white/[0.018] px-3.5 py-2">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="size-2 rounded-full bg-[#ff5f57]/70" />
                <span className="size-2 rounded-full bg-[#febc2e]/70" />
                <span className="size-2 rounded-full bg-[#28c840]/70" />
                <span className="ml-2 font-mono text-[10px] tracking-[0.06em] text-faint">
                  {active.filename}
                </span>
              </div>
              <button
                type="button"
                className={`btn btn-xs ${copied ? "btn-secondary text-ok" : "btn-secondary"}`}
                onClick={() => void handleCopy()}
              >
                {copied ? <Check className="size-3 text-ok" /> : <Copy className="size-3" />}
                {copied ? "已复制" : "复制代码"}
              </button>
            </div>
            <pre className="max-h-[310px] overflow-auto p-4 font-mono text-[11.5px] leading-[1.72] whitespace-pre text-[#d4dae4]">
              <code>{active.code}</code>
            </pre>
          </div>
          {tab === "shell" ? (
            <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-faint">
              <Info className="mt-0.5 size-3 shrink-0" />
              Shell 版本适合不含双引号的纯文本摘要；输出复杂或包含引号时，建议使用 Python 版本。
            </p>
          ) : (
            <p className="mt-2 text-[11px] leading-relaxed text-faint">
              示例自带异常处理：即使上报失败也不会中断你的主流程；也可在脚本出错时把 status 传为{" "}
              <code className="font-mono text-muted">failed</code>。
            </p>
          )}
        </div>

        <div>
          <p className="mb-2 font-mono text-[10px] tracking-[0.14em] text-faint uppercase">
            Request body
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div
                key={field.name}
                className="rounded-lg border border-white/[0.055] bg-white/[0.018] px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <code className="font-mono text-[11px] text-accent">{field.name}</code>
                  {field.required ? (
                    <span className="rounded border border-warn/25 bg-warn/10 px-1 py-px text-[9px] leading-4 text-warn">
                      必填
                    </span>
                  ) : (
                    <span className="rounded border border-white/10 px-1 py-px text-[9px] leading-4 text-faint">
                      可选
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{field.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
