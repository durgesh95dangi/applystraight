import { ArrowRight, BriefcaseBusiness, MapPin } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import type { CustomerPublicCompany } from "../../shared/customer";
import type { CustomerCompanyDirectoryItem } from "../../shared/customer-completion";
import { Avatar } from "./Feedback";

export function CompanyCard({
  company,
}: {
  company: CustomerPublicCompany | CustomerCompanyDirectoryItem;
}) {
  const hq = [company.headquarters_city, company.headquarters_country]
    .filter(Boolean)
    .join(", ");
  const profilePath = `/companies/${company.slug}`;

  return (
    <Card
      variant="interactive"
      padding="compact"
      className="flex h-full min-w-0 flex-col justify-between overflow-hidden"
    >
      <div className="min-w-0 space-y-4">
        <CardHeader className="flex flex-row items-start gap-3 px-5">
          <Link
            to={profilePath}
            className="shrink-0 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            aria-label={`Open ${company.name} company profile`}
          >
            <Avatar name={company.name} src={company.logo_url} size="lg" />
          </Link>
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="min-w-0 text-base leading-snug font-semibold break-words text-foreground">
              <Link
                to={profilePath}
                className="rounded-sm break-words hover:text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {company.name}
              </Link>
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {company.industry && <span>{company.industry}</span>}
              {company.industry && hq && <span aria-hidden="true">·</span>}
              {hq && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3 shrink-0" aria-hidden="true" />
                  <span>{hq}</span>
                </span>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-3 px-5">
          {company.description ? (
            <p className="line-clamp-3 text-sm text-muted-foreground">
              {company.description}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {company.website_domain}
            </p>
          )}
        </CardContent>
      </div>

      <CardFooter
        divided
        className="flex-wrap items-center justify-between gap-2 px-5"
      >
        <Badge
          variant={company.active_job_count > 0 ? "secondary" : "outline"}
          className="max-w-full gap-1.5"
        >
          <BriefcaseBusiness className="size-3.5" aria-hidden="true" />
          <span>
            {company.active_job_count === 0
              ? "No current openings"
              : `${company.active_job_count} ${
                  company.active_job_count === 1
                    ? "eligible role"
                    : "eligible roles"
                }`}
          </span>
        </Badge>
        <Button asChild variant="ghost" size="sm" className="min-h-11 gap-1.5">
          <Link to={profilePath}>
            <span>View company</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
