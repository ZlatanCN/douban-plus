/**
 * Run independent CLI tasks in parallel and fail if any exits non-zero.
 */

import { spawn } from "node:child_process";
import { once } from "node:events";

const commands = process.argv.slice(2);
if (commands.length === 0) {
  process.exit(0);
}

const runOne = async (command) => {
  const child = spawn(command, { shell: true, stdio: "inherit" });
  const [code] = await once(child, "close");
  return code ?? 1;
};

const codes = await Promise.all(commands.map(runOne));
process.exitCode = codes.find((code) => code !== 0) ?? 0;
