import { useSyncExternalStore } from "react";
import { useOptionalCustomerSession } from "./session";

/**
 * Jobs opened from a card, shown a little greyed like a visited link (Durga,
 * 29 Dec 2026). Kept in this browser only, one list per account, newest last.
 */
const PREFIX = "applystraight.opened-jobs.";
const KEEP = 1000;

const lists = new Map<string, Set<string>>();
const listeners = new Set<() => void>();

function read(owner: string): Set<string> {
  let ids = lists.get(owner);
  if (!ids) {
    try {
      const saved: unknown = JSON.parse(
        localStorage.getItem(PREFIX + owner) ?? "[]",
      );
      ids = new Set(Array.isArray(saved) ? saved.map(String) : []);
    } catch {
      ids = new Set();
    }
    lists.set(owner, ids);
  }
  return ids;
}

function markOpened(owner: string, jobId: string) {
  lists.delete(owner); // another tab may have added jobs
  const ids = [...read(owner)].filter((id) => id !== jobId);
  const next = [...ids, jobId].slice(-KEEP);
  lists.set(owner, new Set(next));
  try {
    localStorage.setItem(PREFIX + owner, JSON.stringify(next));
  } catch {
    // Storage is off or full: grey until the page is reloaded.
  }
  listeners.forEach((listener) => listener());
}

function onStorage(event: StorageEvent) {
  if (event.key !== null && !event.key.startsWith(PREFIX)) return;
  lists.clear();
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  if (!listeners.size) window.addEventListener("storage", onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener("storage", onStorage);
  };
}

/** Whether this job was opened before, and a way to mark it. */
export function useOpenedJob(jobId: string): [boolean, () => void] {
  const owner = useOptionalCustomerSession()?.data?.profile.user_id ?? "guest";
  const opened = useSyncExternalStore(
    subscribe,
    () => read(owner).has(jobId),
    () => false,
  );
  return [opened, () => markOpened(owner, jobId)];
}
