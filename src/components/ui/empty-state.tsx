import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ icon: Icon, title, description, action, compact = false }: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center ${compact ? "px-4 py-9" : "px-6 py-14"}`}
    >
      <div className="relative mb-4 flex size-12 items-center justify-center rounded-2xl border border-white/8 bg-white/[0.035] text-muted">
        <div className="absolute inset-0 rounded-2xl bg-accent/10 blur-xl" aria-hidden="true" />
        <Icon className="relative size-5" strokeWidth={1.7} />
      </div>
      <p className="text-[13.5px] font-medium text-ink">{title}</p>
      <p className="mt-1.5 max-w-sm text-xs leading-[1.65] text-muted">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
