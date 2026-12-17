import cron, { type ScheduledTask } from "node-cron";
import { getDb } from "./db";
import { checkAllServices } from "./probe";

const DEFAULT_CRON = "*/1 * * * *";
const BOOT_PROBE_DELAY_MS = 2000;

type SchedulerState = {
  expression: string;
  task: ScheduledTask;
  initialTimer: NodeJS.Timeout;
  probing: boolean;
};

type GlobalWithScheduler = typeof globalThis & {
  __devCockpitScheduler?: SchedulerState;
};

const globalWithScheduler = globalThis as GlobalWithScheduler;

async function runScheduledProbe(state: SchedulerState, source: "boot" | "cron"): Promise<void> {
  if (state.probing) {
    console.log(`[scheduler] 上一轮探活仍在执行，跳过本次 ${source} 触发`);
    return;
  }
  state.probing = true;
  const startedAt = Date.now();
  try {
    const { summary } = await checkAllServices();
    const elapsed = Date.now() - startedAt;
    console.log(
      `[scheduler] ${source === "boot" ? "启动探活" : "定时探活"}完成: ` +
        `${summary.up} up / ${summary.down} down / ${summary.unknown} unknown · ${elapsed}ms`,
    );
  } catch (error) {
    console.error("[scheduler] 定时探活执行失败:", error);
  } finally {
    state.probing = false;
  }
}

/**
 * 启动后台调度器（幂等）。
 * 默认每分钟执行一次真实探活，并在服务启动约 2 秒后先跑一轮，
 * 让首次打开面板时看到的状态与延迟来自真实请求而非种子值。
 */
export function startScheduler(): void {
  if (globalWithScheduler.__devCockpitScheduler) return;

  try {
    // 确保数据库已初始化
    getDb();

    const configured = process.env.PROBE_CRON?.trim();
    const expression = configured && cron.validate(configured) ? configured : DEFAULT_CRON;
    if (configured && !cron.validate(configured)) {
      console.warn(`[scheduler] 无效的 PROBE_CRON="${configured}"，已回退为 "${DEFAULT_CRON}"`);
    }

    const task = cron.schedule(
      expression,
      () => {
        void runScheduledProbe(state, "cron");
      },
      { name: "dev-cockpit-probe", noOverlap: true, unref: true },
    );
    const initialTimer = setTimeout(() => {
      void runScheduledProbe(state, "boot");
    }, BOOT_PROBE_DELAY_MS);
    initialTimer.unref?.();

    const state: SchedulerState = { expression, task, initialTimer, probing: false };
    globalWithScheduler.__devCockpitScheduler = state;
    console.log(`[scheduler] 自动探活已启动 · cron="${expression}" · 首次探测 ${BOOT_PROBE_DELAY_MS}ms 后`);
  } catch (error) {
    console.error("[scheduler] 启动调度器失败:", error);
  }
}
