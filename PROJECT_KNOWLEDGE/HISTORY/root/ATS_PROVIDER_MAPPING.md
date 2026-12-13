# Historical document: ATS_PROVIDER_MAPPING.md

> Preserved milestone material; claims and test counts are historical. It can contain superseded proposals. The [current knowledge base](../../00-START-HERE.md) takes precedence. Exact original text is preserved in [the byte-verified copy](ATS_PROVIDER_MAPPING.md.original.txt).

---

# Provider source mapping

Contracts: [ATS integrations](ATS_INTEGRATIONS.md). All providers feed the same extracted input, normalizer, relational storage and effective management policies. Company/board/provider come from trusted database configuration.

| Meaning                | Greenhouse                       | Lever                                                                                                   | Ashby                                                                  |
| ---------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| External ID            | Posting id                       | Posting id string                                                                                       | Validated official posting UUID path; supplied ID must match           |
| Internal / requisition | internal_job_id / requisition_id | Unknown                                                                                                 | Unknown                                                                |
| Title                  | title                            | text                                                                                                    | title                                                                  |
| Primary location       | location.name                    | categories.location                                                                                     | location                                                               |
| Multiple locations     | offices                          | categories.allLocations                                                                                 | secondaryLocations[].location                                          |
| Structured geography   | Existing office fields           | country provides primary country context                                                                | address.postalAddress and secondary address: locality, region, country |
| Department             | departments                      | categories.department                                                                                   | department                                                             |
| Teams                  | Custom metadata                  | categories.team                                                                                         | team                                                                   |
| Employment             | Custom metadata                  | categories.commitment                                                                                   | employmentType                                                         |
| Workplace              | Existing evidence/metadata       | workplaceType                                                                                           | workplaceType; isRemote retained as supporting metadata                |
| Description            | Existing content mapping         | Combined or opening/body, lists, additional, salary description; one HTML/plain alternative per section | descriptionHtml or descriptionPlain                                    |
| Posting / application  | absolute_url                     | hostedUrl / applyUrl                                                                                    | jobUrl / applyUrl                                                      |
| Publication            | first_published                  | Null                                                                                                    | publishedAt: last publication                                          |
| Modification           | updated_at                       | Null                                                                                                    | Null                                                                   |
| Base salary            | Custom fields when available     | salaryRange min/max/currency/interval                                                                   | Salary components in compensationTiers; otherwise summaryComponents    |
| Private original       | Complete source object           | Complete source including undocumented timestamps                                                       | Complete source including markup, compensation, equity and bonus       |
| Eligibility            | Public board endpoint            | Published public postings                                                                               | False excluded; absent accepted; malformed isListed rejected           |

Lever `per-year-salary`, `per-hour-wage`, per-month/per-week/per-day map to annual/hourly/monthly/weekly/daily. Ashby `1 YEAR`, `1 MONTH`, `1 WEEK`, `1 DAY`, `1 HOUR` use the same adapter helper. Zero is retained; null stays unknown. Amounts obey existing nonnegative/four-decimal/1e12 bounds. Unsupported ranges remain private with warnings. Ashby requires compensationType Salary for base pay. EquityPercentage/Bonus never enter salary rows. Independent tier titles are retained as location/tier references without guessing coverage or merging tiers.

Country alpha-2/alpha-3/name resolution uses the existing country dataset. Explicit provider city/region with recognized country can establish a structured location even outside the starter city dictionary. Uncertain free text remains reviewable. No headquarters fallback is used.

| Native capability                         | Greenhouse         | Lever                      | Ashby                     |
| ----------------------------------------- | ------------------ | -------------------------- | ------------------------- |
| Test/fetch/normalize/import/store/history | Yes                | Yes                        | Yes                       |
| Paging                                    | Full list          | skip/limit                 | Full list                 |
| Regions                                   | Global             | Global/EU                  | Global                    |
| Multiple locations                        | Offices            | allLocations               | Primary/secondary         |
| Workplace/employment                      | Custom metadata    | Native                     | Native                    |
| Compensation                              | Custom metadata    | Optional range/description | Optional components/tiers |
| Publication / modification                | Both when supplied | Neither certified          | Last publication only     |

`source_field_presence` separates unavailable/invalid fields from intentional removal, preserving reliable previous data on repeated imports. Listings/previews expose approved fields only. Safe mapped descriptions coexist with complete private originals. No source date, remote-country scope or missing salary is fabricated.
