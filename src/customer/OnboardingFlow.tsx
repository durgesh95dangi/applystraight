import { Check, Plus, Search } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { ChoiceCard } from "@/components/ui/choice-card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  OnboardingProgress,
  useSearchPanel,
} from "@/components/customer/OnboardingControls";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import { customerRequest } from "@/lib/customer/api";
import { filterRoles, loadRoleCatalog } from "@/lib/customer/role-catalog";
import { LIVE_SEARCH_DELAY_MS } from "@/lib/live-search";
import { fetchJobFilterFacets } from "@/lib/customer/discovery";
import {
  fetchWeeklyJobs,
  weeklyJobsHeadline,
} from "@/lib/customer/weekly-jobs";
import {
  applyOnboardingDraft,
  draftNextStep,
  pathAfterDraft,
  readOnboardingDraft,
  saveOnboardingDraft,
  WELCOME_PATH,
} from "@/lib/customer/onboarding-draft";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { useCustomerSession } from "@/lib/customer/session";
import { track, trackView } from "@/lib/onboarding-analytics";
import { cn } from "@/lib/utils";
import {
  onboardingPaths,
  sanitizeCustomerRedirect,
  type CustomerLocationOption,
  type CustomerOnboardingData,
  type CustomerRoleOption,
  type CustomerWorkplaceType,
  type OnboardingStepInput,
  type PreferredLocationInput,
  type PreferredRoleInput,
} from "../shared/customer";

/**
 * New-user onboarding (19 Dec 2026): Role, then Office, Hybrid or Remote,
 * then Location (office and hybrid only), then "We found N jobs this week"
 * with sign-up (Google first, or an email code), then /welcome: the latest
 * jobs and Premium. Signed-out visitors answer first: their answers are kept in
 * this browser (lib/customer/onboarding-draft) and saved to the account right
 * after sign-in. Signed-in people who have not finished (older accounts, or
 * a new email typed on the sign-in screen) answer the same screens with each
 * answer saved straight away. The server keeps a signed-in person's step (see
 * onboardingNextStep) and CustomerApp's guard keeps people on it.
 */

const TOTAL_STEPS = 4;
/** Most roles one person can pick (the preferences API allows 10). */
const MAX_ROLES = 10;

function useNextParam() {
  const [params] = useSearchParams();
  const next = params.get("next");
  return {
    next,
    withNext: (path: string) =>
      next ? `${path}?next=${encodeURIComponent(next)}` : path,
  };
}

async function saveStep(input: OnboardingStepInput) {
  return customerRequest<CustomerOnboardingData>(
    "/api/customer/onboarding/step",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
}

/** Signed-out visitors: their answers so far, if any. */
function useGuestDraft() {
  const { status } = useCustomerSession();
  const guest = status === "guest";
  const [draft] = useState(() => (guest ? readOnboardingDraft() : null));
  return { guest, draft };
}

/**
 * /onboarding sends people to their current step. It is also where Google
 * returns: answers given before sign-in are saved to the account first.
 */
export function OnboardingResume() {
  const { status, data, setData } = useCustomerSession();
  const { next, withNext } = useNextParam();
  const navigate = useNavigate();
  const started = useRef(false);
  const [pending, setPending] = useState(
    () => status === "authenticated" && readOnboardingDraft() !== null,
  );

  useEffect(() => {
    if (!pending || started.current) return;
    started.current = true;
    applyOnboardingDraft()
      .then((state) => {
        if (!state) {
          setPending(false);
          return;
        }
        setData(state);
        const path = pathAfterDraft(state, next);
        // Full load so Explore fetches matches with the saved preferences.
        if (state.profile.onboarding_next === "done")
          window.location.replace(path);
        else navigate(path, { replace: true });
      })
      .catch(() => setPending(false));
  }, [pending, next, navigate, setData]);

  if (pending)
    return (
      <CustomerPageContainer className="max-w-xl">
        <Skeleton className="h-64 w-full" aria-label="Saving your answers" />
      </CustomerPageContainer>
    );
  if (status === "guest") {
    const step = draftNextStep(readOnboardingDraft());
    if (step === "done")
      return (
        <Navigate
          to={next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"}
          replace
        />
      );
    return <Navigate to={withNext(onboardingPaths[step])} replace />;
  }
  const step = data?.profile.onboarding_next ?? "name";
  if (step === "done")
    return <Navigate to={sanitizeCustomerRedirect(next, "/explore")} replace />;
  return <Navigate to={withNext(onboardingPaths[step])} replace />;
}

function StepShell({
  step,
  stepTitle,
  title,
  hint,
  children,
  footer,
  error,
}: {
  step: number;
  stepTitle: string;
  title: string;
  hint: string;
  children: ReactNode;
  footer: ReactNode;
  error: string;
}) {
  return (
    <CustomerPageContainer className="max-w-xl">
      <Card>
        <CardHeader divided className="space-y-4 pb-5">
          <OnboardingProgress
            currentStep={step}
            totalSteps={TOTAL_STEPS}
            stepTitle={stepTitle}
          />
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground">{hint}</p>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 pt-5">{children}</CardContent>
        <CardFooter className="flex flex-col items-stretch gap-3 border-t border-border pt-5">
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {footer}
        </CardFooter>
      </Card>
    </CustomerPageContainer>
  );
}

function Chip({
  pressed,
  disabled,
  onClick,
  children,
}: {
  pressed: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "min-h-10 gap-1.5 rounded-full px-4",
        pressed &&
          "border-primary bg-primary/10 text-foreground hover:bg-primary/15",
      )}
    >
      {pressed && <Check className="size-3.5" aria-hidden="true" />}
      {children}
    </Button>
  );
}

function ChipGroup({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {children}
    </div>
  );
}

function ChipSkeletons() {
  return (
    <div className="flex flex-wrap gap-2" aria-label="Loading roles">
      {["w-28", "w-36", "w-24", "w-32", "w-40", "w-28", "w-32", "w-24"].map(
        (width, i) => (
          <Skeleton key={i} className={cn("h-10 rounded-full", width)} />
        ),
      )}
    </div>
  );
}

export function NameStep() {
  useCustomerDocumentMeta({
    title: "Your name",
    description: "Set up your ApplyStraight job search.",
    noindex: true,
  });
  const navigate = useNavigate();
  const { withNext } = useNextParam();
  const { data, setData } = useCustomerSession();
  const { guest, draft } = useGuestDraft();
  const [name, setName] = useState(
    guest
      ? (draft?.name ?? "")
      : (data?.profile.display_name ?? data?.profile.name ?? ""),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clean = name.replace(/\s+/g, " ").trim();

  async function save() {
    if (!clean) return;
    setError("");
    setBusy(true);
    try {
      if (guest) saveOnboardingDraft({ name: clean });
      else setData(await saveStep({ step: "name", name: clean }));
      track("name_completed");
      navigate(withNext(onboardingPaths.role));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <StepShell
      step={1}
      stepTitle="Your name"
      title="What should we call you?"
      hint="Just your first name is fine."
      error={error}
      footer={
        <Button
          type="submit"
          form="onboarding-name"
          loading={busy}
          disabled={!clean || clean.length > 60}
          className="min-h-11 w-full sm:ml-auto sm:w-auto sm:px-8"
        >
          Continue
        </Button>
      }
    >
      <form
        id="onboarding-name"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        className="space-y-1.5"
      >
        <Label htmlFor="onboarding-name-input">Name</Label>
        <Input
          id="onboarding-name-input"
          autoComplete="given-name"
          autoFocus
          maxLength={60}
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={busy}
          placeholder="e.g. Priya"
        />
      </form>
    </StepShell>
  );
}

const MIN_PASSWORD = 12;

/**
 * First onboarding only, after the email code: an email-code account sets
 * a password before it finishes (required; Google accounts never see this).
 * Answers given before sign-in are then saved and the results open.
 */
export function PasswordStep() {
  useCustomerDocumentMeta({
    title: "Your password",
    description: "Set up your ApplyStraight job search.",
    noindex: true,
  });
  const { next, withNext } = useNextParam();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    setError("");
    if (password.length < MIN_PASSWORD) {
      setError(`Use at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (password !== form.get("confirm")) {
      setError("The passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/customer/password", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const body = (await response.json().catch(() => null)) as {
        error?: string;
        code?: string;
      } | null;
      if (!response.ok && body?.code !== "PASSWORD_ALREADY_SET")
        throw new Error(
          body?.error ?? "We could not save your password. Please try again.",
        );
      // Answers given before sign-in finish onboarding now.
      const saved = readOnboardingDraft() ? await applyOnboardingDraft() : null;
      // Full load so the session and Explore pick up the new state.
      window.location.replace(
        saved
          ? pathAfterDraft(saved, next)
          : withNext(onboardingPaths.preferences),
      );
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "We could not connect. Check your connection and try again."
          : (err as Error).message,
      );
      setBusy(false);
    }
  }

  return (
    <StepShell
      step={4}
      stepTitle="Your password"
      title="Set a password"
      hint="You’ll use it with your email to sign in next time. You can still sign in with a code whenever you like."
      error={error}
      footer={
        <Button
          type="submit"
          form="onboarding-password"
          loading={busy}
          className="min-h-11 w-full sm:ml-auto sm:w-auto sm:px-8"
        >
          Save password
        </Button>
      }
    >
      <form
        id="onboarding-password"
        onSubmit={(event) => void save(event)}
        className="space-y-4"
        noValidate
      >
        <div className="space-y-1.5">
          <PasswordInput
            label="New password"
            name="password"
            autoComplete="new-password"
            autoFocus
            required
            minLength={MIN_PASSWORD}
            maxLength={128}
            disabled={busy}
            aria-describedby="onboarding-password-hint"
          />
          <p
            className="text-xs text-muted-foreground"
            id="onboarding-password-hint"
          >
            Use at least {MIN_PASSWORD} characters. A long, unique passphrase
            works well.
          </p>
        </div>
        <PasswordInput
          label="Confirm password"
          name="confirm"
          autoComplete="new-password"
          required
          maxLength={128}
          disabled={busy}
        />
      </form>
    </StepShell>
  );
}

type RoleChoice = PreferredRoleInput & {
  key: string;
  label: string;
  /** How it was picked, for the role_selected event. */
  via?: "chip" | "search" | "free_text";
};

export function RoleStep() {
  useCustomerDocumentMeta({
    title: "Your role",
    description: "Set up your ApplyStraight job search.",
    noindex: true,
  });
  const navigate = useNavigate();
  const { withNext } = useNextParam();
  const { data, setData } = useCustomerSession();
  const { guest, draft } = useGuestDraft();
  const roleKey = (r: PreferredRoleInput) =>
    r.normalized_role_id
      ? `norm:${r.normalized_role_id}`
      : `custom:${(r.custom_role_text ?? "").toLowerCase()}`;
  // Several roles can be picked; jobs for any of them are shown.
  const [selected, setSelected] = useState<RoleChoice[]>(() =>
    guest
      ? (draft?.roles ?? []).map((r) => ({ key: roleKey(r), ...r }))
      : (data?.preferences.roles ?? []).map((r) => ({
          key: roleKey(r),
          label: r.role_name ?? r.custom_role_text ?? "",
          normalized_role_id: r.normalized_role_id,
          custom_role_text: r.custom_role_text,
        })),
  );
  const isSelected = (key: string) => selected.some((r) => r.key === key);
  function toggle(role: RoleChoice) {
    setError("");
    if (isSelected(role.key)) {
      setSelected((curr) => curr.filter((r) => r.key !== role.key));
      return;
    }
    if (selected.length >= MAX_ROLES) {
      setError(`You can pick up to ${MAX_ROLES} roles.`);
      return;
    }
    setSelected((curr) => [...curr, role]);
  }
  const [popular, setPopular] = useState<RoleChoice[] | null>(null);
  // Open jobs per role right now, so nobody picks a role with nothing behind
  // it without knowing. null until loaded.
  const [roleCounts, setRoleCounts] = useState<Map<string, number> | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<RoleChoice[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => trackView("role_viewed"), []);

  // Popular roles = the roles with the most open jobs right now.
  useEffect(() => {
    const controller = new AbortController();
    fetchJobFilterFacets(controller.signal)
      .then((facets) => {
        setRoleCounts(new Map(facets.roles.map((r) => [r.value, r.count])));
        setPopular(
          [...facets.roles]
            .sort((a, b) => b.count - a.count)
            .slice(0, 10)
            .map((r) => ({
              key: `norm:${r.value}`,
              label: r.label,
              normalized_role_id: r.value,
              custom_role_text: null,
              via: "chip" as const,
            })),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setPopular([]);
      });
    return () => controller.abort();
  }, []);

  const term = query.trim();
  // Live search: the role list is loaded once and filtered on every keystroke.
  const [catalog, setCatalog] = useState<CustomerRoleOption[] | null>(null);
  useEffect(() => {
    if (!term || catalog) return;
    let active = true;
    setSearching(true);
    loadRoleCatalog()
      .then((roles) => {
        if (active) setCatalog(roles);
      })
      .catch(() => {
        if (active) setResults([]);
      })
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, [term, catalog]);
  useEffect(() => {
    if (!term || !catalog) {
      if (!term) setResults([]);
      return;
    }
    setResults(
      filterRoles(catalog, term, 8).map((r) => ({
        key: `norm:${r.id}`,
        label: r.name,
        normalized_role_id: r.id,
        custom_role_text: null,
        via: "search" as const,
      })),
    );
  }, [term, catalog]);

  const exactMatch = results.some(
    (r) => r.label.toLowerCase() === term.toLowerCase(),
  );

  async function save() {
    if (!selected.length) return;
    setError("");
    setBusy(true);
    try {
      if (guest)
        saveOnboardingDraft({
          roles: selected.map((r) => ({
            normalized_role_id: r.normalized_role_id ?? null,
            custom_role_text: r.custom_role_text ?? null,
            label: r.label,
          })),
        });
      else
        setData(
          await saveStep({
            step: "role",
            roles: selected.map((r) =>
              r.normalized_role_id
                ? { normalized_role_id: r.normalized_role_id }
                : { custom_role_text: r.custom_role_text },
            ),
          }),
        );
      for (const r of selected)
        track("role_selected", {
          via: r.via ?? "chip",
          role: r.label,
        });
      navigate(withNext(onboardingPaths.preferences));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  // Right after a role is picked: how many jobs for it we found in the last
  // 7 days, the motivating number before the rest of the questions.
  const [lastWeek, setLastWeek] = useState<{
    key: string;
    total: number;
  } | null>(null);
  const selectedKey = selected.map((r) => r.key).join("|");
  const weekRoles = selected.map((r) => ({
    normalized_role_id: r.normalized_role_id ?? null,
    custom_role_text: r.custom_role_text ?? null,
    label: r.label,
  }));
  useEffect(() => {
    if (!selected.length) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetchWeeklyJobs(
        { roles: weekRoles, workplace_types: [], locations: [] },
        1,
        controller.signal,
      )
        .then((res) => setLastWeek({ key: selectedKey, total: res.total }))
        .catch(() => undefined);
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [selectedKey]);
  const weekCount =
    selected.length && lastWeek?.key === selectedKey ? lastWeek.total : null;

  const shown = term ? results : (popular ?? []);
  // The search box is focused on arrival, so suggestions start open.
  const rolePanel = useSearchPanel(true);

  return (
    <StepShell
      step={1}
      stepTitle="Your role"
      title="What job are you looking for?"
      hint="Pick one or more roles. We’ll show jobs for them first, so you don’t have to dig through everything else. You can change them later."
      error={error}
      footer={
        <>
          {weekCount !== null && (
            <p
              role="status"
              className="rounded-lg bg-primary/10 px-4 py-3 text-sm text-foreground"
            >
              {weekCount > 0 ? (
                <>
                  <span className="text-lg font-semibold tabular-nums">
                    {weekCount.toLocaleString()}
                  </span>{" "}
                  new{" "}
                  {weeklyJobsHeadline(
                    { roles: weekRoles, workplace_types: [], locations: [] },
                    weekCount,
                  )}{" "}
                  found in the last 7 days.
                </>
              ) : (
                <>
                  New{" "}
                  {weeklyJobsHeadline(
                    { roles: weekRoles, workplace_types: [], locations: [] },
                    0,
                  )}{" "}
                  show up every week. We'll send them to you.
                </>
              )}
            </p>
          )}
          <Button
            type="button"
            loading={busy}
            disabled={!selected.length}
            onClick={() => void save()}
            className="min-h-11 w-full sm:ml-auto sm:w-auto sm:px-8"
          >
            Continue
          </Button>
        </>
      }
    >
      <div
        ref={rolePanel.ref}
        onFocus={() => rolePanel.setOpen(true)}
        onBlur={rolePanel.onBlur}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <Label htmlFor="role-search">Search roles</Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="role-search"
              type="search"
              autoComplete="off"
              autoFocus
              placeholder="e.g. Product Designer"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                rolePanel.setOpen(true);
              }}
              disabled={busy}
              className="pl-9"
            />
          </div>
        </div>

        {!rolePanel.open && !term ? (
          selected.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">
                Selected roles
              </p>
              <ChipGroup label="Selected roles">
                {selected.map((r) => (
                  <Chip
                    key={r.key}
                    pressed
                    disabled={busy}
                    onClick={() => toggle(r)}
                  >
                    {r.label}
                  </Chip>
                ))}
              </ChipGroup>
            </div>
          )
        ) : (
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">
              {term ? "Matching roles" : "Popular roles"}
            </p>
            {!term && popular === null ? (
              <ChipSkeletons />
            ) : (
              <ChipGroup label={term ? "Matching roles" : "Popular roles"}>
                {shown.map((role) => (
                  <Chip
                    key={role.key}
                    pressed={isSelected(role.key)}
                    disabled={busy}
                    onClick={() => toggle(role)}
                  >
                    {role.label}
                    {roleCounts && role.normalized_role_id && (
                      <span className="ml-1.5 font-normal tabular-nums opacity-70">
                        {(
                          roleCounts.get(role.normalized_role_id) ?? 0
                        ).toLocaleString()}
                      </span>
                    )}
                  </Chip>
                ))}
                {!term &&
                  selected
                    .filter((r) => !shown.some((s) => s.key === r.key))
                    .map((r) => (
                      <Chip
                        key={r.key}
                        pressed
                        disabled={busy}
                        onClick={() => toggle(r)}
                      >
                        {r.label}
                      </Chip>
                    ))}
              </ChipGroup>
            )}
            {roleCounts && (
              <p className="text-xs text-muted-foreground">
                Numbers show open jobs for each role right now.
              </p>
            )}
            {roleCounts &&
              selected
                .filter(
                  (r) =>
                    r.normalized_role_id &&
                    !roleCounts.get(r.normalized_role_id),
                )
                .map((r) => (
                  <p
                    key={r.key}
                    className="text-sm text-muted-foreground"
                    role="status"
                  >
                    No open {r.label} jobs right now. You can still pick it: new
                    ones show up as soon as companies post them.
                  </p>
                ))}
            {term && !searching && results.length === 0 && (
              <p className="text-sm text-muted-foreground" role="status">
                No roles match “{term}”.
              </p>
            )}
            {term.length >= 2 &&
              !exactMatch &&
              !searching &&
              results.length === 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy || term.length > 60}
                  onClick={() => {
                    const key = `custom:${term.toLowerCase()}`;
                    if (!isSelected(key))
                      toggle({
                        key,
                        label: term,
                        normalized_role_id: null,
                        custom_role_text: term,
                        via: "free_text",
                      });
                    setQuery("");
                  }}
                  className="min-h-10 gap-2"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Use “{term}”
                </Button>
              )}
          </div>
        )}
      </div>
    </StepShell>
  );
}

type CityChoice = PreferredLocationInput & { key: string; label: string };

/** One key per place, the same for a popular chip, a search result and a saved place. */
function placeKey(l: {
  country_code: string;
  city?: string | null;
  state_or_region?: string | null;
  location_type: PreferredLocationInput["location_type"];
}) {
  if (l.location_type === "country") return `country|${l.country_code}`;
  return `${l.country_code}|${(l.city ?? l.state_or_region ?? "").toLowerCase()}`;
}

/** Work style choices, one at a time. "onsite" is shown as Office. */
const WORK_MODES: {
  value: Exclude<CustomerWorkplaceType, "flexible">;
  label: string;
  description: string;
}[] = [
  {
    value: "remote",
    label: "Remote",
    description: "Work from home or anywhere the company allows.",
  },
  {
    value: "hybrid",
    label: "Hybrid",
    description: "Some days in the office, some days at home.",
  },
  {
    value: "onsite",
    label: "Office",
    description: "Work in person at the company’s office.",
  },
];

/**
 * Steps 2 and 3: work style, then (office or hybrid only) where. Remote
 * saves straight away: no location question. Saving finishes onboarding:
 * visitors then see "We found N jobs this week" and sign up; signed-in
 * people go to /welcome.
 */
export function PreferencesStep() {
  useCustomerDocumentMeta({
    title: "How you want to work",
    description: "Set up your ApplyStraight job search.",
    noindex: true,
  });
  const { next, withNext } = useNextParam();
  const navigate = useNavigate();
  const { data, setData } = useCustomerSession();
  const { guest, draft } = useGuestDraft();
  const drafted =
    draft?.preferences && !draft.preferences.skip ? draft.preferences : null;
  const prefs = guest
    ? drafted
      ? {
          locations: drafted.locations,
          workplace_types: drafted.workplace_types,
        }
      : undefined
    : data?.preferences;
  const savedModes = (prefs?.workplace_types ?? []).filter(
    (w) => w !== "flexible",
  );
  const [mode, setMode] = useState<CustomerWorkplaceType | null>(
    savedModes.length === 1 ? savedModes[0] : null,
  );
  // "mode": office, hybrid or remote. "place": where (office and hybrid).
  const [view, setView] = useState<"mode" | "place">("mode");
  const [cities, setCities] = useState<CityChoice[] | null>(null);
  // Places chosen so far: popular cities, or any city or country found by
  // search. One to five.
  const [chosen, setChosen] = useState<CityChoice[]>(() =>
    (prefs?.locations ?? []).map((l) => ({
      ...l,
      key: placeKey(l),
      label: l.city ?? l.state_or_region ?? l.country_name,
    })),
  );
  const [placeQuery, setPlaceQuery] = useState("");
  const [placeResults, setPlaceResults] = useState<CityChoice[]>([]);
  const [placeSearching, setPlaceSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => trackView("preferences_viewed"), []);

  // Top cities in the jobs we have right now.
  useEffect(() => {
    if (view !== "place" || cities) return;
    const controller = new AbortController();
    fetchJobFilterFacets(controller.signal)
      .then((facets) => {
        const seen = new Set<string>();
        const top: CityChoice[] = [];
        for (const c of [...facets.cities].sort((a, b) => b.count - a.count)) {
          const key = placeKey({
            country_code: c.country_code ?? "",
            city: c.value,
            location_type: "city",
          });
          if (seen.has(key) || !c.country_code) continue;
          seen.add(key);
          const country =
            c.label.split(", ").slice(1).join(", ") || c.country_code;
          top.push({
            key,
            label: c.value,
            city: c.value,
            country_code: c.country_code,
            country_name: country,
            state_or_region: null,
            location_type: "city",
            normalized_location_id: null,
          });
          if (top.length === 6) break;
        }
        setCities(top);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCities([]);
      });
    return () => controller.abort();
  }, [view, cities]);

  // Any city or country, from the public place search.
  const placeTerm = placeQuery.trim();
  useEffect(() => {
    if (placeTerm.length < 2) {
      setPlaceResults([]);
      setPlaceSearching(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setPlaceSearching(true);
    const timer = window.setTimeout(() => {
      void customerRequest<{ locations: CustomerLocationOption[] }>(
        `/api/customer/taxonomy/locations?${new URLSearchParams({ q: placeTerm })}`,
        { signal: controller.signal },
      )
        .then((res) => {
          if (!active) return;
          // Names starting with what was typed first ("ger" → Germany before
          // Algeria), then any word starting with it, then the rest.
          const lower = placeTerm.toLowerCase();
          const rank = (label: string) => {
            const name = label.toLowerCase();
            if (name.startsWith(lower)) return 0;
            if (name.split(/[\s,]+/).some((w) => w.startsWith(lower))) return 1;
            return 2;
          };
          setPlaceResults(
            [...res.locations]
              .sort((a, b) => rank(a.label) - rank(b.label))
              .slice(0, 8)
              .map((l) => ({
                key: placeKey(l),
                label: l.label,
                country_code: l.country_code,
                country_name: l.country_name,
                state_or_region: l.state_or_region,
                city: l.city,
                location_type: l.location_type,
                normalized_location_id: l.normalized_location_id,
              })),
          );
        })
        .catch(() => {
          if (active) setPlaceResults([]);
        })
        .finally(() => {
          if (active) setPlaceSearching(false);
        });
    }, LIVE_SEARCH_DELAY_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [placeTerm]);

  const isChosen = (key: string) => chosen.some((c) => c.key === key);

  async function finish(workMode: CustomerWorkplaceType, places: CityChoice[]) {
    setError("");
    setBusy(true);
    const locations =
      workMode === "remote"
        ? []
        : places.map(({ key: _k, label: _l, ...loc }) => loc);
    const workplace_types = [workMode];
    try {
      if (guest)
        saveOnboardingDraft({
          preferences: {
            skip: false,
            locations,
            workplace_types,
            // Experience level is no longer asked; "open" is the stored default.
            experience_level: "open",
          },
        });
      else
        setData(
          await saveStep({
            step: "preferences",
            skip: false,
            locations,
            workplace_types,
            experience_level: "open",
          }),
        );
      track("preferences_completed", {
        locations_count: locations.length,
        work_modes: workplace_types,
      });
      // Visitors see their jobs-this-week count and give their email next;
      // the answers are saved after sign-in.
      if (guest) {
        navigate(next ? `/signup?next=${encodeURIComponent(next)}` : "/signup");
        return;
      }
      // Full load so the session picks up the finished onboarding.
      window.location.replace(sanitizeCustomerRedirect(next, WELCOME_PATH));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  function pickMode(value: CustomerWorkplaceType) {
    setMode(value);
    if (value === "remote") void finish("remote", []);
    else setView("place");
  }

  const togglePlace = (place: CityChoice) =>
    setChosen((curr) =>
      curr.some((c) => c.key === place.key)
        ? curr.filter((c) => c.key !== place.key)
        : curr.length < 5
          ? [...curr, place]
          : curr,
    );
  // Chosen places that aren't among the popular chips, shown so they can be
  // removed.
  const placePanel = useSearchPanel();
  const extraChosen = chosen.filter(
    (c) => !(cities ?? []).some((city) => city.key === c.key),
  );

  if (view === "mode")
    return (
      <StepShell
        step={2}
        stepTitle="Work style"
        title="How do you want to work?"
        hint="Pick one. You can change it later."
        error={error}
        footer={
          <Button asChild variant="ghost" className="min-h-11 sm:mr-auto">
            <Link to={withNext(onboardingPaths.role)}>Back</Link>
          </Button>
        }
      >
        <fieldset className="space-y-3 border-0 p-0">
          <legend className="sr-only">Work style</legend>
          {WORK_MODES.map((option) => (
            <ChoiceCard
              key={option.value}
              type="radio"
              checked={mode === option.value}
              disabled={busy}
              onCheckedChange={() => pickMode(option.value)}
              title={option.label}
              description={option.description}
            />
          ))}
        </fieldset>
      </StepShell>
    );

  const modeLabel =
    WORK_MODES.find((m) => m.value === mode)?.label.toLowerCase() ?? "office";

  return (
    <StepShell
      step={3}
      stepTitle="Location"
      title="Where do you want to work?"
      hint={`Pick the cities or countries you can get to for ${modeLabel} work. Up to 5.`}
      error={error}
      footer={
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            disabled={busy}
            onClick={() => setView("mode")}
            className="min-h-11"
          >
            Back
          </Button>
          <Button
            type="button"
            loading={busy}
            disabled={chosen.length === 0}
            onClick={() => mode && void finish(mode, chosen)}
            className="min-h-11 w-full sm:w-auto sm:px-8"
          >
            Show my jobs
          </Button>
        </div>
      }
    >
      <section className="space-y-2" aria-labelledby="pref-location">
        <h2 id="pref-location" className="sr-only">
          Location
        </h2>
        <div
          ref={placePanel.ref}
          onFocus={() => placePanel.setOpen(true)}
          onBlur={placePanel.onBlur}
          className="space-y-2"
        >
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="place-search"
              type="search"
              autoComplete="off"
              autoFocus
              aria-label="Search a city or country"
              placeholder="Search a city or country"
              value={placeQuery}
              onChange={(event) => {
                setPlaceQuery(event.target.value);
                placePanel.setOpen(true);
              }}
              disabled={busy}
              className="pl-9"
            />
          </div>
          {placeTerm.length >= 2 ? (
            <>
              <ChipGroup label="Matching places">
                {placeResults.map((place) => (
                  <Chip
                    key={place.key}
                    pressed={isChosen(place.key)}
                    disabled={busy}
                    onClick={() => {
                      togglePlace(place);
                      setPlaceQuery("");
                    }}
                  >
                    {place.label}
                    {place.location_type === "country" && (
                      <span className="ml-1.5 font-normal opacity-70">
                        country
                      </span>
                    )}
                  </Chip>
                ))}
              </ChipGroup>
              {!placeSearching && placeResults.length === 0 && (
                <p className="text-sm text-muted-foreground" role="status">
                  No places match “{placeTerm}”.
                </p>
              )}
            </>
          ) : cities === null ? (
            <ChipSkeletons />
          ) : (
            <>
              {cities.length > 0 && (
                <p className="text-sm font-medium text-foreground">
                  Popular places
                </p>
              )}
              <ChipGroup label="Location">
                {extraChosen.map((place) => (
                  <Chip
                    key={place.key}
                    pressed
                    disabled={busy}
                    onClick={() => togglePlace(place)}
                  >
                    {place.label}
                  </Chip>
                ))}
                {cities.map((city) => (
                  <Chip
                    key={city.key}
                    pressed={isChosen(city.key)}
                    disabled={busy}
                    onClick={() => togglePlace(city)}
                  >
                    {city.label}
                  </Chip>
                ))}
              </ChipGroup>
            </>
          )}
        </div>
      </section>
    </StepShell>
  );
}
