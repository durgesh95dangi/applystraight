export const sapBoards: Record<
  string,
  { host: string; format: "html" | "json" }
> = {
  ltm: { host: "careers.ltm.com", format: "html" },
  capgemini: { host: "careers.capgemini.com", format: "html" },
  nttdata: { host: "careers-inc.nttdata.com", format: "html" },
  atos: { host: "jobs.atos.net", format: "html" },
  wipro: { host: "careers.wipro.com", format: "json" },
  hcltech: { host: "careers.hcltech.com", format: "json" },
};
export function sapPath(id: string) {
  return sapBoards[id].format === "html"
    ? "/search/"
    : "/services/recruiting/v1/jobs";
}
