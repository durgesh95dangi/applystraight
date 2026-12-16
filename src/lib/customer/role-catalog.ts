import type { CustomerRoleOption } from "@/shared/customer";
import { customerRequest } from "./api";

/**
 * Every role customers can pick (about 400), loaded once per page visit and
 * searched in the browser, so role search updates on each keystroke without a
 * request per character.
 */
let catalog: Promise<CustomerRoleOption[]> | null = null;

export function loadRoleCatalog(): Promise<CustomerRoleOption[]> {
  catalog ??= customerRequest<{ roles: CustomerRoleOption[] }>(
    "/api/customer/taxonomy/roles?all=1",
  )
    .then((res) => res.roles)
    .catch((error: unknown) => {
      catalog = null; // try again next time
      throw error;
    });
  return catalog;
}

/**
 * Roles whose name, family, category or alias contains the term. Names that
 * start with the term come first, then shorter names.
 */
export function filterRoles(
  roles: CustomerRoleOption[],
  term: string,
  limit = 120,
): CustomerRoleOption[] {
  const lower = term.replace(/\s+/g, " ").trim().toLowerCase();
  if (!lower) return roles.slice(0, limit);
  const matches = roles.filter(
    (r) =>
      r.name.toLowerCase().includes(lower) ||
      r.role_family?.toLowerCase().includes(lower) ||
      r.category_name?.toLowerCase().includes(lower) ||
      r.aliases?.some((a) => a.toLowerCase().includes(lower)),
  );
  return matches
    .sort(
      (a, b) =>
        Number(!a.name.toLowerCase().startsWith(lower)) -
          Number(!b.name.toLowerCase().startsWith(lower)) ||
        Number(!a.name.toLowerCase().includes(lower)) -
          Number(!b.name.toLowerCase().includes(lower)) ||
        a.name.length - b.name.length,
    )
    .slice(0, limit);
}
