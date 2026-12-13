# API evidence and examples

- [209 REST operations](endpoints.json): method/path, authorization, handler, service-level query/validation/error/table/caller/test evidence.
- [Descriptive OpenAPI](openapi.json): browse/import aid; executable validators and dispatch conditions are authoritative for exact fields, conditional statuses and bounds.
- [Source contract branches](source-contracts.json): exact dispatcher conditions and source locations for operations, including statuses/validation calls; these are source excerpts, not test results.
- [Better Auth installed registry](better-auth-registry.json): configuration-dependent registrations; blocked Admin plugin routes are not usable product APIs. Social sign-in is not configured merely because the library registers a handler.
- [Fresh anonymous fixture responses](isolated-responses.json): real status/body, empty public database and denied private API; cookie/token headers deliberately omitted.
- [Historical public ATS samples](historical-provider-samples.json): public source-to-normalization examples, not new live verification.

No documentation response includes an authentication cookie, session token or production/customer record. Dynamic IDs are route parameters. Never run mutating examples against production.
