export const oracleHost = "fa-etqo-saasfaprod1.fa.ocs.oraclecloud.com";
export const oracleBoardPath = "/hcmUI/CandidateExperience/en/sites/CX_1";
export function oracleSearchPath(offset = 0, limit = 25) {
  const params = new URLSearchParams({
    onlyData: "true",
    expand: "requisitionList",
    finder:
      "findReqs;siteNumber=CX_1,limit=" +
      limit +
      ",offset=" +
      offset +
      ",sortBy=POSTING_DATES_DESC",
  });
  return "/hcmRestApi/resources/latest/recruitingCEJobRequisitions?" + params;
}
export function oraclePage(value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    !("items" in value) ||
    !Array.isArray(value.items) ||
    value.items.length !== 1
  )
    return null;
  const page = value.items[0];
  if (
    !page ||
    !Number.isSafeInteger(page.TotalJobsCount) ||
    page.TotalJobsCount < 0 ||
    !Array.isArray(page.requisitionList)
  )
    return null;
  return {
    total: page.TotalJobsCount as number,
    rows: page.requisitionList as unknown[],
  };
}
