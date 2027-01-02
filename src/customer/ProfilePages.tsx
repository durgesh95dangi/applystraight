import {
  BackIcon,
  DeleteIcon,
  MailIcon,
  PasswordIcon,
  SignOutIcon,
  SuccessIcon,
} from "@/components/ui/icons";
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ChoicePanel } from "@/components/ui/choice-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmationDialog } from "@/components/customer/ConfirmationDialog";
import { Avatar, StatusIndicator } from "@/components/customer/Feedback";
import {
  MultiSelect,
  PreferenceSelector,
  SearchableCombobox,
  type ComboboxOption,
} from "@/components/customer/OnboardingControls";
import { CustomerPageContainer } from "@/components/customer/PageHeader";
import { PlanCard } from "@/components/customer/PlanCard";
import { customerRequest } from "@/lib/customer/api";
import { filterRoles, loadRoleCatalog } from "@/lib/customer/role-catalog";
import {
  isSearchReady,
  LIVE_SEARCH_DELAY_MS,
  normalizeSearchText,
} from "@/lib/live-search";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { useCustomerSession } from "@/lib/customer/session";
import {
  experienceBandFromLevel,
  EXPERIENCE_OPTIONS,
  experienceLevelFromBand,
} from "@/lib/customer/experience";
import { BUSINESS } from "./LegalPages";
import {
  customerEmploymentLabels,
  customerEmploymentTypes,
  customerWorkplaceDetails,
  customerWorkplaceTypes,
  type CustomerEmploymentType,
  type CustomerExperienceLevel,
  type CustomerLocationOption,
  type CustomerPreferences,
  type CustomerProfile,
  type CustomerRoleOption,
  type CustomerWorkplaceType,
  type PreferredLocationInput,
  type PreferredRoleInput,
} from "../shared/customer";

const MAX_ROLES = 10;

function preferredLocationLabel(l: {
  city?: string | null;
  state_or_region?: string | null;
  country_name: string;
}): string {
  return (
    [l.city, l.state_or_region, l.country_name].filter(Boolean).join(", ") ||
    l.country_name
  );
}

function monthYear(iso: string | null | undefined): string {
  if (!iso) return "not available";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "not available";
  return date.toLocaleDateString(undefined, {
    month: "short",
    year: "numeric",
  });
}

function SectionCardHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <CardHeader
      divided
      className="flex flex-row items-start justify-between gap-3"
    >
      <div className="min-w-0 space-y-1">
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </div>
      {action}
    </CardHeader>
  );
}

type PrefPanel =
  "roles" | "locations" | "workplace" | "experience" | "employment";

/** Durga (16 Dec): a preference can be switched but never emptied. */
const KEEP_ONE: Record<PrefPanel, string> = {
  roles: "Keep at least one role. Add another role to switch.",
  locations:
    "Keep at least one location, or tick No location preference. Add another to switch.",
  workplace: "Keep at least one workplace. Pick another to switch.",
  experience: "",
  employment: "Keep at least one job type. Pick another to switch.",
};

const PANEL_TEXT: Record<PrefPanel, { title: string; description: string }> = {
  roles: {
    title: "Target roles",
    description: "We show jobs with these titles.",
  },
  locations: {
    title: "Preferred locations",
    description:
      "Your country and city first. Remote jobs are shown when they are open to your country; hybrid and office jobs when they are in your city.",
  },
  workplace: {
    title: "Workplace",
    description: "Where you want to work from. Pick one or more.",
  },
  experience: {
    title: "Experience",
    description: "We leave out jobs that clearly aren’t your level.",
  },
  employment: {
    title: "Job type",
    description: "Pick every type you would take.",
  },
};

/** One preference with only its chosen options and its own Edit button. */
function SummaryRow({
  title,
  labels,
  onEdit,
}: {
  title: string;
  labels: string[];
  onEdit: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-4">
      <div className="min-w-0 space-y-1.5">
        <p className="text-label">{title}</p>
        {labels.length ? (
          <div className="flex flex-wrap gap-1.5">
            {labels.map((label) => (
              <Badge key={label} variant="secondary">
                {label}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Not set</p>
        )}
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onEdit}
        aria-label={`Edit ${title.toLowerCase()}`}
      >
        Edit
      </Button>
    </div>
  );
}

type RoleItem = PreferredRoleInput & { key: string; label: string };
type LocationItem = PreferredLocationInput & { key: string; label: string };

function toRoleItems(prefs: CustomerPreferences | undefined): RoleItem[] {
  return (prefs?.roles ?? []).map((r) => ({
    key: r.normalized_role_id
      ? `norm:${r.normalized_role_id}`
      : `custom:${(r.custom_role_text ?? "").toLowerCase()}`,
    label: r.role_name ?? r.custom_role_text ?? "",
    normalized_role_id: r.normalized_role_id,
    custom_role_text: r.custom_role_text,
  }));
}

function toLocationItems(
  prefs: CustomerPreferences | undefined,
): LocationItem[] {
  return (prefs?.locations ?? []).map((l) => ({
    key: [
      l.location_type,
      l.country_code,
      l.state_or_region ?? "",
      l.city ?? "",
    ].join("|"),
    label: preferredLocationLabel(l),
    country_code: l.country_code,
    country_name: l.country_name,
    state_or_region: l.state_or_region,
    city: l.city,
    location_type: l.location_type,
    normalized_location_id: l.normalized_location_id,
  }));
}

/**
 * The whole profile on one page, one card per section. The old section
 * addresses still work and scroll to their card.
 */
export function ProfilePage() {
  useCustomerDocumentMeta({
    title: "Profile",
    description:
      "Manage your ApplyStraight profile, job preferences and account.",
    noindex: true,
  });

  const { data, setData, signOut } = useCustomerSession();
  const { hash } = useLocation();

  const [displayName, setDisplayName] = useState(
    data?.profile.display_name || data?.profile.name || "",
  );
  const [openToAnyRole, setOpenToAnyRole] = useState(
    data?.preferences.open_to_any_role ?? false,
  );
  const [roles, setRoles] = useState<RoleItem[]>(() =>
    toRoleItems(data?.preferences),
  );
  const [openToAnyLocation, setOpenToAnyLocation] = useState(
    data?.preferences.open_to_any_location ?? false,
  );
  const [locations, setLocations] = useState<LocationItem[]>(() =>
    toLocationItems(data?.preferences),
  );
  const [workplaces, setWorkplaces] = useState<CustomerWorkplaceType[]>(
    data?.preferences.workplace_types ?? [],
  );
  const [employments, setEmployments] = useState<CustomerEmploymentType[]>(
    data?.preferences.employment_types ?? [],
  );
  const [experience, setExperience] = useState<CustomerExperienceLevel>(
    data?.preferences.experience_level ?? "open",
  );
  // Job preferences show only the chosen options; each Edit opens that one
  // preference in a side panel.
  const [panel, setPanel] = useState<PrefPanel | null>(null);

  const [roleQuery, setRoleQuery] = useState("");
  const [allRoles, setAllRoles] = useState<CustomerRoleOption[] | null>(null);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationCatalog, setLocationCatalog] = useState<
    CustomerLocationOption[]
  >([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  // Live search: every role is loaded once and filtered as people type.
  useEffect(() => {
    if (panel !== "roles" || allRoles) return;
    let active = true;
    loadRoleCatalog()
      .then((roles) => {
        if (active) setAllRoles(roles);
      })
      .catch(() => {
        if (active) setAllRoles([]);
      });
    return () => {
      active = false;
    };
  }, [panel, allRoles]);
  const roleCatalog = useMemo(
    () => filterRoles(allRoles ?? [], roleQuery),
    [allRoles, roleQuery],
  );

  // Places come from the server: wait for a pause in typing and 2+
  // characters, and cancel a request that a newer one replaces.
  const locationTerm = normalizeSearchText(locationQuery);
  useEffect(() => {
    if (panel !== "locations") return;
    if (!isSearchReady(locationTerm)) return;
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (locationTerm) params.set("q", locationTerm);
    const timer = window.setTimeout(
      () => {
        void customerRequest<{ locations: CustomerLocationOption[] }>(
          `/api/customer/taxonomy/locations?${params}`,
          { signal: controller.signal },
        )
          .then((res) => {
            if (!controller.signal.aborted) setLocationCatalog(res.locations);
          })
          .catch(() => {});
      },
      locationTerm ? LIVE_SEARCH_DELAY_MS : 0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [panel, locationTerm]);

  function toggleRole(opt: ComboboxOption) {
    setSaved(false);
    setError("");
    if (roles.some((r) => r.key === opt.key)) {
      // Switch, never empty: the last role stays until another is picked.
      if (roles.length === 1 && !openToAnyRole) {
        setError(KEEP_ONE.roles);
        return;
      }
      setRoles((curr) => curr.filter((r) => r.key !== opt.key));
      return;
    }
    if (roles.length >= MAX_ROLES) {
      setError(`You can select up to ${MAX_ROLES} target roles.`);
      return;
    }
    setOpenToAnyRole(false);
    setRoles((curr) => [
      ...curr,
      {
        key: opt.key,
        label: opt.label,
        normalized_role_id: opt.key.replace(/^norm:/, ""),
        custom_role_text: null,
      },
    ]);
  }

  function addCustomRole(customText: string) {
    setSaved(false);
    setError("");
    const key = `custom:${customText.toLowerCase()}`;
    if (roles.some((r) => r.key === key)) return;
    if (roles.length >= MAX_ROLES) {
      setError(`You can select up to ${MAX_ROLES} target roles.`);
      return;
    }
    setOpenToAnyRole(false);
    setRoles((curr) => [
      ...curr,
      {
        key,
        label: `${customText} (Custom)`,
        normalized_role_id: null,
        custom_role_text: customText,
      },
    ]);
  }

  function toggleLocation(opt: ComboboxOption) {
    setSaved(false);
    setError("");
    if (locations.some((l) => l.key === opt.key)) {
      if (locations.length === 1 && !openToAnyLocation) {
        setError(KEEP_ONE.locations);
        return;
      }
      setLocations((curr) => curr.filter((l) => l.key !== opt.key));
      return;
    }
    if (locations.length >= 10) {
      setError("You can select up to 10 preferred locations.");
      return;
    }
    const found = locationCatalog.find((l) => l.key === opt.key);
    if (!found) return;
    setOpenToAnyLocation(false);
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
  }

  const currentSnapshot = JSON.stringify({
    openToAnyRole,
    roles: roles.map((r) => r.key),
    openToAnyLocation,
    locations: locations.map((l) => l.key),
    workplaces: [...workplaces].sort(),
    employments: [...employments].sort(),
    experience,
  });
  const [savedSnapshot, setSavedSnapshot] = useState(currentSnapshot);
  const prefsDirty = currentSnapshot !== savedSnapshot;

  const aboutSnapshot = JSON.stringify([displayName.trim()]);
  const [savedAbout, setSavedAbout] = useState(aboutSnapshot);
  const aboutDirty = aboutSnapshot !== savedAbout;
  const dirty = prefsDirty || aboutDirty;

  // Discard edits: go back to what is saved on the account.
  // Close the side panel and drop its unsaved edits.
  function closePanel() {
    discardPrefs();
    setError("");
    setRoleQuery("");
    setLocationQuery("");
    setPanel(null);
  }

  function discardPrefs() {
    const prefs = data?.preferences;
    setOpenToAnyRole(prefs?.open_to_any_role ?? false);
    setRoles(toRoleItems(prefs));
    setOpenToAnyLocation(prefs?.open_to_any_location ?? false);
    setLocations(toLocationItems(prefs));
    setWorkplaces(prefs?.workplace_types ?? []);
    setEmployments(prefs?.employment_types ?? []);
    setExperience(prefs?.experience_level ?? "open");
  }

  function discardChanges() {
    discardPrefs();
    setDisplayName(data?.profile.display_name || data?.profile.name || "");
    setPanel(null);
    setError("");
  }

  function save(e: FormEvent) {
    e.preventDefault();
    void persist();
  }

  async function persist(): Promise<boolean> {
    if (!data) return false;
    setError("");
    setSaved(false);
    setBusy(true);
    try {
      let profile = data.profile;
      let preferences = data.preferences;
      if (aboutDirty) {
        const res = await customerRequest<{ profile: CustomerProfile }>(
          "/api/customer/profile",
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              display_name: displayName.trim() || null,
            }),
          },
        );
        profile = res.profile;
      }
      if (prefsDirty) {
        const res = await customerRequest<{
          preferences: CustomerPreferences;
        }>("/api/customer/preferences", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            open_to_any_role: openToAnyRole,
            roles: roles.map((r) => ({
              normalized_role_id: r.normalized_role_id ?? null,
              custom_role_text: r.custom_role_text ?? null,
            })),
            open_to_any_location: openToAnyLocation,
            locations: locations.map((l) => ({
              country_code: l.country_code,
              country_name: l.country_name,
              state_or_region: l.state_or_region ?? null,
              city: l.city ?? null,
              location_type: l.location_type,
              normalized_location_id: l.normalized_location_id ?? null,
            })),
            workplace_types: workplaces,
            employment_types: employments,
            experience_level: experience,
          }),
        });
        preferences = res.preferences;
      }
      setData({ profile, preferences });
      setSavedSnapshot(currentSnapshot);
      setSavedAbout(aboutSnapshot);
      setSaved(true);
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  // null until known; false for code/Google accounts with no password yet.
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [google, setGoogle] = useState(false);

  useEffect(() => {
    let active = true;
    void customerRequest<{ has_password: boolean; google: boolean }>(
      "/api/customer/password",
    )
      .then((res) => {
        if (!active) return;
        setHasPassword(res.has_password);
        setGoogle(res.google);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Old links (/profile/preferences, /profile/settings…) land on a section.
  useEffect(() => {
    if (!hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [hash]);

  if (!data) return null;
  const profileName = data.profile.display_name || data.profile.name;

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      // signOut() moves to the home page itself.
    } finally {
      setSigningOut(false);
    }
  }

  async function handleDeleteAccount() {
    setDeleting(true);
    setDeleteError(null);
    try {
      await customerRequest<{ closed: boolean }>(
        "/api/customer/account/deactivate",
        { method: "POST" },
      );
      // Every session was ended on the server; reload on the home page.
      window.location.assign("/");
    } catch (err) {
      setDeleteError((err as Error).message);
      setDeleting(false);
    }
  }

  const iconBox =
    "flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-foreground";

  return (
    <CustomerPageContainer className="max-w-3xl space-y-6">
      <header className="flex min-w-0 items-center gap-3 sm:gap-4">
        <Button
          asChild
          variant="outline"
          size="icon"
          className="size-11 shrink-0 rounded-md"
        >
          <Link to="/explore" aria-label="Back to jobs">
            <BackIcon />
          </Link>
        </Button>
        <Avatar name={profileName} src={data.profile.avatar_url} size="lg" />
        <h1 className="min-w-0 page-title break-words" data-private>
          {profileName}
        </h1>
      </header>

      {error && !panel && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={(e) => void save(e)} className="space-y-6">
        <Card id="account" className="scroll-mt-24">
          <SectionCardHeader
            title="Account"
            description={`Your name and how you sign in. Member since ${monthYear(data.profile.created_at)}.`}
          />
          <CardContent className="divide-y divide-border">
            <div id="about" className="scroll-mt-24 pb-4">
              <div className="space-y-1.5">
                <Label htmlFor="display_name">Display name</Label>
                <Input
                  id="display_name"
                  value={displayName}
                  onChange={(e) => {
                    setDisplayName(e.target.value);
                    setSaved(false);
                  }}
                  maxLength={100}
                  className="h-11"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className={iconBox}>
                  <MailIcon />
                </span>
                <div className="min-w-0">
                  <p className="text-caption">Email</p>
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                    <span className="break-all" data-private>
                      {data.profile.email}
                    </span>
                    <StatusIndicator
                      tone={data.profile.email_verified ? "success" : "warning"}
                      label={
                        data.profile.email_verified ? "Verified" : "Unverified"
                      }
                    />
                  </p>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className={iconBox}>
                  <PasswordIcon />
                </span>
                <div className="min-w-0">
                  <p className="text-caption">Sign-in method</p>
                  <p className="text-sm font-medium text-foreground">
                    {hasPassword === null
                      ? "Checking…"
                      : [
                          ...(google ? ["Google"] : []),
                          ...(hasPassword ? ["Password"] : []),
                          "Email code",
                        ].join(", ")}
                  </p>
                  {hasPassword === false && (
                    <p className="text-caption">
                      You have no password yet. Create one to sign in without
                      waiting for a code.
                    </p>
                  )}
                </div>
              </div>
              {hasPassword !== null && (
                <Button asChild variant="outline" className="min-h-11 gap-2">
                  {hasPassword ? (
                    <Link to="/account/change-password?next=%2Fprofile%2Fsettings">
                      Change password
                    </Link>
                  ) : (
                    <Link to="/set-password?next=%2Fprofile%2Fsettings">
                      Create password
                    </Link>
                  )}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        <section
          id="preferences"
          aria-labelledby="preferences-title"
          className="scroll-mt-24 space-y-3"
        >
          <div className="space-y-1">
            <h2
              id="preferences-title"
              className="text-h4 font-semibold text-foreground"
            >
              Job preferences
            </h2>
            <p className="text-sm text-muted-foreground">
              The jobs we show you.
            </p>
          </div>
          <Card>
            <CardContent className="divide-y divide-border py-0">
              <SummaryRow
                title="Roles"
                labels={[
                  ...(openToAnyRole ? ["Open to any role"] : []),
                  ...roles.map((r) => r.label),
                ]}
                onEdit={() => setPanel("roles")}
              />
              <SummaryRow
                title="Locations"
                labels={[
                  ...(openToAnyLocation ? ["No location preference"] : []),
                  ...locations.map((l) => l.label),
                ]}
                onEdit={() => setPanel("locations")}
              />
              <SummaryRow
                title="Workplace"
                labels={workplaces.map(
                  (w) => customerWorkplaceDetails[w]?.label ?? w,
                )}
                onEdit={() => setPanel("workplace")}
              />
              <SummaryRow
                title="Experience"
                labels={[
                  EXPERIENCE_OPTIONS.find(
                    (option) =>
                      option.value === experienceBandFromLevel(experience),
                  )?.label ?? "Any level",
                ]}
                onEdit={() => setPanel("experience")}
              />
              <SummaryRow
                title="Job type"
                labels={employments.map(
                  (e) => customerEmploymentLabels[e] ?? e,
                )}
                onEdit={() => setPanel("employment")}
              />
            </CardContent>
          </Card>
        </section>

        {(aboutDirty || saved) && (
          <div className="sticky bottom-0 z-content -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background px-4 py-3 sm:-mx-6 sm:px-6">
            <p
              className="flex items-center gap-2 text-sm text-muted-foreground"
              aria-live="polite"
            >
              {dirty ? (
                <>
                  <span
                    className="size-2 rounded-full bg-warning"
                    aria-hidden="true"
                  />
                  You have unsaved changes
                </>
              ) : saved ? (
                <>
                  <SuccessIcon className="text-success" />
                  Changes saved
                </>
              ) : null}
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={busy || !dirty}
                onClick={discardChanges}
                className="min-h-11"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                loading={busy}
                disabled={!dirty}
                className="min-h-11"
              >
                Save changes
              </Button>
            </div>
          </div>
        )}
      </form>

      <Sheet
        open={panel !== null}
        onOpenChange={(open) => {
          if (!open) closePanel();
        }}
      >
        <SheetContent
          side="right"
          className="w-full gap-0 p-0 sm:max-w-md"
          // A stray click outside must not throw away unsaved picks.
          onInteractOutside={(event) => {
            if (prefsDirty) event.preventDefault();
          }}
        >
          <SheetHeader className="border-b border-border px-5 py-4">
            <SheetTitle>{panel ? PANEL_TEXT[panel].title : ""}</SheetTitle>
            <SheetDescription>
              {panel ? PANEL_TEXT[panel].description : ""}
              {panel === "roles" && ` ${roles.length} of ${MAX_ROLES} chosen.`}
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            {panel === "roles" && (
              <>
                <div className="space-y-2">
                  <p className="text-label">Selected</p>
                  <MultiSelect
                    selectedItems={roles}
                    minItems={openToAnyRole ? 0 : 1}
                    minItemsHint={KEEP_ONE.roles}
                    onRemove={(key) =>
                      setRoles((curr) => curr.filter((r) => r.key !== key))
                    }
                    emptyMessage="No roles selected."
                  />
                </div>
                <SearchableCombobox
                  label="Search target job roles"
                  query={roleQuery}
                  onQueryChange={setRoleQuery}
                  placeholder="Search roles"
                  options={roleCatalog.map((r) => ({
                    key: `norm:${r.id}`,
                    label: r.name,
                  }))}
                  selectedKeys={new Set(roles.map((r) => r.key))}
                  onSelect={toggleRole}
                  loading={allRoles === null}
                  allowCustomLabel="Add custom role"
                  onAddCustom={addCustomRole}
                  aside={
                    <ChoicePanel className="py-2.5">
                      <Checkbox
                        id="pref-any-role"
                        checked={openToAnyRole}
                        onCheckedChange={(checked) => {
                          setError("");
                          if (checked !== true && roles.length === 0) {
                            setError(KEEP_ONE.roles);
                            return;
                          }
                          setOpenToAnyRole(checked === true);
                        }}
                      />
                      <Label htmlFor="pref-any-role" className="cursor-pointer">
                        Open to any role
                      </Label>
                    </ChoicePanel>
                  }
                />
              </>
            )}
            {panel === "locations" && (
              <>
                <div className="space-y-2">
                  <p className="text-label">Selected</p>
                  <MultiSelect
                    selectedItems={locations}
                    minItems={openToAnyLocation ? 0 : 1}
                    minItemsHint={KEEP_ONE.locations}
                    onRemove={(key) =>
                      setLocations((curr) => curr.filter((l) => l.key !== key))
                    }
                    emptyMessage="No preferred locations selected."
                  />
                </div>
                <SearchableCombobox
                  label="Search locations"
                  query={locationQuery}
                  onQueryChange={setLocationQuery}
                  placeholder="Search places"
                  options={locationCatalog.map((l) => ({
                    key: l.key,
                    label: l.label,
                    meta: l.location_type,
                  }))}
                  selectedKeys={new Set(locations.map((l) => l.key))}
                  onSelect={toggleLocation}
                  aside={
                    <ChoicePanel className="py-2.5">
                      <Checkbox
                        id="pref-any-location"
                        checked={openToAnyLocation}
                        onCheckedChange={(checked) => {
                          setError("");
                          if (checked !== true && locations.length === 0) {
                            setError(KEEP_ONE.locations);
                            return;
                          }
                          setOpenToAnyLocation(checked === true);
                        }}
                      />
                      <Label
                        htmlFor="pref-any-location"
                        className="cursor-pointer"
                      >
                        No location preference
                      </Label>
                    </ChoicePanel>
                  }
                />
              </>
            )}
            {panel === "workplace" && (
              <>
                <PreferenceSelector
                  legend="Workplace preferences"
                  multiple
                  selected={workplaces}
                  onToggle={(val) => {
                    const next =
                      val === "flexible"
                        ? workplaces.includes("flexible")
                          ? []
                          : (["flexible"] as CustomerWorkplaceType[])
                        : workplaces.includes(val)
                          ? workplaces.filter((x) => x !== val)
                          : [
                              ...workplaces.filter((x) => x !== "flexible"),
                              val,
                            ];
                    // Switch, never empty: the last choice stays selected.
                    if (next.length === 0 && workplaces.length > 0) {
                      setError(KEEP_ONE.workplace);
                      return;
                    }
                    setError("");
                    setWorkplaces(next);
                  }}
                  options={customerWorkplaceTypes.map((value) => ({
                    value,
                    label: customerWorkplaceDetails[value].label,
                    description: customerWorkplaceDetails[value].description,
                  }))}
                />
              </>
            )}
            {panel === "experience" && (
              <PreferenceSelector
                legend="Experience"
                multiple={false}
                selected={[experienceBandFromLevel(experience) ?? "open"]}
                onToggle={(value) =>
                  setExperience(
                    value === "open" ? "open" : experienceLevelFromBand(value),
                  )
                }
                options={[
                  ...EXPERIENCE_OPTIONS,
                  {
                    value: "open" as const,
                    label: "Any level",
                    description: "Show jobs of every level.",
                  },
                ]}
              />
            )}
            {panel === "employment" && (
              <>
                <PreferenceSelector
                  legend="Employment preferences"
                  multiple
                  selected={employments}
                  onToggle={(val) => {
                    const next =
                      val === "no_preference"
                        ? employments.includes("no_preference")
                          ? []
                          : (["no_preference"] as CustomerEmploymentType[])
                        : employments.includes(val)
                          ? employments.filter((x) => x !== val)
                          : [
                              ...employments.filter(
                                (x) => x !== "no_preference",
                              ),
                              val,
                            ];
                    if (next.length === 0 && employments.length > 0) {
                      setError(KEEP_ONE.employment);
                      return;
                    }
                    setError("");
                    setEmployments(next);
                  }}
                  options={customerEmploymentTypes.map((value) => ({
                    value,
                    label: customerEmploymentLabels[value],
                  }))}
                />
              </>
            )}
          </div>
          <SheetFooter className="flex-row gap-3 border-t border-border px-5 py-3">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 flex-1"
              disabled={busy}
              onClick={closePanel}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="min-h-11 flex-1"
              loading={busy}
              disabled={!prefsDirty}
              onClick={() => {
                void persist().then((ok) => {
                  if (ok) setPanel(null);
                });
              }}
            >
              Save
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <PlanCard />

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-semibold text-foreground">Sign out</p>
            <p className="text-caption">
              Sign out of ApplyStraight on this device.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmSignOut(true)}
            className="min-h-11 gap-2"
          >
            <SignOutIcon />
            Sign out
          </Button>
        </CardContent>
      </Card>

      {/* Dec 16: self-service Delete account, deactivate only (Durga's
          no-delete rule). The account is closed and signed out; data stays
          and support can reopen it. */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-60">
            <p className="text-base font-semibold text-destructive">
              Delete account
            </p>
            <p className="text-caption">
              Closes your account and signs you out on every device. To reopen
              it later,{" "}
              <a
                className="underline underline-offset-2"
                href={`mailto:${BUSINESS.contactEmail}?subject=${encodeURIComponent("Reopen my ApplyStraight account")}`}
              >
                contact support
              </a>
              .
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmDelete(true)}
            className="gap-2 border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground"
          >
            <DeleteIcon />
            Delete account
          </Button>
        </CardContent>
      </Card>

      <ConfirmationDialog
        open={confirmDelete}
        onOpenChange={(open) => {
          setConfirmDelete(open);
          if (!open) setDeleteError(null);
        }}
        title="Delete your account?"
        description={
          deleteError ??
          "You'll be signed out on every device and won't be able to sign in with this email. Contact support if you want it reopened."
        }
        confirmLabel="Delete account"
        destructive
        busy={deleting}
        onConfirm={() => void handleDeleteAccount()}
      />

      <ConfirmationDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        title="Sign out now?"
        description="Your active ApplyStraight session will be revoked on this browser."
        confirmLabel="Sign out"
        destructive
        busy={signingOut}
        onConfirm={() => void handleSignOut()}
      />
    </CustomerPageContainer>
  );
}

export const ProfileOverviewPage = ProfilePage;

/** Old section addresses: open the one profile page at that section. */
export function ProfileEditPage() {
  return <Navigate to="/profile#about" replace />;
}

export function PreferencesEditPage() {
  return <Navigate to="/profile#preferences" replace />;
}

export function AccountSettingsPage() {
  return <Navigate to="/profile#account" replace />;
}
