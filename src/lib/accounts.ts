import { getDb } from "./db";
import { ApiError, requireNumber, requireString } from "./http";
import type { ApiAccount, Currency } from "@/types";

export interface AccountInput {
  provider: string;
  name: string;
  remaining_balance: number;
  monthly_budget: number;
  currency: Currency;
  alert_threshold: number;
}

type AccountPatch = Partial<AccountInput>;

const MAX_MONEY = 1_000_000_000;

function parseCurrency(value: unknown): Currency {
  if (value === "USD" || value === "CNY") return value;
  throw new ApiError(400, "currency 仅支持 USD 或 CNY");
}

const MONEY_LABELS: Record<string, string> = {
  remaining_balance: "剩余额度",
  monthly_budget: "本月预算",
  alert_threshold: "低余额预警线",
};

/** 金额统一保留两位小数，避免浮点误差累积 */
function parseMoney(value: unknown, field: string, opts: { min?: number; exclusiveMin?: number }): number {
  const raw = requireNumber({ [field]: value }, field, MONEY_LABELS[field] ?? field, {
    max: MAX_MONEY,
    ...opts,
  });
  return Math.round(raw * 100) / 100;
}

export function parseAccountCreate(body: Record<string, unknown>): AccountInput {
  return {
    provider: requireString(body, "provider", "供应商", { min: 1, max: 60 }),
    name: requireString(body, "name", "账户名称", { min: 1, max: 80 }),
    remaining_balance: parseMoney(body.remaining_balance, "remaining_balance", { min: 0 }),
    monthly_budget: parseMoney(body.monthly_budget, "monthly_budget", { exclusiveMin: 0 }),
    currency: parseCurrency(body.currency),
    alert_threshold: parseMoney(body.alert_threshold, "alert_threshold", { min: 0 }),
  };
}

export function parseAccountPatch(body: Record<string, unknown>): AccountPatch {
  const patch: AccountPatch = {};
  if ("provider" in body) {
    patch.provider = requireString(body, "provider", "供应商", { min: 1, max: 60 });
  }
  if ("name" in body) {
    patch.name = requireString(body, "name", "账户名称", { min: 1, max: 80 });
  }
  if ("remaining_balance" in body) {
    patch.remaining_balance = parseMoney(body.remaining_balance, "remaining_balance", { min: 0 });
  }
  if ("monthly_budget" in body) {
    patch.monthly_budget = parseMoney(body.monthly_budget, "monthly_budget", { exclusiveMin: 0 });
  }
  if ("currency" in body) {
    patch.currency = parseCurrency(body.currency);
  }
  if ("alert_threshold" in body) {
    patch.alert_threshold = parseMoney(body.alert_threshold, "alert_threshold", { min: 0 });
  }
  if (Object.keys(patch).length === 0) {
    throw new ApiError(400, "至少需要提供一个可更新字段");
  }
  return patch;
}

const SELECT_COLUMNS = `
  id, provider, name, remaining_balance, monthly_budget, currency, alert_threshold, updated_at
`;

export function listAccounts(): ApiAccount[] {
  return getDb()
    .prepare(`SELECT ${SELECT_COLUMNS} FROM api_accounts ORDER BY id ASC`)
    .all() as ApiAccount[];
}

export function getAccount(id: number): ApiAccount | undefined {
  return getDb()
    .prepare(`SELECT ${SELECT_COLUMNS} FROM api_accounts WHERE id = ?`)
    .get(id) as ApiAccount | undefined;
}

export function createAccount(input: AccountInput): ApiAccount {
  const updatedAt = new Date().toISOString();
  const result = getDb()
    .prepare(
      `INSERT INTO api_accounts
         (provider, name, remaining_balance, monthly_budget, currency, alert_threshold, updated_at)
       VALUES
         (@provider, @name, @remaining_balance, @monthly_budget, @currency, @alert_threshold, @updated_at)`,
    )
    .run({ ...input, updated_at: updatedAt });

  return getAccount(Number(result.lastInsertRowid)) as ApiAccount;
}

export function updateAccount(id: number, patch: AccountPatch): ApiAccount | undefined {
  const existing = getAccount(id);
  if (!existing) return undefined;

  const next: ApiAccount = {
    ...existing,
    ...patch,
    updated_at: new Date().toISOString(),
  };

  // 避免「降低预算」后余额反而大于预算？允许该状态，由界面显示 0% 已用并在图表中如实呈现。
  getDb()
    .prepare(
      `UPDATE api_accounts
          SET provider = @provider,
              name = @name,
              remaining_balance = @remaining_balance,
              monthly_budget = @monthly_budget,
              currency = @currency,
              alert_threshold = @alert_threshold,
              updated_at = @updated_at
        WHERE id = @id`,
    )
    .run({
      id,
      provider: next.provider,
      name: next.name,
      remaining_balance: next.remaining_balance,
      monthly_budget: next.monthly_budget,
      currency: next.currency,
      alert_threshold: next.alert_threshold,
      updated_at: next.updated_at,
    });

  return getAccount(id);
}

export function deleteAccount(id: number): boolean {
  return getDb().prepare(`DELETE FROM api_accounts WHERE id = ?`).run(id).changes > 0;
}
