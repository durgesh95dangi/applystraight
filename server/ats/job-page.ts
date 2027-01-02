import { DomUtils, parseDocument } from "htmlparser2";
import {
  boardConfig,
  providers,
  type BoardConfig,
} from "../../src/shared/ats.ts";
import { publicationTimestamp } from "../normalization/values.ts";
import type { JsonApiConfig } from "../../src/shared/json-api.ts";
import type { ExtractedJob } from "./extraction/types.ts";

export function jobPageUrl(board: BoardConfig, job: ExtractedJob) {
  const config = boardConfig(board);
  const host = providers[config.provider].boardHost(
    config.api_region,
    config.board_identifier,
  );
  const tenant = encodeURIComponent(config.board_identifier);
  const id = encodeURIComponent(job.external_job_id);
  if (id === "." || id === ".." || !id) return null;
  switch (config.provider) {
    case "lever":
    case "ashby":
    case "smartrecruiters":
      return `https://${host}/${tenant}/${id}`;
    case "greenhouse":
      return `https://${host}/${tenant}/jobs/${id}`;
  }
  const url = job.source_job_url && URL.parse(job.source_job_url);
  if (
    !url ||
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password
  )
    return null;
  // JSON API boards read job pages only on the hosts their settings list.
  if (config.provider === "json_api")
    return (
      config.source_config as JsonApiConfig | null | undefined
    )?.detail_hosts?.includes(url.hostname)
      ? url.href
      : null;
  if (url.hostname !== host) return null;
  if (
    config.provider === "workable" &&
    !url.pathname.toLowerCase().startsWith("/" + tenant.toLowerCase() + "/")
  )
    return null;
  return url.href;
}

// Accept one matching, structured JobPosting. Never substitute a page edit or index date.
export function detailPostingDate(html: string, title: string) {
  const scripts = DomUtils.findAll(
    (el) =>
      el.name === "script" &&
      el.attribs.type?.trim().toLowerCase() === "application/ld+json",
    parseDocument(html).children,
  );
  const dates = new Set<string | null>();
  const cleanTitle = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
  for (const script of scripts) {
    let root: unknown;
    try {
      root = JSON.parse(DomUtils.textContent(script));
    } catch {
      continue;
    }
    const pending: unknown[] = [root];
    while (pending.length) {
      const value = pending.pop();
      if (Array.isArray(value)) {
        for (const child of value) pending.push(child);
      } else if (value && typeof value === "object") {
        const node = value as Record<string, unknown>;
        if (Array.isArray(node["@graph"])) pending.push(node["@graph"]);
        const types = [node["@type"]].flat();
        if (
          types.includes("JobPosting") &&
          typeof node.title === "string" &&
          cleanTitle(node.title) === cleanTitle(title)
        )
          dates.add(publicationTimestamp(node.datePosted));
      }
    }
  }
  return dates.size === 1 ? [...dates][0] : null;
}
