//purity:shell
import postgres from "postgres";
import { env } from "./whisk.js";

export const sql = postgres(env("DATABASE_URL"), {
  prepare: false,
  max: 5,
  idle_timeout: 20,
  connect_timeout: 10,
  onnotice: () => {},
});

export type Sql = typeof sql;
