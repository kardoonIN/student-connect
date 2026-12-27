import type { StatementSync } from "node:sqlite";

export type Insert = (sql: string, ...p: (string | number | null)[]) => ReturnType<StatementSync["run"]>;
