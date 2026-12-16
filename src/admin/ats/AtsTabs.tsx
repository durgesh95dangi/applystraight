import { Link } from "react-router-dom";
import "../jobs/jobs.css";

/** Fetch Methods, "Add companies" and "How each method works" share one menu item. */
export function AtsTabs({ active }: { active: "boards" | "add" | "methods" }) {
  return (
    <nav className="job-views" aria-label="Fetch methods views">
      <Link
        to="/admin/integrations"
        aria-current={active === "boards" ? "page" : undefined}
      >
        Boards
      </Link>
      <Link
        to="/admin/integrations/add"
        aria-current={active === "add" ? "page" : undefined}
      >
        Add companies
      </Link>
      <Link
        to="/admin/methods"
        aria-current={active === "methods" ? "page" : undefined}
      >
        How each method works
      </Link>
    </nav>
  );
}
