import { z } from "zod";
import { analyticsConfig } from "./store";
import { readAnalytics } from "./report";

const usage = "Usage: analytics [--hours 24 | --batch UUID | --request UUID]";
export function runAnalyticsCli(args: string[]) {
  try {
    if (args.length === 1 && args[0] === "--help") { console.log(usage); return; }
    if (args.length !== 0 && (args.length !== 2 || !["--hours", "--batch", "--request"].includes(args[0]))) throw new Error(usage);
    const options = args[0] === "--batch" ? { batchId: z.uuid().parse(args[1]) }
      : args[0] === "--request" ? { requestId: z.uuid().parse(args[1]) }
      : { hours: args.length ? Number(args[1]) : 24 };
    const result = readAnalytics(analyticsConfig().path, options);
    console.log(JSON.stringify(result, null, 2));
    if (result === null) process.exitCode = 1;
  } catch {
    console.error(`Cannot read diagnostics. Check arguments, ANALYTICS_DB_PATH and file permissions. ${usage}`);
    process.exitCode = 1;
  }
}
