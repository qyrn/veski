import { randomBytes } from "node:crypto";

export interface StreamTarget {
  videoId: string;
  formatId: string;
}

const MAX_REGISTERED_STREAMS = 5000;

const targetByToken = new Map<string, StreamTarget>();
const tokenByTargetKey = new Map<string, string>();

function targetKey(target: StreamTarget): string {
  return `${target.videoId}:${target.formatId}`;
}

function evictOldestStream(): void {
  const oldestToken = targetByToken.keys().next().value;
  if (oldestToken === undefined) return;
  const oldestTarget = targetByToken.get(oldestToken);
  targetByToken.delete(oldestToken);
  if (oldestTarget !== undefined) tokenByTargetKey.delete(targetKey(oldestTarget));
}

export function registerStream(target: StreamTarget): string {
  const key = targetKey(target);
  const existingToken = tokenByTargetKey.get(key);
  if (existingToken !== undefined) return existingToken;
  if (targetByToken.size >= MAX_REGISTERED_STREAMS) evictOldestStream();
  const token = randomBytes(16).toString("hex");
  targetByToken.set(token, target);
  tokenByTargetKey.set(key, token);
  return token;
}

export function findStream(token: string): StreamTarget | undefined {
  return targetByToken.get(token);
}
