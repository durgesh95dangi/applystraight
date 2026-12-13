# src/admin/AdminLogin.tsx

Live administrator authorization and role protection.

Source: [src/admin/AdminLogin.tsx](../../src/admin/AdminLogin.tsx). Snapshot SHA-256: `a0a457219d1762009c06797e211b9887c4f6544a444985691ae1734fac1da2cf`.

## Exports

- `AdminLogin`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| ErrorNotice | 11 | `function ErrorNotice({ message }: { message: string })` |
| AdminLogin | 19 | `export default function AdminLogin()` |
| submit | 35 | `async function submit(event: FormEvent&lt;HTMLFormElement>)` |

## Direct dependencies

- `react`
- `react-router-dom`
- [src/lib/auth-client.ts](../../src/lib/auth-client.ts)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/auth/AuthCard.tsx](../../src/components/auth/AuthCard.tsx)
- [src/components/auth/PasswordInput.tsx](../../src/components/auth/PasswordInput.tsx)
- [src/components/ui/alert.tsx](../../src/components/ui/alert.tsx)

## Importing modules

- [src/admin/AdminApp.tsx](../../src/admin/AdminApp.tsx)

## Literal SQL and API references



- `/api/admin/session`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
