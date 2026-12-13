import { Link } from "react-router-dom";
import "../jobs/jobs.css";

/** ATS Integrations and its "How each ATS is read" tab share one menu item. */
export function AtsTabs({ active }: { active: "boards" | "methods" }) {
  return (
    <nav className="job-views" aria-label="ATS integrations views">
      <Link
        to="/admin/integrations"
        aria-current={active === "boards" ? "page" : undefined}
      >
        Boards
      </Link>
      <Link
        to="/admin/methods"
        aria-current={active === "methods" ? "page" : undefined}
      >
        How each ATS is read
      </Link>
    </nav>
  );
}
