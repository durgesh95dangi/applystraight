import { Check, Plus, Search } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FilterChip } from "@/components/customer/Controls";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import { customerRequest } from "@/lib/customer/api";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { useCustomerSession } from "@/lib/customer/session";
import { cn } from "@/lib/utils";
import {
  sanitizeCustomerRedirect,
  type CustomerEmploymentType,
  type CustomerLocationOption,
  type CustomerOnboardingData,
  type CustomerRoleOption,
  type CustomerWorkplaceType,
  type PreferredLocationInput,
  type PreferredRoleInput,
} from "../shared/customer";

type RoleDraft = PreferredRoleInput & { key: string; label: string };
type LocationDraft = PreferredLocationInput & { key: string; label: string };
type Suggestion = { key: string; label: string; meta?: string };

/** The job types most people pick from. Others stay editable in Preferences. */
const JOB_TYPES: { value: CustomerEmploymentType; label: string }[] = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "internship", label: "Internship" },
];

const MAX_ROLES = 5;
const MAX_LOCATIONS = 5;

/**
 * Onboarding asks only three things: the role, the kind of job and where.
 * Everything else (experience level, more job types, hybrid or on-site)
 * defaults to "any" and can be changed later on the Preferences page.
 */
export default function OnboardingPage() {
  useCustomerDocumentMeta({
    title: "Set up your job search",
    description: "Tell ApplyStraight what job you want.",
    noindex: true,
  });

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data, setData } = useCustomerSession();
  const prefs = data?.preferences;

  const [roles, setRoles] = useState<RoleDraft[]>(() =>
    (prefs?.roles ?? []).map((r) => ({
      key: r.normalized_role_id
        ? `norm:${r.normalized_role_id}`
        : `custom:${(r.custom_role_text ?? "").toLowerCase()}`,
      label: r.role_name ?? r.custom_role_text ?? "",
      normalized_role_id: r.normalized_role_id,
      custom_role_text: r.custom_role_text,
    })),
  );
  const [jobTypes, setJobTypes] = useState<CustomerEmploymentType[]>(() =>
    (prefs?.employment_types ?? []).filter((t) => t !== "no_preference"),
  );
  const [locations, setLocations] = useState<LocationDraft[]>(() =>
    (prefs?.locations ?? []).map((l) => ({
      key: [
        l.location_type,
        l.country_code,
        l.state_or_region ?? "",
        l.city ?? "",
      ].join("|"),
      label:
        [l.city, l.state_or_region, l.country_name]
          .filter(Boolean)
          .join(", ") || l.country_name,
      country_code: l.country_code,
      country_name: l.country_name,
      state_or_region: l.state_or_region,
      city: l.city,
      location_type: l.location_type,
      normalized_location_id: l.normalized_location_id,
    })),
  );
  const savedWorkplaces = prefs?.workplace_types ?? [];
  const [remoteOnly, setRemoteOnly] = useState(
    savedWorkplaces.length === 1 && savedWorkplaces[0] === "remote",
  );

  const [roleQuery, setRoleQuery] = useState("");
  const [roleOptions, setRoleOptions] = useState<CustomerRoleOption[]>([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationOptions, setLocationOptions] = useState<
    CustomerLocationOption[]
  >([]);
  const [locationsLoading, setLocationsLoading] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const q = roleQuery.trim();
    if (!q) {
      setRoleOptions([]);
      return;
    }
    let active = true;
    setRolesLoading(true);
    const timer = window.setTimeout(() => {
      void customerRequest<{ roles: CustomerRoleOption[] }>(
        `/api/customer/taxonomy/roles?${new URLSearchParams({ q })}`,
      )
        .then((res) => {
          if (active) setRoleOptions(res.roles);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setRolesLoading(false);
        });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [roleQuery]);

  useEffect(() => {
    const q = locationQuery.trim();
    if (!q) {
      setLocationOptions([]);
      return;
    }
    let active = true;
    setLocationsLoading(true);
    const timer = window.setTimeout(() => {
      void customerRequest<{ locations: CustomerLocationOption[] }>(
        `/api/customer/taxonomy/locations?${new URLSearchParams({ q })}`,
      )
        .then((res) => {
          if (active) setLocationOptions(res.locations);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLocationsLoading(false);
        });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [locationQuery]);

  function addRole(option: Suggestion) {
    setError("");
    if (roles.some((r) => r.key === option.key)) return;
    if (roles.length >= MAX_ROLES) {
      setError(`You can pick up to ${MAX_ROLES} roles.`);
      return;
    }
    const custom = option.key.startsWith("custom:");
    setRoles((curr) => [
      ...curr,
      {
        key: option.key,
        label: option.label,
        normalized_role_id: custom ? null : option.key.replace(/^norm:/, ""),
        custom_role_text: custom ? option.label : null,
      },
    ]);
    setRoleQuery("");
  }

  function addLocation(option: Suggestion) {
    setError("");
    if (locations.some((l) => l.key === option.key)) return;
    if (locations.length >= MAX_LOCATIONS) {
      setError(`You can pick up to ${MAX_LOCATIONS} places.`);
      return;
    }
    const found = locationOptions.find((item) => item.key === option.key);
    if (!found) return;
    setLocations((curr) => [
      ...curr,
      {
        key: found.key,
        label: found.label,
        country_code: found.country_code,
        country_name: found.country_name,
        state_or_region: found.state_or_region,
        city: found.city,
        location_type: found.location_type,
        normalized_location_id: found.normalized_location_id,
      },
    ]);
    setLocationQuery("");
  }

  async function finish() {
    setError("");
    if (roles.length === 0) {
      setError("Pick at least one role so we can find jobs for you.");
      return;
    }
    // "Remote only" is the one work-type choice asked here. Hybrid or on-site
    // choices made on the Preferences page are kept as they are.
    const workplaceTypes: CustomerWorkplaceType[] = remoteOnly
      ? ["remote"]
      : savedWorkplaces.length === 1 && savedWorkplaces[0] === "remote"
        ? []
        : savedWorkplaces;
    setBusy(true);
    try {
      const completed = await customerRequest<CustomerOnboardingData>(
        "/api/customer/onboarding/complete",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            open_to_any_role: false,
            roles: roles.map((r) => ({
              normalized_role_id: r.normalized_role_id ?? null,
              custom_role_text: r.custom_role_text ?? null,
            })),
            open_to_any_location: locations.length === 0,
            locations: locations.map((l) => ({
              country_code: l.country_code,
              country_name: l.country_name,
              state_or_region: l.state_or_region ?? null,
              city: l.city ?? null,
              location_type: l.location_type,
              normalized_location_id: l.normalized_location_id ?? null,
            })),
            workplace_types: workplaceTypes,
            employment_types: jobTypes,
            experience_level: prefs?.experience_level ?? "open",
          }),
        },
      );
      setData(completed);
      navigate(sanitizeCustomerRedirect(searchParams.get("next"), "/home"), {
        replace: true,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const roleSuggestions: Suggestion[] = roleOptions.map((r) => ({
    key: `norm:${r.id}`,
    label: r.name,
  }));
  const trimmedRole = roleQuery.trim();
  const exactRole = roleSuggestions.some(
    (s) => s.label.toLowerCase() === trimmedRole.toLowerCase(),
  );
  const locationSuggestions: Suggestion[] = locationOptions.map((l) => ({
    key: l.key,
    label: l.label,
    meta:
      l.location_type === "country"
        ? "Country"
        : l.location_type === "region"
          ? "State or region"
          : "City",
  }));

  return (
    <CustomerPageContainer className="max-w-2xl">
      {data?.profile.onboarding_status === "completed" && (
        <Alert variant="info" className="mb-4">
          <AlertTitle>You have already set this up</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>Saving here updates your job preferences.</span>
            <Button asChild size="sm" variant="outline">
              <Link to="/home">Back to jobs</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader divided className="space-y-1 pb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            What job are you looking for?
          </h1>
          <p className="text-sm text-muted-foreground">
            Three quick questions. You can change your answers any time.
          </p>
        </CardHeader>

        <CardContent className="divide-y divide-border p-0">
          <Question
            number={1}
            title="Role"
            hint="Type a job title, like Graphic Designer or Nurse."
          >
            <TypeAhead
              label="Search roles"
              placeholder="e.g. Graphic Designer"
              query={roleQuery}
              onQueryChange={setRoleQuery}
              suggestions={roleSuggestions}
              loading={rolesLoading}
              selectedKeys={new Set(roles.map((r) => r.key))}
              onPick={addRole}
              disabled={busy}
              footer={
                trimmedRole && !exactRole ? (
                  <SuggestionButton
                    onClick={() =>
                      addRole({
                        key: `custom:${trimmedRole.toLowerCase()}`,
                        label: trimmedRole,
                      })
                    }
                  >
                    <Plus className="size-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">Use “{trimmedRole}”</span>
                  </SuggestionButton>
                ) : null
              }
            />
            <ChipList
              items={roles}
              onRemove={(key) =>
                setRoles((curr) => curr.filter((r) => r.key !== key))
              }
            />
          </Question>

          <Question
            number={2}
            title="Job type"
            hint="Pick any that fit. Leave all off to see every type."
          >
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Job type"
            >
              {JOB_TYPES.map((type) => {
                const on = jobTypes.includes(type.value);
                return (
                  <ToggleChip
                    key={type.value}
                    pressed={on}
                    disabled={busy}
                    onClick={() =>
                      setJobTypes((curr) =>
                        on
                          ? curr.filter((t) => t !== type.value)
                          : [...curr, type.value],
                      )
                    }
                  >
                    {type.label}
                  </ToggleChip>
                );
              })}
            </div>
          </Question>

          <Question
            number={3}
            title="Location"
            hint="A country, state or city. Leave empty to see jobs anywhere."
          >
            <TypeAhead
              label="Search places"
              placeholder="e.g. United Kingdom or Toronto"
              query={locationQuery}
              onQueryChange={setLocationQuery}
              suggestions={locationSuggestions}
              loading={locationsLoading}
              selectedKeys={new Set(locations.map((l) => l.key))}
              onPick={addLocation}
              disabled={busy}
            />
            <ChipList
              items={locations}
              onRemove={(key) =>
                setLocations((curr) => curr.filter((l) => l.key !== key))
              }
            />
            <ToggleChip
              pressed={remoteOnly}
              disabled={busy}
              onClick={() => setRemoteOnly((v) => !v)}
            >
              Remote jobs only
            </ToggleChip>
          </Question>
        </CardContent>

        <CardFooter className="flex flex-col items-stretch gap-3 border-t border-border pt-5">
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button
            type="button"
            loading={busy}
            onClick={() => void finish()}
            className="min-h-11 w-full sm:ml-auto sm:w-auto sm:px-8"
          >
            Show my jobs
          </Button>
        </CardFooter>
      </Card>
    </CustomerPageContainer>
  );
}

function Question({
  number,
  title,
  hint,
  children,
}: {
  number: number;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-3 px-6 py-5">
      <div className="flex items-baseline gap-3">
        <span
          aria-hidden="true"
          className="text-sm font-semibold text-muted-foreground tabular-nums"
        >
          {number}
        </span>
        <div className="min-w-0">
          <h2 id={id} className="text-base font-semibold text-foreground">
            {title}
          </h2>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
      </div>
      <div className="space-y-3 sm:pl-6">{children}</div>
    </section>
  );
}

function ToggleChip({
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

function ChipList({
  items,
  onRemove,
}: {
  items: { key: string; label: string }[];
  onRemove: (key: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((item) => (
        <FilterChip
          key={item.key}
          label={item.label}
          onRemove={() => onRemove(item.key)}
        />
      ))}
    </div>
  );
}

function SuggestionButton({
  onClick,
  children,
  selected = false,
}: {
  onClick: () => void;
  children: ReactNode;
  selected?: boolean;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      // Keep focus in the input so the list does not close before the click.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
        selected && "text-muted-foreground",
      )}
    >
      {children}
    </button>
  );
}

/** A search box whose suggestions appear only while the person types. */
function TypeAhead({
  label,
  placeholder,
  query,
  onQueryChange,
  suggestions,
  loading,
  selectedKeys,
  onPick,
  disabled,
  footer,
}: {
  label: string;
  placeholder: string;
  query: string;
  onQueryChange: (value: string) => void;
  suggestions: Suggestion[];
  loading: boolean;
  selectedKeys: Set<string>;
  onPick: (option: Suggestion) => void;
  disabled?: boolean;
  footer?: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const listId = useId();
  const open = focused && query.trim().length > 0;
  // Exact names first, then names that start with what was typed, so
  // "United States" is not beaten by "United States Minor Outlying Islands".
  const typed = query.trim().toLowerCase();
  const rank = (label: string) => {
    const l = label.toLowerCase();
    return l === typed ? 0 : l.startsWith(typed) ? 1 : 2;
  };
  const shown = suggestions
    .map((option, index) => ({ option, index }))
    .sort(
      (a, b) =>
        rank(a.option.label) - rank(b.option.label) ||
        a.option.label.length - b.option.label.length ||
        a.index - b.index,
    )
    .map(({ option }) => option)
    .slice(0, 6);

  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        placeholder={placeholder}
        value={query}
        disabled={disabled}
        onChange={(event) => onQueryChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && shown[0]) {
            event.preventDefault();
            onPick(shown[0]);
          }
          if (event.key === "Escape") onQueryChange("");
        }}
        className="h-11 border-border pl-9 shadow-none"
      />
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-full z-popover mt-1 overflow-hidden rounded-lg border border-border bg-popover shadow-md"
        >
          {loading && shown.length === 0 ? (
            <p className="px-3 py-3 text-sm text-muted-foreground">
              Searching…
            </p>
          ) : shown.length === 0 && !footer ? (
            <p className="px-3 py-3 text-sm text-muted-foreground">
              No matches. Try another word.
            </p>
          ) : (
            <div className="divide-y divide-border">
              {shown.map((option) => {
                const isSelected = selectedKeys.has(option.key);
                return (
                  <SuggestionButton
                    key={option.key}
                    selected={isSelected}
                    onClick={() => onPick(option)}
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {option.label}
                    </span>
                    {option.meta && (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {option.meta}
                      </span>
                    )}
                    {isSelected && (
                      <Check
                        className="size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    )}
                  </SuggestionButton>
                );
              })}
              {footer}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
