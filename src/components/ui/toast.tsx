"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";

type ToastVariant = "success" | "error" | "info";

interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
}

interface ToastItem extends Required<Pick<ToastOptions, "title" | "variant">> {
  id: number;
  description?: string;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_STYLE: Record<
  ToastVariant,
  { icon: typeof CheckCircle2; iconClass: string; border: string; glow: string }
> = {
  success: {
    icon: CheckCircle2,
    iconClass: "text-ok",
    border: "border-ok/25",
    glow: "shadow-[0_20px_45px_-24px_rgba(61,220,151,0.45)]",
  },
  error: {
    icon: XCircle,
    iconClass: "text-bad",
    border: "border-bad/30",
    glow: "shadow-[0_20px_45px_-24px_rgba(255,107,107,0.5)]",
  },
  info: {
    icon: Info,
    iconClass: "text-accent",
    border: "border-accent/30",
    glow: "shadow-[0_20px_45px_-24px_rgba(124,140,255,0.5)]",
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<number, number>>(new Map());
  const idRef = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
    const timer = timersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (options: ToastOptions) => {
      const id = ++idRef.current;
      const item: ToastItem = {
        id,
        title: options.title,
        description: options.description,
        variant: options.variant ?? "info",
      };
      setToasts((prev) => [...prev.slice(-2), item]);
      const lifetime = item.variant === "error" ? 5600 : 3800;
      const timer = window.setTimeout(() => dismiss(id), lifetime);
      timersRef.current.set(id, timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed right-4 bottom-4 z-[120] flex w-[min(370px,calc(100vw-2rem))] flex-col gap-2.5 sm:right-6 sm:bottom-6"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((item) => {
          const style = VARIANT_STYLE[item.variant];
          const Icon = style.icon;
          return (
            <div
              key={item.id}
              role="status"
              className={`toast-in pointer-events-auto flex items-start gap-3 rounded-xl border ${style.border} bg-[#111418]/95 px-3.5 py-3 backdrop-blur-xl ${style.glow}`}
            >
              <Icon className={`mt-0.5 size-4.5 shrink-0 ${style.iconClass}`} strokeWidth={2.2} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium leading-5 text-ink">{item.title}</p>
                {item.description ? (
                  <p className="mt-0.5 break-words text-xs leading-[1.55] text-muted">
                    {item.description}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="-mr-1 -mt-1 flex size-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-white/6 hover:text-ink"
                aria-label="关闭提示"
              >
                <X className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast 必须在 ToastProvider 内使用");
  }
  return context;
}
