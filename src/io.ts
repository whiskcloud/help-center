//purity:shell
import * as demo from "./demo.js";
import { dateFormat } from "./model.js";
import type { Io } from "./ports.js";
import * as store from "./store.js";
import { assets } from "./web.js";
import { enqueue, log, queueAvailable, whiskApi } from "./whisk.js";

const timeZone = process.env.TIME_ZONE || "America/New_York";

export const io: Io = {
  store,
  all: Promise.all.bind(Promise),
  now: () => new Date(),
  nowMs: () => Date.now(),
  timeZone,
  showDate: dateFormat(timeZone),
  demo,
  assets,
  log,
  whiskApi,
  enqueue,
  queueAvailable,
};
