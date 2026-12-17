import { getService, listServices, saveProbeResult } from "./services";
import type { CheckAllResult, CheckResult, ProbeMethod, Service, ServiceStatus } from "@/types";

export const PROBE_TIMEOUT_MS = 5000;

export interface ProbeOutcome {
  status: Extract<ServiceStatus, "up" | "down">;
  latency_ms: number | null;
  detail: string;
}

/**
 * 真实发起一次 HTTP 探测。
 * - 任意响应（含 4xx/5xx）都记录往返耗时；网络错误或超时时延迟为 null
 * - 仅 2xx / 3xx 判为 up
 */
export async function probeUrl(url: string, method: ProbeMethod): Promise<ProbeOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  const startedAt = performance.now();

  try {
    const response = await fetch(url, {
      method,
      redirect: "follow",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        "user-agent": "DevCockpit-Probe/1.0 (+local-ops-dashboard)",
        accept: "*/*",
      },
    });

    const latency = Math.max(0, Math.round(performance.now() - startedAt));
    // 释放响应体，避免 keep-alive 连接被占用
    try {
      await response.body?.cancel();
    } catch {
      // 忽略取消耗时的异常
    }

    const isUp = response.status >= 200 && response.status < 400;
    return {
      status: isUp ? "up" : "down",
      latency_ms: latency,
      detail: `HTTP ${response.status}`,
    };
  } catch (error) {
    const isAbort =
      error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
    return {
      status: "down",
      latency_ms: null,
      detail: isAbort
        ? `timeout after ${PROBE_TIMEOUT_MS}ms`
        : `network error: ${error instanceof Error ? error.message : String(error)}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** 探测单个服务并将结果写回 SQLite；服务不存在时返回 null */
export async function checkService(id: number): Promise<CheckResult | null> {
  const service = getService(id);
  if (!service) return null;

  const outcome = await probeUrl(service.url, service.method);
  const checkedAt = new Date().toISOString();
  const updated = saveProbeResult(id, {
    status: outcome.status,
    latency_ms: outcome.latency_ms,
    checked_at: checkedAt,
  });

  if (!updated) return null;

  if (outcome.status === "down") {
    console.warn(`[probe] ${service.name} 离线 · ${outcome.detail}`);
  }

  return { service: updated, checked_at: checkedAt };
}

/** 并发探测全部服务 */
export async function checkAllServices(): Promise<CheckAllResult> {
  const targets = listServices();
  const settled = await Promise.allSettled(targets.map((item) => checkService(item.id)));

  const results: Service[] = [];
  settled.forEach((entry, index) => {
    if (entry.status === "fulfilled") {
      if (entry.value) results.push(entry.value.service);
    } else {
      console.error(`[probe] 检测 ${targets[index]?.name ?? targets[index]?.id} 时出错:`, entry.reason);
    }
  });

  const summary = {
    total: results.length,
    up: results.filter((item) => item.status === "up").length,
    down: results.filter((item) => item.status === "down").length,
    unknown: results.filter((item) => item.status === "unknown").length,
  };

  return { results, summary, checked_at: new Date().toISOString() };
}
