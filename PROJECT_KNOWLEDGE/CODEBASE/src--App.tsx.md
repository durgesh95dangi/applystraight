# src/App.tsx

Registration, verification and password/session flows.

Source: [src/App.tsx](../../src/App.tsx). Snapshot SHA-256: `7e4130b67b85faf844744c55890ce9123bcec6574628052c8f646868c8e4ac24`.

## Exports

- `App`

## Functions and contracts

Inputs and declared outputs are recorded from actual signatures. Inferred return types and branch-specific runtime results remain in the linked source.

| Function | Line | Signature |
| --- | --- | --- |
| Brand | 53 | `function Brand()` |
| Header | 65 | `function Header()` |
| Footer | 97 | `function Footer()` |
| Landing | 116 | `function Landing()` |
| Notice | 298 | `function Notice({ children, error = false, }: { children: ReactNode; error?: boolean; })` |
| PasswordFields | 318 | `function PasswordFields({ label = "Password", confirm = false, current = false, }: { label?: string; confirm?: boolean; current?: boolean; })` |
| AuthForm | 357 | `function AuthForm({ mode, customerFlow = false, }: { mode: "sign-in" \| "sign-up" \| "forgot-password" \| "resend"; customerFlow?: boolean; })` |
| resolveCustomerDestination | 397 | `async function resolveCustomerDestination(userRole?: string \| null)` |
| submit | 420 | `async function submit(event: FormEvent&lt;HTMLFormElement>)` |
| useEmailToken | 605 | `function useEmailToken()` |
| Callback | 631 | `function Callback()` |
| complete | 636 | `async function complete()` |
| Protected | 677 | `function Protected({ children, pending = false, }: { children: ReactNode; pending?: boolean; })` |
| PasswordUpdate | 696 | `function PasswordUpdate({ recovery = false, customerFlow = false, }: { recovery?: boolean; customerFlow?: boolean; })` |
| submit | 710 | `async function submit(event: FormEvent&lt;HTMLFormElement>)` |
| Account | 824 | `function Account()` |
| signOut | 847 | `async function signOut()` |
| App | 975 | `export default function App()` |

## Direct dependencies

- [src/components/ui/skeleton.tsx](../../src/components/ui/skeleton.tsx)
- `react`
- `react-router-dom`
- `lucide-react`
- [src/auth.tsx](../../src/auth.tsx)
- [src/lib/auth-client.ts](../../src/lib/auth-client.ts)
- [src/shared/customer.ts](../../src/shared/customer.ts)
- [src/components/ui/button.tsx](../../src/components/ui/button.tsx)
- [src/components/ui/input.tsx](../../src/components/ui/input.tsx)
- [src/components/ui/label.tsx](../../src/components/ui/label.tsx)
- [src/components/ui/card.tsx](../../src/components/ui/card.tsx)
- [src/components/ui/alert.tsx](../../src/components/ui/alert.tsx)
- [src/components/auth/AuthCard.tsx](../../src/components/auth/AuthCard.tsx)
- [src/components/auth/PasswordInput.tsx](../../src/components/auth/PasswordInput.tsx)

## Importing modules

- [src/main.tsx](../../src/main.tsx)

## Literal SQL and API references



- `/api/customer/profile`
- `/api/profile`

## Validation and errors



Error identifiers: See delegated service/error types; no literal codes discovered.
