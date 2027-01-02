import {
  AddIcon,
  BackIcon,
  CheckIcon,
  OfficeIcon,
  HybridIcon,
  type Icon,
  RemoteIcon,
  SearchIcon,
} from "@/components/ui/icons";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ChoiceCard } from "@/components/ui/choice-card";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import { StepShell } from "@/components/customer/StepShell";
import { customerRequest } from "@/lib/customer/api";
import { filterRoles, loadRoleCatalog } from "@/lib/customer/role-catalog";
import { fetchJobFilterFacets } from "@/lib/customer/discovery";
import {
  EXPERIENCE_OPTIONS,
  experienceBandFromLevel,
  experienceLevelFromBand,
} from "@/lib/customer/experience";
import { Rise } from "@/components/customer/QuizMotion";
import {
  applyOnboardingDraft,
  draftNextStep,
  MATCHES_PATH,
  pathAfterDraft,
  readOnboardingDraft,
  saveOnboardingDraft,
  KEEP_ANSWERS,
  questionsStarted,
  startQuestions,
  type OnboardingDraft,
} from "@/lib/customer/onboarding-draft";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { useCustomerSession } from "@/lib/customer/session";
import { track, trackView } from "@/lib/onboarding-analytics";
import { capture } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import {
  onboardingPaths,
  sanitizeCustomerRedirect,
  type CustomerExperienceLevel,
  type CustomerOnboardingData,
  type CustomerRoleOption,
  type CustomerWorkplaceType,
  type OnboardingStepInput,
  type PreferredLocationInput,
  type PreferredRoleInput,
} from "../shared/customer";
import type { CustomerExperienceBand } from "../shared/jobs-discovery";
import { shownCity } from "../shared/job-text";
import { JobsSoFar } from "@/components/customer/JobsSoFar";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { COUNTRIES, guessCountry, placeAnswer } from "@/lib/customer/countries";

/**
 * New-user onboarding as a quiz (21 Dec 2026, place added 2 Jan 2027): Role,
 * then Remote, Hybrid or Office (one or more), then country and city, then
 * Experience, each with the number of open jobs that fit so far, then the aha
 * screen (MatchesPage: how many open jobs fit all the answers), then sign-up
 * (Google or email), then /welcome: the newest jobs and Premium. Signed-out visitors
 * answer first: their answers are kept in
 * this browser (lib/customer/onboarding-draft) and saved to the account right
 * after sign-in. Signed-in people who have not finished (older accounts, or
 * a new email typed on the sign-in screen) answer the same screens with each
 * answer saved straight away. The server keeps a signed-in person's step (see
 * onboardingNextStep) and CustomerApp's guard keeps people on it.
 */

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
      variant="choice"
      size="sm"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(pressed && "animate-quiz-pop")}
    >
      {pressed && <CheckIcon size="sm" />}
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
          <Skeleton key={i} className={cn("h-11 rounded-md", width)} />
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
        className="space-y-2"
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
      title="Set a password"
      hint="You’ll use it with your email to sign in next time."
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
        className="space-y-6"
        noValidate
      >
        <div className="space-y-2">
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

type PlaceChoice = { country: string; city: string };

/** What was picked so far on the later questions, from saved answers. */
function savedAnswers(
  prefs: {
    workplace_types: CustomerWorkplaceType[];
    experience_level: CustomerExperienceLevel | null;
    locations: PreferredLocationInput[];
  } | null,
  draft?: OnboardingDraft | null,
): {
  modes: CustomerWorkplaceType[];
  place: PlaceChoice | null;
  experience: CustomerExperienceBand | null;
} {
  const home = prefs?.locations[0];
  return {
    modes:
      draft?.workModes ??
      (prefs?.workplace_types ?? []).filter((w) => w !== "flexible"),
    place:
      draft?.place ??
      (home ? { country: home.country_code, city: home.city ?? "" } : null),
    experience: experienceBandFromLevel(prefs?.experience_level),
  };
}

/** A visitor's saved answers to the later questions. */
function draftAnswers(draft: OnboardingDraft | null) {
  const prefs = draft?.preferences;
  return savedAnswers(prefs && !prefs.skip ? prefs : null, draft);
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
  // A visitor's picks are kept as they tap, so a refresh or Back keeps them.
  function choose(roles: RoleChoice[]) {
    setSelected(roles);
    if (guest)
      saveOnboardingDraft({
        roles: roles.map((r) => ({
          normalized_role_id: r.normalized_role_id ?? null,
          custom_role_text: r.custom_role_text ?? null,
          label: r.label,
        })),
      });
  }
  const isSelected = (key: string) => selected.some((r) => r.key === key);
  function toggle(role: RoleChoice) {
    setError("");
    if (isSelected(role.key)) {
      choose(selected.filter((r) => r.key !== role.key));
      return;
    }
    if (selected.length >= MAX_ROLES) {
      setError(`You can pick up to ${MAX_ROLES} roles.`);
      return;
    }
    choose([...selected, role]);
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
  const { state } = useLocation();
  // Answers to the next questions, for the circle, when they come back here.
  const [later, setLater] = useState(0);
  useEffect(() => {
    if (guest) startQuestions(state);
    const { modes, place, experience } = guest
      ? draftAnswers(readOnboardingDraft())
      : savedAnswers(data?.preferences ?? null);
    setLater(
      Number(modes.length > 0) +
        Number(place !== null) +
        Number(experience !== null),
    );
  }, []);

  // Popular roles = the roles with the most open jobs right now. Engineering
  // has far more jobs, so the three biggest design roles always come first.
  useEffect(() => {
    const controller = new AbortController();
    fetchJobFilterFacets(controller.signal)
      .then((facets) => {
        setRoleCounts(new Map(facets.roles.map((r) => [r.value, r.count])));
        const byCount = [...facets.roles].sort((a, b) => b.count - a.count);
        const design = byCount
          .filter((r) => r.meta === DESIGN_CATEGORY)
          .slice(0, 3);
        setPopular(
          [...design, ...byCount.filter((r) => !design.includes(r))]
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
      if (guest) choose(selected);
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

  const shown = term ? results : (popular ?? []);
  // Picked roles that are not in the list on screen stay visible below it.
  const alsoPicked = selected.filter(
    (r) => !shown.some((s) => s.key === r.key),
  );

  return (
    <StepShell
      answered={selected.length ? 1 + later : 0}
      title="What job are you looking for?"
      hint="Pick one or more roles. You can change them later."
      error={error}
      footer={
        <Button
          type="button"
          loading={busy}
          disabled={!selected.length}
          onClick={() => void save()}
          className="min-h-11 w-full sm:ml-auto sm:w-auto sm:px-8"
        >
          Continue
        </Button>
      }
    >
      <div className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="role-search" className="sr-only">
            Search roles
          </Label>
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="role-search"
              type="search"
              autoComplete="off"
              // On a phone the keyboard would hide the popular roles.
              autoFocus={window.matchMedia("(pointer: fine)").matches}
              placeholder="e.g. Product Designer"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              disabled={busy}
              className="pl-10"
            />
          </div>
        </div>

        {/* Always on the page: a click or Tab elsewhere must not hide it. */}
        <div className="space-y-3">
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
                </Chip>
              ))}
              {!term &&
                alsoPicked.map((r) => (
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
          {!term && popular?.length === 0 && (
            <p className="text-sm text-muted-foreground" role="status">
              We couldn’t load popular roles. Search for yours above.
            </p>
          )}
          {roleCounts &&
            selected
              .filter(
                (r) =>
                  r.normalized_role_id && !roleCounts.get(r.normalized_role_id),
              )
              .map((r) => (
                <p
                  key={r.key}
                  className="text-sm text-muted-foreground"
                  role="status"
                >
                  No open {r.label} jobs right now. You can still pick it: new
                  ones show up as soon as we find them.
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
                <AddIcon />
                Use “{term}”
              </Button>
            )}
          {term && alsoPicked.length > 0 && (
            <div className="space-y-3 pt-3">
              <p className="text-sm font-medium text-foreground">
                Your picked roles
              </p>
              <ChipGroup label="Your picked roles">
                {alsoPicked.map((r) => (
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
          )}
        </div>
        {selected.length > 0 && (
          <JobsSoFar
            answers={{
              roles: selected,
              workplace_types: [],
              locations: [],
            }}
            done={selected.map((role) => role.label)}
          />
        )}
      </div>
    </StepShell>
  );
}

/** The job category of the design roles (public.job_categories.name). */
const DESIGN_CATEGORY = "Design and Creative";

/** Work type choices, one or more. "onsite" is shown as Office. */
const WORK_MODES: {
  value: Exclude<CustomerWorkplaceType, "flexible">;
  label: string;
  description: string;
  icon: Icon;
}[] = [
  {
    value: "remote",
    label: "Remote",
    description: "Work from home, from a country the company allows.",
    icon: RemoteIcon,
  },
  {
    value: "hybrid",
    label: "Hybrid",
    description: "Some days in the office, some days at home.",
    icon: HybridIcon,
  },
  {
    value: "onsite",
    label: "Office",
    description: "Work in person at the company’s office.",
    icon: OfficeIcon,
  },
];

type PreferencesView = "mode" | "place" | "experience";

/** "Remote from India, or hybrid in Bengaluru". */
function placeSummary(
  modes: CustomerWorkplaceType[],
  country: string,
  city: string,
): string {
  const offices = WORK_MODES.filter(
    (mode) => mode.value !== "remote" && modes.includes(mode.value),
  )
    .map((mode) => mode.label.toLowerCase())
    .join(" or ");
  const parts = [
    modes.includes("remote") && `remote from ${country}`,
    offices && `${offices} in ${city || `any city in ${country}`}`,
  ].filter(Boolean);
  const text = parts.join(", or ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Steps 2 to 4: work type (one or more), then country and city (Durga, 2 Jan
 * 2027: a remote job is not open to every country), then experience. Picking
 * an experience moves on by itself; Back is at the top. The options are
 * buttons, so arrow keys never pick one. Saving finishes the questions and
 * opens the aha screen (/onboarding/matches) with the real number of jobs.
 */
export function PreferencesStep() {
  useCustomerDocumentMeta({
    title: "How you want to work",
    description: "Set up your ApplyStraight job search.",
    noindex: true,
  });
  const { withNext } = useNextParam();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { data, setData } = useCustomerSession();
  const { guest, draft } = useGuestDraft();
  const [saved] = useState(() =>
    guest ? draftAnswers(draft) : savedAnswers(data?.preferences ?? null),
  );
  const roles = guest
    ? (draft?.roles ?? [])
    : (data?.preferences.roles ?? []).map((role) => ({
        ...role,
        label: role.role_name ?? role.custom_role_text ?? "",
      }));
  const [modes, setModes] = useState<CustomerWorkplaceType[]>(saved.modes);
  const [place, setPlace] = useState<PlaceChoice>(
    () => saved.place ?? { country: guessCountry() ?? "", city: "" },
  );
  const [placeDone, setPlaceDone] = useState(saved.place !== null);
  const [experience, setExperience] = useState<CustomerExperienceBand | null>(
    saved.experience,
  );
  const home = placeAnswer(place.country, shownCity(place.city));
  // This page opens only with a role picked.
  const answered =
    1 +
    Number(modes.length > 0) +
    Number(placeDone && home !== null) +
    Number(experience !== null);
  // The question is in the address, so the browser's Back and a refresh stay
  // on the right one. Each needs the ones before it.
  const asked = params.get("step");
  const view: PreferencesView =
    !modes.length || (asked !== "place" && asked !== "experience")
      ? "mode"
      : asked === "experience" && home
        ? "experience"
        : "place";
  function open(step: PreferencesView) {
    const to = new URLSearchParams(params);
    to.set("step", step);
    setParams(to);
  }
  function backTo(step: PreferencesView) {
    // "default" means the page was opened here, with nothing to go back to.
    if (location.key !== "default") return navigate(-1);
    const to = new URLSearchParams(params);
    if (step === "mode") to.delete("step");
    else to.set("step", step);
    setParams(to, { replace: true });
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => trackView("preferences_viewed"), []);
  useEffect(questionsStarted, []);
  useEffect(() => {
    // PostHog only: the funnel table accepts a fixed list of event names.
    if (view !== "mode") capture(`${view}_viewed`);
  }, [view]);

  // A double click on Continue must not also answer the next question, which
  // opens in the same place.
  const openedAt = useRef(0);
  useEffect(() => {
    openedAt.current = Date.now();
  }, [view]);

  function toggleMode(value: CustomerWorkplaceType) {
    const next = modes.includes(value)
      ? modes.filter((mode) => mode !== value)
      : [...modes, value];
    setModes(next);
    if (guest) saveOnboardingDraft({ workModes: next });
  }
  function choosePlace(next: PlaceChoice) {
    setPlace(next);
    if (guest && placeDone) saveOnboardingDraft({ place: next });
  }
  function finishPlace() {
    if (!home) return;
    setPlaceDone(true);
    if (guest) saveOnboardingDraft({ place });
    open("experience");
  }
  function pickExperience(band: CustomerExperienceBand) {
    if (!home || Date.now() - openedAt.current < 400) return;
    setExperience(band);
    void finish(home, band);
  }

  async function finish(
    where: PreferredLocationInput,
    band: CustomerExperienceBand,
  ) {
    setError("");
    setBusy(true);
    const answers = {
      skip: false as const,
      locations: [where],
      workplace_types: modes,
      experience_level: experienceLevelFromBand(band),
    };
    try {
      if (guest) saveOnboardingDraft({ preferences: answers });
      else setData(await saveStep({ step: "preferences", ...answers }));
      track("preferences_completed", {
        locations_count: 1,
        work_modes: modes,
        experience: band,
      });
      navigate(withNext(MATCHES_PATH));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  // Cities with jobs in the picked country, as quick picks.
  const [cities, setCities] = useState<{ value: string; country: string }[]>(
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    fetchJobFilterFacets(controller.signal)
      .then((facets) =>
        setCities(
          facets.cities.map((city) => ({
            value: city.value,
            country: city.country_code,
          })),
        ),
      )
      .catch(() => {
        // The city can still be typed.
      });
    return () => controller.abort();
  }, []);
  const quickCities = cities
    .filter((city) => city.country === place.country)
    .slice(0, 6);

  const roleWords = roles.map((role) => role.label).filter(Boolean);
  const modeWords = WORK_MODES.filter((mode) => modes.includes(mode.value)).map(
    (mode) => mode.label,
  );
  const countryName = home?.country_name ?? "";
  const backButton = (step: PreferencesView) => (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={busy}
      onClick={() => backTo(step)}
      className="-ml-2.5"
    >
      <BackIcon />
      Back
    </Button>
  );

  if (view === "mode")
    return (
      <StepShell
        key="mode"
        answered={answered}
        title="How do you want to work?"
        hint="Pick every one that is okay for you."
        error={error}
        back={
          <Button asChild variant="ghost" size="sm" className="-ml-2.5">
            <Link to={withNext(onboardingPaths.role)} state={KEEP_ANSWERS}>
              <BackIcon />
              Back
            </Link>
          </Button>
        }
        footer={
          <Button
            type="button"
            disabled={!modes.length}
            onClick={() => open("place")}
            className="min-h-11 w-full sm:ml-auto sm:w-auto sm:px-8"
          >
            Continue
          </Button>
        }
      >
        <fieldset className="space-y-3 border-0 p-0">
          <legend className="sr-only">Work type</legend>
          {WORK_MODES.map((option, index) => (
            <Rise key={option.value} delay={80 + index * 70}>
              <QuizOption
                type="checkbox"
                checked={modes.includes(option.value)}
                disabled={busy}
                onPick={() => toggleMode(option.value)}
                title={option.label}
                description={option.description}
                icon={option.icon}
              />
            </Rise>
          ))}
        </fieldset>
        <JobsSoFar
          answers={{ roles, workplace_types: modes, locations: [] }}
          done={[...roleWords, ...modeWords]}
        />
      </StepShell>
    );

  if (view === "place")
    return (
      <StepShell
        key="place"
        answered={answered}
        title="Where do you live?"
        hint="Many remote jobs are open to some countries only. We leave out the ones that are not open to you."
        error={error}
        back={backButton("mode")}
        footer={
          <Button
            type="submit"
            form="onboarding-place"
            disabled={!home}
            className="min-h-11 w-full sm:ml-auto sm:w-auto sm:px-8"
          >
            Continue
          </Button>
        }
      >
        <form
          id="onboarding-place"
          className="space-y-6"
          onSubmit={(event) => {
            event.preventDefault();
            finishPlace();
          }}
        >
          <div className="space-y-2">
            <Label htmlFor="onboarding-country">Country</Label>
            <SelectField
              id="onboarding-country"
              value={place.country}
              onValueChange={(country) => choosePlace({ country, city: "" })}
            >
              <SelectOption value="" disabled>
                Pick your country
              </SelectOption>
              {COUNTRIES.map((country) => (
                <SelectOption key={country.code} value={country.code}>
                  {country.name}
                </SelectOption>
              ))}
            </SelectField>
          </div>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="onboarding-city">City (optional)</Label>
              <Input
                id="onboarding-city"
                autoComplete="address-level2"
                maxLength={60}
                value={place.city}
                onChange={(event) =>
                  choosePlace({ ...place, city: event.target.value })
                }
                placeholder={
                  place.country === "IN" ? "e.g. Bengaluru" : "Your city"
                }
              />
            </div>
            {quickCities.length > 0 && (
              <ChipGroup label="Cities with open jobs">
                {quickCities.map((city) => (
                  <Chip
                    key={city.value}
                    pressed={shownCity(place.city) === city.value}
                    onClick={() =>
                      choosePlace({
                        ...place,
                        city:
                          shownCity(place.city) === city.value
                            ? ""
                            : city.value,
                      })
                    }
                  >
                    {city.value}
                  </Chip>
                ))}
              </ChipGroup>
            )}
          </div>
        </form>
        {home && (
          <JobsSoFar
            answers={{ roles, workplace_types: modes, locations: [home] }}
            done={[
              ...roleWords,
              placeSummary(modes, countryName, home.city ?? ""),
            ]}
          />
        )}
      </StepShell>
    );

  return (
    <StepShell
      key="experience"
      answered={answered}
      title="How much experience do you have?"
      hint="Last one. We leave out jobs that clearly aren’t your level."
      error={error}
      back={backButton("place")}
    >
      <fieldset className="space-y-3 border-0 p-0">
        <legend className="sr-only">Experience</legend>
        {EXPERIENCE_OPTIONS.map((option, index) => (
          <Rise key={option.value} delay={80 + index * 70}>
            <QuizOption
              type="radio"
              checked={experience === option.value}
              disabled={busy}
              onPick={() => pickExperience(option.value)}
              title={option.label}
              description={option.description}
            />
          </Rise>
        ))}
      </fieldset>
      {home && (
        <JobsSoFar
          answers={{ roles, workplace_types: modes, locations: [home] }}
          done={[
            ...roleWords,
            placeSummary(modes, countryName, home.city ?? ""),
          ]}
        />
      )}
    </StepShell>
  );
}

/**
 * One answer card: a radio or checkbox inside a large tap target. Picking it pops the
 * card (theme.css quiz-pop).
 */
function QuizOption({
  type,
  checked,
  disabled,
  onPick,
  title,
  description,
  icon: Icon,
}: {
  type: "radio" | "checkbox";
  checked: boolean;
  disabled?: boolean;
  onPick: () => void;
  title: string;
  description: string;
  icon?: Icon;
}) {
  return (
    <ChoiceCard
      type={type}
      checked={checked}
      disabled={disabled}
      onCheckedChange={onPick}
      title={
        Icon ? (
          <span className="flex items-center gap-2">
            <Icon
              className={cn(
                "shrink-0 transition-colors",
                checked ? "text-primary" : "text-muted-foreground",
              )}
              aria-hidden="true"
            />
            {title}
          </span>
        ) : (
          title
        )
      }
      description={description}
      className={cn(
        "px-4 py-3 transition-[border-color,background-color,box-shadow] duration-200",
        checked && "animate-quiz-pop",
      )}
    />
  );
}
