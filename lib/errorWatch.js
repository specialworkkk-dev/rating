import { after } from "next/server";
import { recordError } from "@/lib/errorLog";
import { appOfTag, fromLogLine } from "@/lib/errorLogCore";

/** From now on, a line logged with console.error("[part] …") is also kept for the admin. The log itself stays as it was. */
export function watchLog() {
  if (globalThis._errorWatch) return;
  globalThis._errorWatch = true;
  const print = console.error;
  let busy = 0; // a line logged while an error is being written down is not kept: it could go round in circles
  console.error = (...args) => {
    print(...args);
    try {
      const line = busy < 5 ? fromLogLine(args) : null;
      if (!line) return;
      const app = appOfTag(line.tag);
      const save = async () => {
        busy += 1;
        try {
          await recordError({ kind: app === "job" ? "job" : "server", app, where: line.tag, message: line.message, stack: line.stack });
        } finally {
          busy -= 1;
        }
      };
      try {
        after(save); // after the answer has gone out, so nobody waits for it
      } catch {
        save(); // not inside a request
      }
    } catch {
      /* never in the way of the log */
    }
  };
}
