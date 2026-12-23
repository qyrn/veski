import { execFile } from "node:child_process";
import { promisify } from "node:util";

const runFile = promisify(execFile);

const SYSTEMCTL_TIMEOUT_MS = 2000;
const KEYRING_DETECTION_VARIABLES = new Set([
  "XDG_CURRENT_DESKTOP",
  "DESKTOP_SESSION",
  "GNOME_DESKTOP_SESSION_ID",
  "KDE_FULL_SESSION",
  "KDE_SESSION_VERSION",
]);

export function parseDesktopVariables(showEnvironmentOutput: string): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const line of showEnvironmentOutput.split("\n")) {
    const separatorIndex = line.indexOf("=");
    const name = line.slice(0, Math.max(separatorIndex, 0));
    if (KEYRING_DETECTION_VARIABLES.has(name)) variables[name] = line.slice(separatorIndex + 1);
  }
  return variables;
}

export async function environmentWithDesktop(): Promise<NodeJS.ProcessEnv> {
  if (process.env.XDG_CURRENT_DESKTOP !== undefined) return process.env;
  try {
    const { stdout } = await runFile("systemctl", ["--user", "show-environment"], {
      timeout: SYSTEMCTL_TIMEOUT_MS,
    });
    return { ...process.env, ...parseDesktopVariables(stdout) };
  } catch {
    return process.env;
  }
}
