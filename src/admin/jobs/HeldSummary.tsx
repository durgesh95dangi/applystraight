import { Link } from "react-router-dom";
import { useCompanyResource } from "../companies/api";
import type { PublicationRequirements } from "../../shared/sync";

type Publication = {
  publication_policy: "draft" | "auto";
  publication_requirements: PublicationRequirements;
  held: Record<string, number>;
};

/**
 * Why active drafts are not published, using the same counts and rules as
 * auto-publish (Synchronization → Auto-publish). Only blockers that apply under
 * the current settings are listed; each count opens the matching jobs.
 */
export function HeldSummary() {
  const resource = useCompanyResource<Publication>(
    "/api/admin/sync/publication",
  );
  const data = resource.data;
  if (!data) return null;
  const { held, publication_requirements: required } = data;
  const items: { label: string; count: number; to?: string }[] = [
    {
      label: "No title, apply link or description",
      count: held.missing_basics ?? 0,
      to: "/admin/jobs?view=drafts&quality=blocking",
    },
    ...(required.role
      ? [
          {
            label: "No role",
            count: held.missing_role ?? 0,
            to: "/admin/jobs?view=drafts&missing=role",
          },
        ]
      : []),
    ...(required.location
      ? [
          {
            label: "Location not recognised",
            count: held.missing_location ?? 0,
            to: "/admin/jobs?view=drafts&missing=location",
          },
        ]
      : []),
    ...(required.employment_type
      ? [
          {
            label: "Employment type unknown",
            count: held.missing_employment_type ?? 0,
          },
        ]
      : []),
    ...(required.seniority
      ? [{ label: "Seniority unknown", count: held.missing_seniority ?? 0 }]
      : []),
    ...(required.no_open_warnings
      ? [{ label: "Open review warnings", count: held.open_warnings ?? 0 }]
      : []),
  ].filter((item) => item.count > 0);
  return (
    <section className="held-summary" aria-label="Why drafts are held">
      <div className="held-summary-head">
        <strong>
          {Number(held.drafts ?? 0).toLocaleString()} active drafts
        </strong>
        <span>
          {data.publication_policy === "auto"
            ? "Drafts publish on the company's next sync once nothing below applies."
            : "Auto-publish is off: drafts stay drafts until you publish them."}{" "}
          <Link to="/admin/sync">Auto-publish settings</Link>
        </span>
      </div>
      {items.length ? (
        <ul className="held-summary-list">
          {items.map((item) => (
            <li key={item.label}>
              {item.to ? (
                <Link to={item.to}>
                  <b>{item.count.toLocaleString()}</b> {item.label}
                </Link>
              ) : (
                <span>
                  <b>{item.count.toLocaleString()}</b> {item.label}
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="held-summary-empty">
          Nothing is holding drafts back under the current settings.
        </p>
      )}
    </section>
  );
}
