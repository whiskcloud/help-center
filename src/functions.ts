import { sendMessage } from "./actions.js";
import * as demo from "./demo.js";
import { io } from "./io.js";
import { inngest } from "./whisk.js";

export const notifyTeam = inngest.createFunction(
  { id: "notify-team", triggers: [{ event: "message.received" }], retries: 4 },
  async ({ event, step }) => step.run("send-email", () => sendMessage(io, Number(event.data.message_id))),
);

export const functions = [notifyTeam, ...demo.functions];
