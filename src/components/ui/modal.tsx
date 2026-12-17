"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

type ModalSize = "sm" | "md" | "lg" | "xl";

const SIZE_CLASS: Record<ModalSize, string> = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
  xl: "max-w-3xl",
};

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: ModalSize;
  /** 点击遮罩或按 Esc 是否关闭，默认 true */
  dismissible?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  description,
  icon,
  children,
  footer,
  size = "md",
  dismissible = true,
}: ModalProps) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    const previousActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      const preferred = panel.querySelector<HTMLElement>("[data-autofocus]");
      (preferred ?? panel).focus({ preventScroll: true });
    }, 30);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && dismissible) {
        event.preventDefault();
        onCloseRef.current();
      }
      if (event.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (event.shiftKey && (active === first || active === panelRef.current)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousActive?.focus?.({ preventScroll: true });
    };
  }, [open, dismissible]);

  if (!open || typeof document === "undefined") return null;

  const requestClose = () => {
    if (dismissible) onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] overflow-y-auto">
      <div
        className="overlay-in fixed inset-0 bg-black/72 backdrop-blur-[3px]"
        aria-hidden="true"
        onClick={requestClose}
      />
      <div className="flex min-h-full items-center justify-center p-4 sm:p-6">
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descId : undefined}
          tabIndex={-1}
          className={`modal-pop relative z-10 my-auto w-full ${SIZE_CLASS[size]} overflow-hidden rounded-2xl border border-white/12 bg-[#0f1216] shadow-[0_40px_90px_-30px_rgba(0,0,0,0.95),inset_0_1px_0_rgba(255,255,255,0.06)] outline-none`}
        >
          <div className="flex items-start gap-3.5 border-b border-white/6 px-5 py-4.5 sm:px-6">
            {icon ? (
              <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-white/8 bg-white/4 text-accent">
                {icon}
              </div>
            ) : null}
            <div className="min-w-0 flex-1 pr-2">
              <h2 id={titleId} className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
                {title}
              </h2>
              {description ? (
                <p id={descId} className="mt-1 text-xs leading-[1.65] text-muted">
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={requestClose}
              disabled={!dismissible}
              className="icon-btn icon-btn-sm -mr-1.5 -mt-1"
              aria-label="关闭弹窗"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="px-5 py-5 sm:px-6">{children}</div>

          {footer ? (
            <div className="flex flex-col-reverse gap-2 border-t border-white/6 bg-black/18 px-5 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-6">
              {footer}
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
