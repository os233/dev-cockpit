export type ServiceStatus = "up" | "down" | "unknown";
export type ProbeMethod = "GET" | "HEAD";

export interface Service {
  id: number;
  name: string;
  url: string;
  method: ProbeMethod;
  status: ServiceStatus;
  latency_ms: number | null;
  last_checked_at: string | null;
  created_at: string;
}

export type JobStatus = "success" | "failed" | "running";

export interface JobLog {
  id: number;
  job_name: string;
  status: JobStatus;
  duration_ms: number | null;
  output_summary: string;
  created_at: string;
}

export type Currency = "USD" | "CNY";

export interface ApiAccount {
  id: number;
  provider: string;
  name: string;
  remaining_balance: number;
  monthly_budget: number;
  currency: Currency;
  alert_threshold: number;
  updated_at: string;
}

export interface OverviewData {
  generated_at: string;
  services: {
    total: number;
    up: number;
    down: number;
    unknown: number;
    last_checked_at: string | null;
  };
  jobs_24h: {
    total: number;
    success: number;
    failed: number;
    running: number;
  };
  accounts: {
    total: number;
    low: number;
    lowest: ApiAccount | null;
  };
  service_list: Service[];
  recent_logs: JobLog[];
  account_list: ApiAccount[];
}

export interface CheckResult {
  service: Service;
  checked_at: string;
}

export interface CheckAllResult {
  results: Service[];
  summary: {
    total: number;
    up: number;
    down: number;
    unknown: number;
  };
  checked_at: string;
}
