import { useDebouncedSearchTerm } from "@/lib/live-search";
import { useMemo, useState, type DragEvent, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { GripVertical, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SelectField, SelectOption } from "@/components/ui/select-field";
import { companyRequest, useCompanyResource } from "../companies/api";
import type {
  IntelligenceConfig,
  IntelligenceRow,
} from "../../shared/intelligence";

/*
 * Visual role builder for Job Intelligence → Roles.
 *
 * Built only on the existing collection API (/api/admin/intelligence/roles,
 * /aliases, /role_skills), so every change keeps the admin check, the
 * configuration version check and the audit log those endpoints already do.
 * No new tables or endpoints.
 *
 * Drag a job title or a skill from the right onto the role in the middle
 * (or press its + button). Drag a title already under the role onto another
 * role in the left list to move it there.
 */

const base = "/api/admin/intelligence";
type Row = IntelligenceRow & Record<string, any>;
type Dragged =
  | { type: "title"; title: string }
  | { type: "alias"; id: string; title: string }
  | { type: "skill"; id: string };
const DRAG_TYPE = "application/x-applystraight-role-builder";
const indicators = ["core", "supporting", "negative"] as const;
const indicatorLabel: Record<string, string> = {
  core: "Core",
  supporting: "Supporting",
  negative: "Rules it out",
};

function send<T>(path: string, data: unknown, method = "POST") {
  return companyRequest<T>(base + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}
function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
const same = (a: unknown, b: unknown) =>
  String(a ?? "")
    .trim()
    .toLowerCase() ===
  String(b ?? "")
    .trim()
    .toLowerCase();

function startDrag(event: DragEvent, item: Dragged) {
  event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(item));
  event.dataTransfer.setData("text/plain", "title" in item ? item.title : "");
  event.dataTransfer.effectAllowed = "copyMove";
}
function readDrag(event: DragEvent): Dragged | null {
  try {
    return JSON.parse(event.dataTransfer.getData(DRAG_TYPE)) as Dragged;
  } catch {
    return null;
  }
}

export function RoleBuilder({
  config,
  changed,
}: {
  config: IntelligenceConfig;
  changed: () => void;
}) {
  const roles = config.roles as Row[];
  const [selectedId, setSelectedId] = useState<string>(() =>
    String(roles.find((r) => r.is_enabled)?.id ?? roles[0]?.id ?? ""),
  );
  const [roleQuery, setRoleQuery] = useState("");
  const [onlyOn, setOnlyOn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [over, setOver] = useState<string | null>(null);

  const role = roles.find((r) => r.id === selectedId) ?? null;
  const aliasesByRole = useMemo(() => {
    const map = new Map<string, Row[]>();
    for (const a of config.aliases as Row[])
      map.set(String(a.role_id), [...(map.get(String(a.role_id)) ?? []), a]);
    return map;
  }, [config.aliases]);
  const skillsByRole = useMemo(() => {
    const map = new Map<string, Row[]>();
    for (const s of config.role_skills as Row[])
      map.set(String(s.role_id), [...(map.get(String(s.role_id)) ?? []), s]);
    return map;
  }, [config.role_skills]);
  const skillName = useMemo(
    () => new Map((config.skills as Row[]).map((s) => [s.id, s.name])),
    [config.skills],
  );
  const categoryName = useMemo(
    () => new Map((config.categories as Row[]).map((c) => [c.id, c.name])),
    [config.categories],
  );

  const visibleRoles = roles
    .filter((r) => !onlyOn || r.is_enabled)
    .filter(
      (r) =>
        !roleQuery.trim() ||
        String(r.name).toLowerCase().includes(roleQuery.trim().toLowerCase()),
    )
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage(undefined);
    try {
      await action();
      setMessage({ text: done });
      changed();
    } catch (error) {
      setMessage({ text: (error as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  const version = () => ({ expected_version: config.version });

  function addTitle(roleId: string, title: string) {
    const clean = title.trim();
    if (!clean) return;
    const target = roles.find((r) => r.id === roleId);
    const existing = (config.aliases as Row[]).find((a) =>
      same(a.title, clean),
    );
    if (existing && existing.role_id === roleId) {
      setMessage({ text: `“${clean}” is already under ${target?.name}.` });
      return;
    }
    if (existing) {
      const owner = roles.find((r) => r.id === existing.role_id);
      setMessage({
        text: `“${clean}” is already under ${owner?.name ?? existing.role_id}. Drag it from there onto ${target?.name} to move it.`,
        error: true,
      });
      return;
    }
    void run(
      () =>
        send("/aliases", {
          role_id: roleId,
          title: clean,
          match_type: "normalized",
          is_enabled: true,
          ...version(),
        }),
      `Added “${clean}” to ${target?.name}.`,
    );
  }
  function moveAlias(aliasId: string, title: string, roleId: string) {
    const target = roles.find((r) => r.id === roleId);
    void run(
      () =>
        send(`/aliases/${aliasId}`, { role_id: roleId, ...version() }, "PATCH"),
      `Moved “${title}” to ${target?.name}.`,
    );
  }
  function removeAlias(alias: Row) {
    void run(
      () => send(`/aliases/${alias.id}`, version(), "DELETE"),
      `Removed “${alias.title}”.`,
    );
  }
  function addSkill(roleId: string, skillId: string) {
    const target = roles.find((r) => r.id === roleId);
    if ((skillsByRole.get(roleId) ?? []).some((s) => s.skill_id === skillId)) {
      setMessage({
        text: `${skillName.get(skillId)} is already a skill of ${target?.name}.`,
      });
      return;
    }
    void run(
      () =>
        send("/role_skills", {
          id: slugify(`${roleId}-${skillId}`).slice(0, 80) || undefined,
          role_id: roleId,
          skill_id: skillId,
          indicator: "core",
          weight: 80,
          mandatory: false,
          is_enabled: true,
          ...version(),
        }),
      `Added ${skillName.get(skillId)} to ${target?.name}.`,
    );
  }
  function cycleIndicator(link: Row) {
    const next =
      indicators[(indicators.indexOf(link.indicator) + 1) % indicators.length];
    void run(
      () =>
        send(
          `/role_skills/${link.id}`,
          // A negative indicator can't be mandatory.
          {
            indicator: next,
            ...(next === "negative" ? { mandatory: false } : {}),
            ...version(),
          },
          "PATCH",
        ),
      `${skillName.get(link.skill_id)} is now “${indicatorLabel[next]}”.`,
    );
  }
  function removeSkill(link: Row) {
    void run(
      () => send(`/role_skills/${link.id}`, version(), "DELETE"),
      `Removed ${skillName.get(link.skill_id)}.`,
    );
  }
  function setFlag(
    field: "is_enabled" | "onboarding_enabled" | "import_enabled",
    value: boolean,
  ) {
    if (!role) return;
    const label =
      field === "is_enabled"
        ? "On"
        : field === "onboarding_enabled"
          ? "Shown in onboarding"
          : "Import new jobs";
    void run(
      () =>
        send(`/roles/${role.id}`, { [field]: value, ...version() }, "PATCH"),
      `${role.name}: ${label} ${value ? "on" : "off"}.`,
    );
  }

  function dropOnRole(event: DragEvent, roleId: string) {
    event.preventDefault();
    setOver(null);
    const item = readDrag(event);
    if (!item || busy) return;
    if (item.type === "title") addTitle(roleId, item.title);
    else if (item.type === "skill") addSkill(roleId, item.id);
    else if (item.type === "alias") {
      const alias = (config.aliases as Row[]).find((a) => a.id === item.id);
      if (alias && alias.role_id !== roleId)
        moveAlias(item.id, item.title, roleId);
    }
  }
  const dropProps = (key: string, roleId: string) => ({
    onDragOver: (event: DragEvent) => {
      if (!event.dataTransfer.types.includes(DRAG_TYPE)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      if (over !== key) setOver(key);
    },
    onDragLeave: () => setOver((cur) => (cur === key ? null : cur)),
    onDrop: (event: DragEvent) => dropOnRole(event, roleId),
    "data-over": over === key ? "true" : undefined,
  });

  const titles = role ? (aliasesByRole.get(String(role.id)) ?? []) : [];
  const links = role ? (skillsByRole.get(String(role.id)) ?? []) : [];
  const [newTitle, setNewTitle] = useState("");

  return (
    <div className="rb">
      <NewRole
        config={config}
        busy={busy}
        onCreate={(data, name) =>
          run(async () => {
            await send("/roles", { ...data, ...version() });
            setSelectedId(String(data.id));
            setRoleQuery("");
          }, `Created ${name}. Now drag job titles and skills onto it.`)
        }
      />
      {message && (
        <p
          className={`rb-message${message.error ? "rb-message-error" : ""}`}
          role={message.error ? "alert" : "status"}
        >
          {message.text}
        </p>
      )}
      <div className="rb-grid">
        <section className="rb-panel rb-roles" aria-label="Roles">
          <div className="rb-panel-head">
            <h3>Roles</h3>
            <span className="rb-muted">{visibleRoles.length}</span>
          </div>
          <div className="rb-search">
            <Search aria-hidden="true" />
            <Input
              type="search"
              aria-label="Find a role"
              placeholder="Find a role"
              value={roleQuery}
              onChange={(e) => setRoleQuery(e.target.value)}
            />
          </div>
          <Label className="rb-inline">
            <Switch checked={onlyOn} onCheckedChange={setOnlyOn} />
            Only roles that are on
          </Label>
          <p className="rb-hint">
            Drop a job title here to move it to that role.
          </p>
          <ul className="rb-role-list">
            {visibleRoles.map((r) => (
              <li key={r.id}>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  className="rb-role"
                  aria-current={r.id === selectedId ? "true" : undefined}
                  onClick={() => setSelectedId(String(r.id))}
                  {...dropProps(`role:${r.id}`, String(r.id))}
                >
                  <span className="rb-role-name">
                    {r.name}
                    {!r.is_enabled && <span className="rb-off">off</span>}
                  </span>
                  <span className="rb-muted">
                    {(aliasesByRole.get(String(r.id)) ?? []).length} titles ·{" "}
                    {(skillsByRole.get(String(r.id)) ?? []).length} skills
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="rb-panel rb-board"
          aria-label="Selected role"
          {...(role ? dropProps("board", String(role.id)) : {})}
        >
          {!role ? (
            <p className="rb-muted">Choose a role on the left.</p>
          ) : (
            <>
              <div className="rb-board-head">
                <div>
                  <h3>{role.name}</h3>
                  <p className="rb-muted">
                    {categoryName.get(role.category_id) ?? role.category_id} ·{" "}
                    {role.role_family} ·{" "}
                    <Link
                      className="adm-text-link"
                      to={`/admin/intelligence/roles/${role.id}`}
                    >
                      All settings
                    </Link>
                  </p>
                </div>
                <div className="rb-flags">
                  {(
                    [
                      ["is_enabled", "On"],
                      ["onboarding_enabled", "In onboarding"],
                      ["import_enabled", "Import new jobs"],
                    ] as const
                  ).map(([field, label]) => (
                    <Label key={field} className="rb-inline">
                      <Switch
                        checked={role[field] === true}
                        disabled={busy}
                        onCheckedChange={(on) => setFlag(field, on)}
                      />
                      {label}
                    </Label>
                  ))}
                </div>
              </div>

              <div
                className="rb-drop"
                aria-label={`Job titles under ${role.name}`}
                role="group"
              >
                <div className="rb-drop-head">
                  <h4>Job titles under this role</h4>
                  <span className="rb-muted">{titles.length}</span>
                </div>
                <p className="rb-hint">
                  Jobs with these titles are matched to {role.name}. Drag titles
                  here from the right.
                </p>
                <ul className="rb-chips">
                  {titles.length === 0 && (
                    <li className="rb-muted">No extra titles yet.</li>
                  )}
                  {titles
                    .slice()
                    .sort((a, b) =>
                      String(a.title).localeCompare(String(b.title)),
                    )
                    .map((a) => (
                      <li
                        key={a.id}
                        className="rb-chip"
                        draggable={!busy}
                        onDragStart={(e) =>
                          startDrag(e, {
                            type: "alias",
                            id: String(a.id),
                            title: String(a.title),
                          })
                        }
                        data-off={a.is_enabled ? undefined : "true"}
                      >
                        <GripVertical className="rb-grip" aria-hidden="true" />
                        {a.title}
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          className="rb-chip-x"
                          aria-label={`Remove ${a.title}`}
                          disabled={busy}
                          onClick={() => removeAlias(a)}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                </ul>
                <form
                  className="rb-add"
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    addTitle(String(role.id), newTitle);
                    setNewTitle("");
                  }}
                >
                  <Input
                    aria-label="Type a job title"
                    placeholder="Type a job title, e.g. Frontend Engineer"
                    value={newTitle}
                    maxLength={200}
                    onChange={(e) => setNewTitle(e.target.value)}
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={busy || !newTitle.trim()}
                  >
                    Add title
                  </Button>
                </form>
              </div>

              <div
                className="rb-drop"
                aria-label={`Skills of ${role.name}`}
                role="group"
              >
                <div className="rb-drop-head">
                  <h4>Skills</h4>
                  <span className="rb-muted">{links.length}</span>
                </div>
                <p className="rb-hint">
                  Click a skill’s label to switch between Core, Supporting and
                  Rules it out.
                </p>
                <ul className="rb-chips">
                  {links.length === 0 && (
                    <li className="rb-muted">No skills yet.</li>
                  )}
                  {links
                    .slice()
                    .sort(
                      (a, b) =>
                        indicators.indexOf(a.indicator) -
                          indicators.indexOf(b.indicator) ||
                        String(skillName.get(a.skill_id)).localeCompare(
                          String(skillName.get(b.skill_id)),
                        ),
                    )
                    .map((l) => (
                      <li
                        key={l.id}
                        className="rb-chip"
                        data-indicator={l.indicator}
                      >
                        {skillName.get(l.skill_id) ?? l.skill_id}
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          className="rb-tag"
                          disabled={busy}
                          aria-label={`${skillName.get(l.skill_id)}: ${indicatorLabel[l.indicator]}. Change`}
                          onClick={() => cycleIndicator(l)}
                        >
                          {indicatorLabel[l.indicator] ?? l.indicator}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          className="rb-chip-x"
                          aria-label={`Remove ${skillName.get(l.skill_id)}`}
                          disabled={busy}
                          onClick={() => removeSkill(l)}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                </ul>
              </div>
            </>
          )}
        </section>

        <Library
          config={config}
          role={role}
          busy={busy}
          assignedSkills={new Set(links.map((l) => String(l.skill_id)))}
          onTitle={(title) => role && addTitle(String(role.id), title)}
          onSkill={(id) => role && addSkill(String(role.id), id)}
        />
      </div>
    </div>
  );
}

function NewRole({
  config,
  busy,
  onCreate,
}: {
  config: IntelligenceConfig;
  busy: boolean;
  onCreate: (data: Record<string, unknown>, name: string) => void;
}) {
  const categories = (config.categories as Row[])
    .filter((c) => c.is_enabled)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  // "?new=1" (the "Add a role" button on Start here) puts the cursor here.
  const [params] = useSearchParams();
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [family, setFamily] = useState("");
  const families = (config.families as Row[])
    .filter((f) => f.category_id === category && f.is_enabled)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  const slug = slugify(name);
  const taken = (config.roles as Row[]).some(
    (r) => r.id === slug || r.slug === slug || same(r.name, name),
  );
  return (
    <form
      className="rb-new"
      aria-label="Add a role"
      onSubmit={(e) => {
        e.preventDefault();
        if (!slug || taken || !category || !family) return;
        onCreate(
          {
            id: slug,
            name: name.trim(),
            slug,
            category_id: category,
            family_id: family,
            is_enabled: true,
            onboarding_enabled: true,
            import_enabled: false,
          },
          name.trim(),
        );
        setName("");
      }}
    >
      <Label className="rb-field">
        New role
        <Input
          value={name}
          autoFocus={params.get("new") === "1"}
          maxLength={200}
          placeholder="e.g. Growth Engineer"
          onChange={(e) => setName(e.target.value)}
        />
      </Label>
      <Label className="rb-field">
        Category
        <SelectField
          aria-label="Category"
          value={category}
          onValueChange={(value) => {
            setCategory(value);
            setFamily("");
          }}
        >
          <SelectOption value="">Choose</SelectOption>
          {categories.map((c) => (
            <SelectOption key={c.id} value={c.id}>
              {c.name}
            </SelectOption>
          ))}
        </SelectField>
      </Label>
      <Label className="rb-field">
        Family
        <SelectField
          aria-label="Family"
          value={family}
          disabled={!category}
          onValueChange={setFamily}
        >
          <SelectOption value="">Choose</SelectOption>
          {families.map((f) => (
            <SelectOption key={f.id} value={f.id}>
              {f.name}
            </SelectOption>
          ))}
        </SelectField>
      </Label>
      <Button
        type="submit"
        disabled={busy || !slug || taken || !category || !family}
      >
        <Plus aria-hidden="true" />
        Add role
      </Button>
      {taken && name.trim() && (
        <p className="rb-hint rb-new-note">
          A role with this name already exists.
        </p>
      )}
    </form>
  );
}

function Library({
  config,
  role,
  busy,
  assignedSkills,
  onTitle,
  onSkill,
}: {
  config: IntelligenceConfig;
  role: Row | null;
  busy: boolean;
  assignedSkills: Set<string>;
  onTitle: (title: string) => void;
  onSkill: (id: string) => void;
}) {
  const [tab, setTab] = useState<"titles" | "skills">("titles");
  const [q, setQ] = useState("");
  const term = q.trim();
  // Server title search waits for a pause in typing (skills filter locally).
  const titleTerm = useDebouncedSearchTerm(tab === "titles" ? q : "");
  const unmatched = useCompanyResource<{
    rows: { title_key: string; sample_title: string; open_jobs: number }[];
    total_titles: number;
  }>(
    `${base}/unmatched-titles?${new URLSearchParams({ q: titleTerm, days: "30" })}`,
    { keepPreviousData: true },
  );
  const skills = (config.skills as Row[])
    .filter((s) => s.is_enabled)
    .filter(
      (s) => !term || String(s.name).toLowerCase().includes(term.toLowerCase()),
    )
    .sort((a, b) => String(a.name).localeCompare(String(b.name)))
    .slice(0, 60);
  const target = role?.name ?? "the role";
  return (
    <section
      className="rb-panel rb-library"
      aria-label="Titles and skills to add"
    >
      <div className="rb-tabs" role="tablist" aria-label="Library">
        {(
          [
            ["titles", "Titles without a role"],
            ["skills", "Skills"],
          ] as const
        ).map(([key, label]) => (
          <Button
            variant="ghost"
            size="sm"
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className="rb-tab"
            onClick={() => {
              setTab(key);
              setQ("");
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      <div className="rb-search">
        <Search aria-hidden="true" />
        <Input
          type="search"
          aria-label={tab === "titles" ? "Find a job title" : "Find a skill"}
          placeholder={tab === "titles" ? "Find a job title" : "Find a skill"}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <p className="rb-hint">Drag onto {target}, or press + to add.</p>
      {tab === "titles" ? (
        unmatched.error ? (
          <p className="rb-message rb-message-error">
            {unmatched.error.message}
          </p>
        ) : !unmatched.data ? (
          <p className="rb-muted">Loading titles…</p>
        ) : unmatched.data.rows.length === 0 ? (
          <p className="rb-muted">
            {term
              ? `No open job titles without a role match “${term}”.`
              : "Every open job title has a role."}
          </p>
        ) : (
          <ul className="rb-source">
            {unmatched.data.rows.map((row) => (
              <li
                key={row.title_key}
                className="rb-chip rb-chip-source"
                draggable={!busy && !!role}
                onDragStart={(e) =>
                  startDrag(e, { type: "title", title: row.sample_title })
                }
              >
                <GripVertical className="rb-grip" aria-hidden="true" />
                <span className="rb-chip-text">{row.sample_title}</span>
                <span className="rb-muted">{row.open_jobs} jobs</span>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  className="rb-chip-add"
                  disabled={busy || !role}
                  aria-label={`Add ${row.sample_title} to ${target}`}
                  onClick={() => onTitle(row.sample_title)}
                >
                  <Plus aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )
      ) : skills.length === 0 ? (
        <p className="rb-muted">No skills match “{term}”.</p>
      ) : (
        <ul className="rb-source">
          {skills.map((s) => {
            const has = assignedSkills.has(String(s.id));
            return (
              <li
                key={s.id}
                className="rb-chip rb-chip-source"
                data-off={has ? "true" : undefined}
                draggable={!busy && !!role && !has}
                onDragStart={(e) =>
                  startDrag(e, { type: "skill", id: String(s.id) })
                }
              >
                <GripVertical className="rb-grip" aria-hidden="true" />
                <span className="rb-chip-text">{s.name}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  className="rb-chip-add"
                  disabled={busy || !role || has}
                  aria-label={
                    has
                      ? `${s.name} is already added`
                      : `Add ${s.name} to ${target}`
                  }
                  onClick={() => onSkill(String(s.id))}
                >
                  <Plus aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
