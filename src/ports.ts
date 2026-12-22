import type { Logger } from "pino";
import type * as store from "./store.js";

export type Io = {
  readonly store: typeof store;
  readonly all: PromiseConstructor["all"];
  readonly now: () => Date;
  readonly nowMs: () => number;
  readonly timeZone: string;
  readonly showDate: (d: Date) => string;
  readonly demo: { readonly on: boolean; readonly mayEmail: boolean; readonly mayUpload: boolean };
  readonly assets: { readonly editor: string };
  readonly log: Pick<Logger, "info" | "warn" | "error">;
  readonly whiskApi: <T>(path: string, body?: unknown) => Promise<T>;
  readonly enqueue: (name: string, data: unknown, dedupeKey?: string) => Promise<void>;
  readonly queueAvailable: () => boolean;
};

export const oneByOne = <T>(items: readonly T[], run: (item: T) => PromiseLike<unknown>): Promise<unknown> =>
  items.reduce<Promise<unknown>>((done, item) => done.then(() => run(item)), Promise.resolve());
