import { useSyncExternalStore } from "react";
import type { NormalizationBatch } from "../../shared/normalization";
type Review = { batch: NormalizationBatch | null; previewId: string | null };
let review: Review = { batch: null, previewId: null },
  timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
function clear() {
  review = { batch: null, previewId: null };
  for (const listener of listeners) listener();
}
export function saveNormalizationReview(
  batch: NormalizationBatch,
  previewId: string,
) {
  clearTimeout(timer);
  review = { batch, previewId };
  for (const listener of listeners) listener();
  timer = setTimeout(
    clear,
    Math.max(0, Date.parse(batch.expires_at ?? "") - Date.now()),
  );
}
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", clear);
  document.addEventListener("visibilitychange", () => {
    if (
      review.batch?.expires_at &&
      Date.now() >= Date.parse(review.batch.expires_at)
    )
      clear();
  });
}
export function useNormalizationReview() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => review,
  );
}
