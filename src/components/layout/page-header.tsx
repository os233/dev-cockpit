"use client";

import type { ReactNode } from "react";

interface PageHeaderProps {
  section: string;
  title: string;
  description: string;
  actions?: ReactNode;
}

export function PageHeader({ section, title, description, actions }: PageHeaderProps) {
  return (
    <header className="rise mb-6 flex flex-col gap-5 lg:mb-7 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <div className="eyebrow mb-2.5">
          <span className="text-accent">~/</span>
          <span>workspace</span>
          <span className="text-white/20">/</span>
          <span className="text-muted">{section}</span>
        </div>
        <h1 className="text-[26px] leading-[1.12] font-semibold tracking-[-0.035em] text-ink sm:text-[30px]">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-[13px] leading-[1.65] text-muted sm:text-[13.5px]">
          {description}
        </p>
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">{actions}</div>
      ) : null}
    </header>
  );
}
