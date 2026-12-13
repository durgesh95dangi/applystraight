import { createContext } from "react";

export const JobDetailsContext = createContext<
  ((slug: string, title: string, trigger: HTMLElement) => void) | null
>(null);
