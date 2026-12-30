// 09:00 IST is 03:30 UTC. Keep repeated fixture payloads stable each window.
export function currentFixturePublication(now = Date.now()) {
  const day = 86_400_000;
  const offset = 3.5 * 60 * 60 * 1000;
  return new Date(
    Math.floor((now - offset) / day) * day + offset,
  ).toISOString();
}
export const postingId = (index: number) =>
  "00000000-0000-4000-8000-" + String(index).padStart(12, "0");
/**
 * The same postings placed in New York. New jobs that are not remote and not
 * in the US or India are not stored (server/jobs/place-filter.ts, 30 Dec
 * 2026), so import and sync checks use these.
 */
export function usLeverPosting(
  index = 1,
  site = "preview-providers-lever",
  extra: Record<string, unknown> = {},
) {
  const posting = leverPosting(index, site);
  return {
    ...posting,
    categories: {
      ...posting.categories,
      location: "New York, NY",
      allLocations: ["New York, NY"],
    },
    country: "US",
    ...extra,
  };
}
export function usAshbyPosting(
  index = 1,
  site = "preview-providers-ashby",
  extra: Record<string, unknown> = {},
) {
  return {
    ...ashbyPosting(index, site),
    location: "New York, NY, United States",
    address: {
      postalAddress: {
        addressLocality: "New York",
        addressRegion: "NY",
        addressCountry: "USA",
      },
    },
    secondaryLocations: [],
    ...extra,
  };
}
export function leverPosting(
  index = 1,
  site = "preview-providers-lever",
  extra: Record<string, unknown> = {},
) {
  const id = postingId(index);
  return {
    id,
    text: "Software Engineer " + index,
    categories: {
      location: "London, UK",
      allLocations: ["London, UK", "Berlin, Germany"],
      department: "Engineering",
      team: "Platform",
      commitment: "Full-time",
    },
    country: "GB",
    workplaceType: "hybrid",
    description: "<p>Build reliable services.</p>",
    descriptionPlain: "Build reliable services.",
    lists: [
      {
        text: "Responsibilities",
        content: "<ul><li>Own distributed services.</li></ul>",
      },
      {
        text: "Qualifications",
        content: "<ul><li>Write tested code.</li></ul>",
      },
    ],
    additional: "<p>Benefits and application instructions.</p>",
    salaryRange: {
      min: 100000,
      max: 150000,
      currency: "GBP",
      interval: "per-year-salary",
    },
    salaryDescription: "<p>Base salary paid annually.</p>",
    hostedUrl: "https://jobs.lever.co/" + site + "/" + id,
    applyUrl: "https://jobs.lever.co/" + site + "/" + id + "/apply",
    createdAt: 1700000000000,
    private_marker: "private-provider-payload",
    ...extra,
  };
}
export function ashbyPosting(
  index = 1,
  site = "preview-providers-ashby",
  extra: Record<string, unknown> = {},
) {
  const id = postingId(index);
  return {
    id,
    title: "Software Engineer " + index,
    location: "London, UK",
    address: {
      postalAddress: {
        addressLocality: "London",
        addressRegion: "England",
        addressCountry: "GBR",
      },
    },
    secondaryLocations: [
      {
        location: "Berlin, Germany",
        address: {
          addressLocality: "Berlin",
          addressRegion: "Berlin",
          addressCountry: "DEU",
        },
      },
    ],
    department: "Engineering",
    team: "Platform",
    employmentType: "FullTime",
    workplaceType: "Hybrid",
    isRemote: true,
    isListed: true,
    descriptionHtml: "<p>Build reliable services.</p>",
    descriptionPlain: "Build reliable services.",
    publishedAt: currentFixturePublication(),
    jobUrl: "https://jobs.ashbyhq.com/" + site + "/" + id,
    applyUrl: "https://jobs.ashbyhq.com/" + site + "/" + id + "/application",
    compensation: {
      compensationTierSummary: "Base, equity and bonus",
      compensationTiers: [
        {
          title: "London",
          components: [
            {
              compensationType: "Salary",
              minValue: 100000,
              maxValue: 150000,
              currencyCode: "GBP",
              interval: "1 YEAR",
            },
            {
              compensationType: "EquityPercentage",
              minValue: 0.5,
              maxValue: 1,
              currencyCode: null,
              interval: "NONE",
            },
            {
              compensationType: "Bonus",
              minValue: 5000,
              maxValue: 10000,
              currencyCode: "GBP",
              interval: "1 YEAR",
            },
          ],
        },
      ],
    },
    private_marker: "private-provider-payload",
    ...extra,
  };
}
