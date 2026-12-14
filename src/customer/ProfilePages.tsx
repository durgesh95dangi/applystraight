import {
  Building2,
  CheckCircle2,
  Edit3,
  KeyRound,
  LogOut,
  MapPin,
  SlidersHorizontal,
  User,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import english from "i18n-iso-countries/langs/en.json";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ChoicePanel } from "@/components/ui/choice-card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { ConfirmationDialog } from "@/components/customer/ConfirmationDialog";
import { Avatar, StatusIndicator } from "@/components/customer/Feedback";
import {
  MultiSelect,
  PreferenceSelector,
  SearchableCombobox,
  type ComboboxOption,
} from "@/components/customer/OnboardingControls";
import {
  CustomerPageContainer,
  PageHeader,
} from "@/components/customer/PageHeader";
import { customerRequest } from "@/lib/customer/api";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";
import { useCustomerSession } from "@/lib/customer/session";
import {
  customerEmploymentLabels,
  customerEmploymentTypes,
  customerExperienceLabels,
  customerExperienceLevels,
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
import { useEffect } from "react";

const countryChoices: { code: string; name: string }[] = Object.entries(
  english.countries,
)
  .filter(([code]) => code !== "XK")
  .map(([code, names]) => ({
    code,
    name: Array.isArray(names) ? names[0] : names,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export function ProfileOverviewPage() {
  useCustomerDocumentMeta({
    title: "Profile",
    description:
      "Manage your ApplyStraight profile and job discovery preferences.",
    noindex: true,
  });

  const navigate = useNavigate();
  const { data, signOut } = useCustomerSession();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  if (!data) return null;
  const { profile, preferences } = data;
  const displayName = profile.display_name || profile.name;
  const locationText = [
    profile.current_city,
    countryChoices.find((c) => c.code === profile.current_country_code)?.name ??
      profile.current_country_code,
  ]
    .filter(Boolean)
    .join(", ");

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      navigate("/login", { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <CustomerPageContainer className="space-y-6">
      <PageHeader
        eyebrow="Customer Account"
        title={displayName}
        description={profile.email}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="min-h-11 gap-2">
              <Link to="/profile/edit">
                <Edit3 className="size-4" aria-hidden="true" />
                Edit profile
              </Link>
            </Button>
            <Button asChild className="min-h-11 gap-2">
              <Link to="/profile/preferences">
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                Edit preferences
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader divided className="flex flex-row items-center gap-3">
            <Avatar name={displayName} src={profile.avatar_url} size="lg" />
            <div className="min-w-0 space-y-1">
              <CardTitle className="text-base">{displayName}</CardTitle>
              <div className="flex flex-wrap gap-1.5">
                <StatusIndicator
                  tone={profile.email_verified ? "success" : "warning"}
                  label={
                    profile.email_verified ? "Email verified" : "Unverified"
                  }
                />
                <Badge variant="outline">
                  {customerExperienceLabels[profile.experience_level]}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 pt-4 text-sm">
            <div>
              <p className="text-label">Current job title</p>
              <p className="mt-0.5 text-foreground">
                {profile.current_job_title || "Not specified"}
              </p>
            </div>
            <div>
              <p className="text-label">Current location</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-foreground">
                <MapPin
                  className="size-3.5 text-muted-foreground"
                  aria-hidden="true"
                />
                <span>{locationText || "Not specified"}</span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="min-h-10 gap-1.5"
              >
                <Link to="/companies">
                  <Building2 className="size-4" aria-hidden="true" />
                  Companies
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="min-h-10">
                <Link to="/profile/settings">Account settings</Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-10 gap-1.5 text-destructive"
                onClick={() => setConfirmSignOut(true)}
              >
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader divided>
            <CardTitle className="text-base">
              Job discovery preferences
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-4 text-sm">
            <div>
              <p className="text-label">Preferred job roles</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {preferences.open_to_any_role ? (
                  <Badge variant="secondary">Open to any role</Badge>
                ) : preferences.roles.length ? (
                  preferences.roles.map((r) => (
                    <Badge key={r.id} variant="secondary">
                      {r.role_name ?? r.custom_role_text}
                    </Badge>
                  ))
                ) : (
                  <span className="text-muted-foreground">None selected</span>
                )}
              </div>
            </div>

            <div>
              <p className="text-label">Preferred locations</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {preferences.open_to_any_location ? (
                  <Badge variant="secondary">No geographic preference</Badge>
                ) : preferences.locations.length ? (
                  preferences.locations.map((l) => (
                    <Badge key={l.id} variant="outline">
                      {[l.city, l.state_or_region, l.country_name]
                        .filter(Boolean)
                        .join(", ") || l.country_name}
                    </Badge>
                  ))
                ) : (
                  <span className="text-muted-foreground">None selected</span>
                )}
              </div>
            </div>

            <div>
              <p className="text-label">Workplace preferences</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {preferences.workplace_types.length ? (
                  preferences.workplace_types.map((w) => (
                    <Badge key={w} variant="outline">
                      {customerWorkplaceDetails[w].label}
                    </Badge>
                  ))
                ) : (
                  <span className="text-muted-foreground">Flexible</span>
                )}
              </div>
            </div>

            <div>
              <p className="text-label">Employment preferences</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {preferences.employment_types.length ? (
                  preferences.employment_types.map((e) => (
                    <Badge key={e} variant="outline">
                      {customerEmploymentLabels[e]}
                    </Badge>
                  ))
                ) : (
                  <span className="text-muted-foreground">No preference</span>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <ConfirmationDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        title="Sign out of ApplyStraight?"
        description="You can sign back in anytime to view your saved preferences."
        confirmLabel="Sign out"
        destructive
        busy={signingOut}
        onConfirm={() => void handleSignOut()}
      />
    </CustomerPageContainer>
  );
}

export function ProfileEditPage() {
  useCustomerDocumentMeta({
    title: "Edit Profile",
    description: "Update your ApplyStraight customer profile.",
    noindex: true,
  });

  const navigate = useNavigate();
  const { data, setData } = useCustomerSession();
  const [displayName, setDisplayName] = useState(
    data?.profile.display_name || data?.profile.name || "",
  );
  const [jobTitle, setJobTitle] = useState(
    data?.profile.current_job_title || "",
  );
  const [countryCode, setCountryCode] = useState(
    data?.profile.current_country_code || "",
  );
  const [city, setCity] = useState(data?.profile.current_city || "");
  const [experience, setExperience] = useState<CustomerExperienceLevel>(
    data?.profile.experience_level ?? "open",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const res = await customerRequest<{ profile: CustomerProfile }>(
        "/api/customer/profile",
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            display_name: displayName.trim() || null,
            current_job_title: jobTitle.trim() || null,
            current_country_code: countryCode || null,
            current_city: city.trim() || null,
            experience_level: experience,
          }),
        },
      );
      if (data) {
        setData({
          profile: res.profile,
          preferences: {
            ...data.preferences,
            experience_level: res.profile.experience_level,
          },
        });
      }
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <CustomerPageContainer className="max-w-2xl space-y-6">
      <PageHeader
        eyebrow="Profile"
        title="Edit profile"
        description="Optional details to personalize your workspace."
        actions={
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/profile">Back to profile</Link>
          </Button>
        }
      />

      {saved && (
        <Alert variant="success" role="status">
          <CheckCircle2 aria-hidden="true" />
          <AlertTitle>Profile updated</AlertTitle>
          <AlertDescription>Your changes have been saved.</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={(e) => void submit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="display_name">Display name</Label>
              <Input
                id="display_name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={100}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="current_job_title">
                Current job title (optional)
              </Label>
              <Input
                id="current_job_title"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="e.g. Senior Product Designer"
                maxLength={160}
                className="h-11"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="current_country_code">
                  Current country (optional)
                </Label>
                <SelectField
                  id="current_country_code"
                  aria-label="Current country"
                  value={countryCode}
                  onValueChange={setCountryCode}
                  className="h-11"
                >
                  <SelectOption value="">Not specified</SelectOption>
                  {countryChoices.map((c) => (
                    <SelectOption key={c.code} value={c.code}>
                      {c.name}
                    </SelectOption>
                  ))}
                </SelectField>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="current_city">Current city (optional)</Label>
                <Input
                  id="current_city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  maxLength={120}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="experience_level">Experience level</Label>
              <SelectField
                id="experience_level"
                aria-label="Experience level"
                value={experience}
                onValueChange={(v) =>
                  setExperience(v as CustomerExperienceLevel)
                }
              >
                {customerExperienceLevels.map((lvl) => (
                  <SelectOption key={lvl} value={lvl}>
                    {customerExperienceLabels[lvl]}
                  </SelectOption>
                ))}
              </SelectField>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => navigate("/profile")}
                className="min-h-11"
              >
                Cancel
              </Button>
              <Button type="submit" loading={busy} className="min-h-11">
                Save changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </CustomerPageContainer>
  );
}

type RoleItem = PreferredRoleInput & { key: string; label: string };
type LocationItem = PreferredLocationInput & { key: string; label: string };

export function PreferencesEditPage() {
  useCustomerDocumentMeta({
    title: "Job Preferences",
    description: "Update your ApplyStraight job discovery preferences.",
    noindex: true,
  });

  const navigate = useNavigate();
  const { data, setData } = useCustomerSession();

  const [openToAnyRole, setOpenToAnyRole] = useState(
    data?.preferences.open_to_any_role ?? false,
  );
  const [roles, setRoles] = useState<RoleItem[]>(() =>
    (data?.preferences.roles ?? []).map((r) => ({
      key: r.normalized_role_id
        ? `norm:${r.normalized_role_id}`
        : `custom:${(r.custom_role_text ?? "").toLowerCase()}`,
      label: r.role_name ?? r.custom_role_text ?? "",
      normalized_role_id: r.normalized_role_id,
      custom_role_text: r.custom_role_text,
    })),
  );
  const [openToAnyLocation, setOpenToAnyLocation] = useState(
    data?.preferences.open_to_any_location ?? false,
  );
  const [locations, setLocations] = useState<LocationItem[]>(() =>
    (data?.preferences.locations ?? []).map((l) => ({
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
  const [workplaces, setWorkplaces] = useState<CustomerWorkplaceType[]>(
    data?.preferences.workplace_types ?? [],
  );
  const [employments, setEmployments] = useState<CustomerEmploymentType[]>(
    data?.preferences.employment_types ?? [],
  );
  const [experience, setExperience] = useState<CustomerExperienceLevel>(
    data?.preferences.experience_level ?? "open",
  );

  const [roleQuery, setRoleQuery] = useState("");
  const [roleCatalog, setRoleCatalog] = useState<CustomerRoleOption[]>([]);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationCatalog, setLocationCatalog] = useState<
    CustomerLocationOption[]
  >([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (roleQuery.trim()) params.set("q", roleQuery.trim());
    void customerRequest<{ roles: CustomerRoleOption[] }>(
      `/api/customer/taxonomy/roles?${params}`,
    )
      .then((res) => {
        if (active) setRoleCatalog(res.roles);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [roleQuery]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (locationQuery.trim()) params.set("q", locationQuery.trim());
    void customerRequest<{ locations: CustomerLocationOption[] }>(
      `/api/customer/taxonomy/locations?${params}`,
    )
      .then((res) => {
        if (active) setLocationCatalog(res.locations);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [locationQuery]);

  function toggleRole(opt: ComboboxOption) {
    setSaved(false);
    setError("");
    if (roles.some((r) => r.key === opt.key)) {
      setRoles((curr) => curr.filter((r) => r.key !== opt.key));
      return;
    }
    if (roles.length >= 10) {
      setError("You can select up to 10 target roles.");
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
    if (roles.length >= 10) {
      setError("You can select up to 10 target roles.");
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

  async function save(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    setBusy(true);
    try {
      const res = await customerRequest<{ preferences: CustomerPreferences }>(
        "/api/customer/preferences",
        {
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
        },
      );
      if (data) {
        setData({
          profile: {
            ...data.profile,
            experience_level: res.preferences.experience_level,
          },
          preferences: res.preferences,
        });
      }
      setSaved(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <CustomerPageContainer className="max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Profile"
        title="Job preferences"
        description="Update your target roles, locations, workplace styles, employment types, and experience level."
        actions={
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/profile">Back to profile</Link>
          </Button>
        }
      />

      {saved && (
        <Alert variant="success" role="status">
          <CheckCircle2 aria-hidden="true" />
          <AlertTitle>Preferences updated</AlertTitle>
          <AlertDescription>
            Your saved preferences are updated in PostgreSQL.
          </AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={(e) => void save(e)} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Target roles</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ChoicePanel>
              <Checkbox
                id="pref-any-role"
                checked={openToAnyRole}
                onCheckedChange={(checked) =>
                  setOpenToAnyRole(checked === true)
                }
              />
              <Label htmlFor="pref-any-role" className="cursor-pointer">
                Open to any role
              </Label>
            </ChoicePanel>
            <SearchableCombobox
              label="Search target job roles"
              query={roleQuery}
              onQueryChange={setRoleQuery}
              placeholder="Search standardized roles…"
              options={roleCatalog.map((r) => ({
                key: `norm:${r.id}`,
                label: r.name,
              }))}
              selectedKeys={new Set(roles.map((r) => r.key))}
              onSelect={toggleRole}
              allowCustomLabel="Add custom role"
              onAddCustom={addCustomRole}
            />
            <MultiSelect
              maxItems={10}
              selectedItems={roles}
              onRemove={(key) =>
                setRoles((curr) => curr.filter((r) => r.key !== key))
              }
              emptyMessage="No roles selected."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Preferred locations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <ChoicePanel>
              <Checkbox
                id="pref-any-location"
                checked={openToAnyLocation}
                onCheckedChange={(checked) =>
                  setOpenToAnyLocation(checked === true)
                }
              />
              <Label htmlFor="pref-any-location" className="cursor-pointer">
                No geographic preference
              </Label>
            </ChoicePanel>
            <SearchableCombobox
              label="Search locations"
              query={locationQuery}
              onQueryChange={setLocationQuery}
              placeholder="Search countries, regions, or cities…"
              options={locationCatalog.map((l) => ({
                key: l.key,
                label: l.label,
                meta: l.location_type,
              }))}
              selectedKeys={new Set(locations.map((l) => l.key))}
              onSelect={toggleLocation}
            />
            <MultiSelect
              maxItems={10}
              selectedItems={locations}
              onRemove={(key) =>
                setLocations((curr) => curr.filter((l) => l.key !== key))
              }
              emptyMessage="No preferred locations selected."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Workplace preferences</CardTitle>
          </CardHeader>
          <CardContent>
            <PreferenceSelector
              legend="Workplace preferences"
              multiple
              selected={workplaces}
              onToggle={(val) =>
                setWorkplaces((curr) =>
                  val === "flexible"
                    ? curr.includes("flexible")
                      ? []
                      : ["flexible"]
                    : curr.includes(val)
                      ? curr.filter((x) => x !== val)
                      : [...curr.filter((x) => x !== "flexible"), val],
                )
              }
              options={customerWorkplaceTypes.map((value) => ({
                value,
                label: customerWorkplaceDetails[value].label,
                description: customerWorkplaceDetails[value].description,
              }))}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Employment &amp; experience
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <PreferenceSelector
              legend="Employment preferences"
              multiple
              selected={employments}
              onToggle={(val) =>
                setEmployments((curr) =>
                  val === "no_preference"
                    ? curr.includes("no_preference")
                      ? []
                      : ["no_preference"]
                    : curr.includes(val)
                      ? curr.filter((x) => x !== val)
                      : [...curr.filter((x) => x !== "no_preference"), val],
                )
              }
              options={customerEmploymentTypes.map((value) => ({
                value,
                label: customerEmploymentLabels[value],
              }))}
            />
            <div className="space-y-1.5">
              <Label htmlFor="pref-experience">Experience level</Label>
              <SelectField
                id="pref-experience"
                aria-label="Experience level"
                value={experience}
                onValueChange={(val) =>
                  setExperience(val as CustomerExperienceLevel)
                }
              >
                {customerExperienceLevels.map((lvl) => (
                  <SelectOption key={lvl} value={lvl}>
                    {customerExperienceLabels[lvl]}
                  </SelectOption>
                ))}
              </SelectField>
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap justify-end gap-2.5">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => navigate("/profile")}
            className="min-h-11"
          >
            Cancel
          </Button>
          <Button type="submit" loading={busy} className="min-h-11">
            Save preferences
          </Button>
        </div>
      </form>
    </CustomerPageContainer>
  );
}

export function AccountSettingsPage() {
  useCustomerDocumentMeta({
    title: "Account Settings",
    description: "Manage security, password, and account settings.",
    noindex: true,
  });

  const navigate = useNavigate();
  const { data, signOut } = useCustomerSession();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  // null until known; false for code/Google accounts with no password yet.
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [deletionNotice, setDeletionNotice] = useState(
    "Self-service account deletion awaits formal retention-policy approval in a future milestone. Signing out immediately closes your active session.",
  );

  useEffect(() => {
    let active = true;
    void customerRequest<{
      account_deletion_supported: boolean;
      account_deletion_reason: string;
    }>("/api/customer/account")
      .then((res) => {
        if (active && res.account_deletion_reason) {
          setDeletionNotice(res.account_deletion_reason);
        }
      })
      .catch(() => {});
    void customerRequest<{ has_password: boolean }>("/api/customer/password")
      .then((res) => {
        if (active) setHasPassword(res.has_password);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!data) return null;

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await signOut();
      navigate("/login", { replace: true });
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <CustomerPageContainer className="max-w-2xl space-y-6">
      <PageHeader
        eyebrow="Profile"
        title="Account settings"
        description="Manage authentication, verification status, and session access."
        actions={
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/profile">Back to profile</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader divided>
          <CardTitle className="flex items-center gap-2 text-base">
            <User className="size-4" aria-hidden="true" />
            Account information
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-label">Email address</p>
              <p className="mt-0.5 font-medium text-foreground">
                {data.profile.email}
              </p>
            </div>
            <StatusIndicator
              tone={data.profile.email_verified ? "success" : "warning"}
              label={
                data.profile.email_verified ? "Email verified" : "Unverified"
              }
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div>
              <p className="font-medium text-foreground">Password</p>
              <p className="text-caption">
                {hasPassword === false
                  ? "Set a password to sign in without waiting for a code."
                  : "Update your account password securely."}
              </p>
            </div>
            <Button asChild variant="outline" className="min-h-11 gap-2">
              {hasPassword === false ? (
                <Link to="/set-password?next=%2Fprofile%2Fsettings">
                  <KeyRound className="size-4" aria-hidden="true" />
                  Set password
                </Link>
              ) : (
                <Link to="/account/change-password?next=%2Fprofile%2Fsettings">
                  <KeyRound className="size-4" aria-hidden="true" />
                  Change password
                </Link>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader divided>
          <CardTitle className="text-base">
            Sessions &amp; account lifecycle
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium text-foreground">Sign out</p>
              <p className="text-caption">
                End your current browser session securely.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmSignOut(true)}
              className="min-h-11 gap-2 text-destructive"
            >
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </Button>
          </div>
          <Alert variant="info">
            <AlertTitle>Self-service account deletion</AlertTitle>
            <AlertDescription>{deletionNotice}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>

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
