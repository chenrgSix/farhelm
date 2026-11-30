export type Role = "admin" | "ops" | "business" | "auditor";
export type Scope = "*" | string[];
export const API_TOKEN_OWNER_ROLE = Symbol("apiTokenOwnerRole");
export interface User {
  [API_TOKEN_OWNER_ROLE]?: Role;
  api_token_id?: string;
  must_change_password?: boolean;
  id: string;
  username: string;
  role: Role;
  device_scope: Scope;
  permissions?: import("./permissions.js").Permission[];
  role_ids?: string[];
  role_names?: string[];
  group_ids?: string[];
}
export interface Task {
  task_id: string;
  device_id: string;
  actor_id: string;
  action: "exec";
  argv: string[];
  cwd: string;
  created_at: number;
  expires_at: number;
  timeout_ms: number;
  max_output_bytes: number;
  interactive?: true;
  payload_hash: string;
}
export interface TaskEvent {
  event_id: string;
  task_id: string;
  seq: number;
  kind: "accepted" | "started" | "finished";
  at: number;
  payload: Record<string, unknown>;
}
export interface ServerConfig {
  deploymentControl?: import("./deployment-settings.js").DeploymentController;
  dataDir: string;
  separateListeners?: boolean;
  agentPort?: number;
  agentPublicPort?: number;
  mode?: "full" | "ssh-only";
  deviceAccess?: "agent-ssh" | "ssh-only";
  webEnabled?: boolean;
  webProtocol?: "http" | "https";
  tlsCert?: string | Buffer;
  tlsKey?: string | Buffer;
  adminUsername?: string;
  adminPassword?: string;
  deviceTokenTtlMs?: number;
  sessionTtlMs?: number;
  heartbeatTimeoutMs?: number;
  testMode?: boolean;
  logger?: boolean;
  webDist?: string;
  consoleOrigin?: string;
  acme?: import("./certificates.js").AcmeConfig;
  certificateTest?: { privateLeafLifetimeMs: number };
  agentInstall?: { distDir: string; publicUrl: string; caCert?: string };
  ssh?: {
    host: string;
    port: number;
    publicHost?: string;
    publicPort?: number;
  };
}
export const TERMINAL = new Set([
  "SUCCEEDED",
  "FAILED",
  "TIMED_OUT",
  "CANCELLED",
  "EXPIRED",
  "UNKNOWN",
]);
