import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CustomerPageContainer,
  PageHeader,
} from "@/components/customer/PageHeader";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";

export function PrivacyPage() {
  useCustomerDocumentMeta({
    title: "Privacy Policy",
    description:
      "How ApplyStraight handles customer authentication, preferences, and external career applications.",
    canonicalPath: "/privacy",
  });

  return (
    <CustomerPageContainer className="max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Legal"
        title="Privacy Policy"
        description="Clear handling for your account and job discovery preferences."
        actions={
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/">Back to home</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">What ApplyStraight stores</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            ApplyStraight collects your account registration details (name,
            email, and password hash handled through Better Auth) and any job
            preferences you choose to configure during onboarding or inside your
            profile.
          </p>
          <p>
            Your preferences and profile data are isolated per account in
            PostgreSQL and are never visible to other customers.
          </p>
          <p>
            When you click an application link, you leave ApplyStraight and
            apply directly on the hiring company’s official career page. We do
            not submit applications on your behalf or request resumes, phone
            numbers, or government identifiers.
          </p>
        </CardContent>
      </Card>
    </CustomerPageContainer>
  );
}

export function TermsPage() {
  useCustomerDocumentMeta({
    title: "Terms of Use",
    description: "Terms of use for ApplyStraight job discovery.",
    canonicalPath: "/terms",
  });

  return (
    <CustomerPageContainer className="max-w-3xl space-y-6">
      <PageHeader
        eyebrow="Legal"
        title="Terms of Use"
        description="Platform guidelines for ApplyStraight accounts."
        actions={
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/">Back to home</Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Direct company discovery</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            ApplyStraight indexes publicly available openings from supported
            official company career boards and directs you to the employer’s
            official application destination.
          </p>
          <p>
            Availability, compensation, and eligibility requirements remain
            governed by the hiring organization. You are responsible for keeping
            your account credentials confidential.
          </p>
        </CardContent>
      </Card>
    </CustomerPageContainer>
  );
}
