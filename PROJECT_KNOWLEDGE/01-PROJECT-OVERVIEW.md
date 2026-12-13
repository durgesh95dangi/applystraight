# Project overview

DirectApply serves people looking for current opportunities and a solo operator maintaining the source catalog. Target markets in the brief are the United States, United Kingdom and other international markets; the repository does not establish current traffic, revenue, customers or commercial employer partnerships.

Customers can browse without an account, search/filter public jobs, inspect full descriptions and official application URLs, browse companies and use verified accounts for preferences, recommendations and saved jobs. Administrators curate companies and boards, normalize and ingest source data, correct effective fields, manage publication and duplicates, run synchronization, review reports and monitor operations.

The MVP supports Greenhouse, Lever Global/EU, Ashby and manual jobs. PostgreSQL provides persistence, search and the pg-boss queue. Matching/classification is deterministic; no paid AI model is required. Redis, Elasticsearch, Kubernetes, automatic application submission and two-factor authentication are absent from this scope.

Public API accessibility is not evidence of unrestricted republication rights. Employer/ATS terms, accurate contact details and jurisdiction-specific legal review remain launch work. Personalization is a ranking aid, not a guarantee of compatibility, freshness or employment. Application-click events are not confirmed applications.

Implemented capabilities and exact files are in [the feature map](04-CODEBASE-MAP.md). Future hosting, backup delivery, external alerts and beta participation are distinguished from implementation in [status](23-PROJECT-STATUS.md).
