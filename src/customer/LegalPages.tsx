import { useEffect, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Link } from "react-router-dom";
import {
  startPremiumCheckout,
  type BillingSummary,
} from "@/components/customer/PlanCard";
import { customerRequest } from "@/lib/customer/api";
import { useCustomerSession } from "@/lib/customer/session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CustomerPageContainer,
  PageHeader,
} from "@/components/customer/PageHeader";
import { useCustomerDocumentMeta } from "@/lib/customer/seo";

/**
 * Business details shown on the pricing and policy pages.
 * Filled in by Durga on 13 Dec 2026.
 */
export const BUSINESS = {
  legalName: "Durgaprasad Dangi (sole proprietor)",
  address:
    "323, Ward 14, Gain Barai, near Dongergaon, District Agar Malwa, Madhya Pradesh 465449, India",
  /** Public "contact us" address on every page (Durga, 21 Dec 2026). */
  contactEmail: "hello@applystraight.com",
  jurisdiction: "India",
  lastUpdated: "13 December 2026",
} as const;

export const PREMIUM_PRICE = "$9";
/**
 * Free trial (Durga, 21 Dec 2026): the first checkout starts Premium with 7
 * free days; the card or UPI is added there and $9 is charged when the trial
 * ends unless they cancel (server/billing/dodo.ts).
 */
export const FREE_TRIAL_DAYS = 7;

const FREE_FEATURES = [
  "See every new job for your role, with where and when we found it",
  "Newest jobs first, with role, location, remote and job type filters",
  "Personalized job feed from your role, location and job type",
];

export const PREMIUM_FEATURES = [
  "Everything in Free",
  "The company and apply link for every job",
  "Early alerts when new jobs that match you are posted",
  "Advanced matching for a sharper personalized feed",
  "Cancel anytime from your account",
];

function LegalHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <PageHeader
      eyebrow="Legal"
      title={title}
      description={description}
      actions={
        <Button asChild variant="outline" className="min-h-11">
          <Link to="/">Back to home</Link>
        </Button>
      }
    />
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm leading-relaxed text-muted-foreground">
        {children}
      </CardContent>
    </Card>
  );
}

/** The monitored contact route Dodo Payments' website review asks for. */
function ContactSection() {
  return (
    <Section title="Contact us">
      <p>
        For questions about your account, billing, cancellation, refunds or
        privacy, email{" "}
        <a
          className="font-medium text-primary underline-offset-4 hover:underline"
          href={`mailto:${BUSINESS.contactEmail}`}
        >
          {BUSINESS.contactEmail}
        </a>
        . We reply within 2 business days.
      </p>
    </Section>
  );
}

/** `date` overrides the shared date for a page revised on its own. */
function LastUpdated({ date = BUSINESS.lastUpdated }: { date?: string }) {
  return (
    <p className="text-xs text-muted-foreground">
      Last updated {date}. ApplyStraight is operated by {BUSINESS.legalName},{" "}
      {BUSINESS.address}. Contact: {BUSINESS.contactEmail}.
    </p>
  );
}

function FeatureList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5 text-sm text-foreground">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5">
          <Check
            className="mt-0.5 size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The Premium card's button: checkout when payments are on and the person
 * is signed in, sign-up first for visitors, "coming soon" while payments
 * are off.
 */
function PremiumAction() {
  const { status } = useCustomerSession();
  const [billing, setBilling] = useState<{
    enabled: boolean;
    mode: "test" | "live" | null;
  } | null>(null);
  const [plan, setPlan] = useState<"free" | "premium" | null>(null);
  const [trialAvailable, setTrialAvailable] = useState(true);
  const [paymentProblem, setPaymentProblem] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void customerRequest<{ enabled: boolean; mode: "test" | "live" | null }>(
      "/api/billing/status",
    )
      .then((res) => {
        if (active) setBilling(res);
      })
      .catch(() => {
        if (active) setBilling({ enabled: false, mode: null });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (status !== "authenticated" || !billing?.enabled) return;
    let active = true;
    void customerRequest<BillingSummary>("/api/customer/billing")
      .then((res) => {
        if (!active) return;
        setPlan(res.plan);
        setTrialAvailable(res.trial_available !== false);
        setPaymentProblem(Boolean(res.subscription?.payment_problem));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [status, billing?.enabled]);

  const note = (text: string) => (
    <p className="text-center text-xs text-muted-foreground">{text}</p>
  );

  let action;
  if (!billing || status === "loading") {
    action = (
      <Button className="min-h-11 w-full" disabled>
        Go Premium
      </Button>
    );
  } else if (!billing.enabled) {
    action = (
      <>
        <Button asChild className="min-h-11 w-full">
          <Link to="/signup?next=%2Fexplore">Create a free account</Link>
        </Button>
        {note(
          "Premium checkout is coming soon. You’ll upgrade from your account.",
        )}
      </>
    );
  } else if (status !== "authenticated") {
    action = (
      <>
        <Button asChild className="min-h-11 w-full">
          <Link to="/signup">Start your {FREE_TRIAL_DAYS}-day free trial</Link>
        </Button>
        {note(
          `Then ${PREMIUM_PRICE} a month. Cancel before the trial ends and pay nothing.`,
        )}
      </>
    );
  } else if (plan === "premium") {
    action = (
      <Button asChild variant="outline" className="min-h-11 w-full">
        <Link to="/profile#plan">You have Premium · Manage</Link>
      </Button>
    );
  } else if (paymentProblem) {
    // A renewal failed: paying again would charge twice, so fix the payment.
    action = (
      <>
        <Button asChild className="min-h-11 w-full">
          <Link to="/profile#plan">Update payment method</Link>
        </Button>
        {note(
          "Your last payment didn't go through. Update it and Premium turns back on.",
        )}
      </>
    );
  } else {
    action = (
      <Button
        className="min-h-11 w-full"
        loading={busy}
        onClick={() => {
          setBusy(true);
          setError("");
          startPremiumCheckout("pricing").catch((err: Error) => {
            setError(err.message);
            setBusy(false);
          });
        }}
      >
        {trialAvailable
          ? `Start your ${FREE_TRIAL_DAYS}-day free trial`
          : "Go Premium"}
      </Button>
    );
  }
  const canBuy =
    billing?.enabled &&
    status === "authenticated" &&
    plan !== "premium" &&
    !paymentProblem;

  return (
    <div className="mt-auto space-y-2">
      {action}
      {canBuy &&
        note(
          trialAvailable
            ? `Add a card, or UPI in India. Nothing is charged for ${FREE_TRIAL_DAYS} days, then ${PREMIUM_PRICE} a month. Cancel anytime.`
            : "Pay by card, or UPI in India. Renews monthly. Cancel anytime.",
        )}
      {billing?.mode === "test" &&
        note("Test mode: no real money is taken. Use a test card.")}
      {error && (
        <p role="alert" className="text-center text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function PricingPage() {
  useCustomerDocumentMeta({
    title: "Pricing",
    description: `Browsing jobs on ApplyStraight is free. Premium is free for the first ${FREE_TRIAL_DAYS} days, then ${PREMIUM_PRICE} a month for the company and apply link on every job, early alerts and advanced matching. Cancel anytime.`,
    canonicalPath: "/pricing",
  });

  return (
    <CustomerPageContainer className="max-w-4xl space-y-6">
      <PageHeader
        eyebrow="Pricing"
        title="Free to browse. Premium when you want more."
        description="Look through new jobs and get a personalized feed for free. Premium shows the company and apply link for every job, plus early alerts and advanced matching."
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader className="space-y-2">
            <CardTitle className="text-lg">Free</CardTitle>
            <CardDescription>For anyone looking for a job.</CardDescription>
            <p className="text-3xl font-semibold tracking-tight text-foreground">
              $0
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                no card needed
              </span>
            </p>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-6">
            <FeatureList items={FREE_FEATURES} />
            <Button asChild variant="outline" className="mt-auto min-h-11">
              <Link to="/explore">Browse jobs</Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="flex flex-col border-primary">
          <CardHeader className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-lg">Premium</CardTitle>
              <Badge variant="secondary">Monthly</Badge>
            </div>
            <CardDescription>
              For people who want to hear about new jobs first.
            </CardDescription>
            <p className="text-3xl font-semibold tracking-tight text-foreground">
              {PREMIUM_PRICE}
              <span className="ml-1 text-sm font-normal text-muted-foreground">
                per month, billed monthly
              </span>
            </p>
            <p className="text-sm font-medium text-primary">
              First {FREE_TRIAL_DAYS} days free. Cancel anytime.
            </p>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-6">
            <FeatureList items={PREMIUM_FEATURES} />
            <PremiumAction />
          </CardContent>
        </Card>
      </div>

      <Section title="How billing works">
        <p>
          Premium is a single monthly subscription at {PREMIUM_PRICE} (USD) a
          month, tax included. There is no annual plan.
        </p>
        <p>
          Your first {FREE_TRIAL_DAYS} days of Premium are free. You add a card,
          or UPI in India, when you start the trial, and nothing is charged
          until it ends. Cancel before then and you pay nothing. Otherwise
          Premium renews at {PREMIUM_PRICE} a month. Without Premium, company
          names and apply links are hidden.
        </p>
        <p>
          Payment is taken through our payment partner’s secure hosted checkout.
          Premium unlocks as soon as the payment goes through and renews every
          month until you cancel.
        </p>
        <p>
          You can cancel anytime from Profile → Your plan → Manage billing.
          Premium stays active until the end of the month you have paid for, and
          you won’t be charged again. See our{" "}
          <Link
            className="font-medium text-primary underline-offset-4 hover:underline"
            to="/refund-policy"
          >
            Refund and Cancellation Policy
          </Link>{" "}
          for refunds.
        </p>
        <p>
          ApplyStraight is a software service only. We never charge for job
          placement, we never apply for you, and we don’t take payment from
          employers to show their jobs.
        </p>
      </Section>

      <LastUpdated date="19 December 2026" />
    </CustomerPageContainer>
  );
}

export function RefundPolicyPage() {
  useCustomerDocumentMeta({
    title: "Refund and Cancellation Policy",
    description:
      "Cancellation and refund policy for the ApplyStraight Premium monthly subscription.",
    canonicalPath: "/refund-policy",
  });

  return (
    <CustomerPageContainer className="max-w-3xl space-y-6">
      <LegalHeader
        title="Refund and Cancellation Policy"
        description="How to cancel ApplyStraight Premium and how refunds work."
      />

      <Section title="What you pay for">
        <p>
          Browsing jobs and your personalized feed are free. The only paid
          product is ApplyStraight Premium, a monthly subscription at{" "}
          {PREMIUM_PRICE} (USD) a month that renews automatically until you
          cancel. There is no annual plan. The first {FREE_TRIAL_DAYS} days are
          a free trial: cancel before it ends and nothing is charged; otherwise{" "}
          {PREMIUM_PRICE} is charged when it ends.
        </p>
      </Section>

      <Section title="How to cancel">
        <p>You can cancel Premium anytime, in a few clicks:</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Sign in and open your Profile.</li>
          <li>
            Under <strong className="text-foreground">Your plan</strong>, select{" "}
            <strong className="text-foreground">Manage billing</strong>. This
            opens the secure billing page of Dodo Payments, our Merchant of
            Record.
          </li>
          <li>Choose cancel subscription and confirm.</li>
        </ol>
        <p>
          Cancelling stops all future charges. Premium stays active until the
          end of the billing month you have already paid for, then your account
          moves to the free plan. Nothing is deleted. If you can’t sign in,
          email {BUSINESS.contactEmail} and we will cancel it for you.
        </p>
      </Section>

      <Section title="Refunds">
        <p>
          If you are not happy with Premium, email {BUSINESS.contactEmail}{" "}
          within 7 days of a charge and we will refund that charge in full.
        </p>
        <p>
          After 7 days, the current month is not refunded, but you can cancel so
          you are not charged again.
        </p>
        <p>
          If you were charged by mistake, charged twice, or charged after you
          cancelled, contact us and we will refund the charge in full, whenever
          you tell us.
        </p>
        <p>
          Refunds are issued through Dodo Payments, our Merchant of Record, to
          the original payment method. Depending on your bank, they usually show
          within 5 to 10 business days.
        </p>
      </Section>

      <Section title="How to ask for a refund">
        <p>
          Email {BUSINESS.contactEmail} from the address on your account, with
          the date of the charge. We reply within 2 business days.
        </p>
      </Section>

      <ContactSection />

      <LastUpdated date="21 December 2026" />
    </CustomerPageContainer>
  );
}

export function PrivacyPage() {
  useCustomerDocumentMeta({
    title: "Privacy Policy",
    description:
      "How ApplyStraight handles your account, job preferences, payments and applications on employer sites.",
    canonicalPath: "/privacy",
  });

  return (
    <CustomerPageContainer className="max-w-3xl space-y-6">
      <LegalHeader
        title="Privacy Policy"
        description="What we collect, why, and what we never do with it."
      />

      <Section title="What ApplyStraight stores">
        <p>
          Your account details: your name and email address, confirmed with a
          one-time code, and your password, stored only in scrambled (hashed)
          form. If you use Google sign-in, we get your name and email from
          Google instead.
        </p>
        <p>
          The job preferences you choose, such as role, location, remote work
          and job type, used to build your personalized feed.
        </p>
        <p>
          Basic usage events, such as which onboarding step you reached, so we
          can improve sign-up. These never include your sign-in code.
        </p>
        <p>
          Your preferences and profile data are kept per account and are never
          visible to other users.
        </p>
      </Section>

      <Section title="How we learn what to improve">
        <p>
          We use PostHog, a product analytics service, to see how people use
          ApplyStraight: which pages they open, what they search for, which jobs
          they view and where they get stuck. Your account is linked by a random
          id, never by your name or email.
        </p>
        <p>
          PostHog may also record how you move through our pages, like a screen
          recording, so we can fix confusing screens. Everything you type into
          forms, plus your name and email, is hidden from these recordings. The
          data is stored in the United States.
        </p>
        <p>
          We also use Google Analytics and Google Tag Manager to count visits
          and see which pages people open and how they found us. We don’t send
          Google your name or email, and we keep its advertising features off.
        </p>
      </Section>

      <Section title="Payments">
        <p>
          If you subscribe to Premium, your order is processed by Dodo Payments,
          our Merchant of Record. Dodo Payments handles payment, billing, taxes
          and invoices on its secure hosted checkout, and its own privacy policy
          covers the payment details you give it. We do not see or store your
          full card details. We keep only what we need to know your subscription
          status, such as plan, renewal date and payment status.
        </p>
      </Section>

      <Section title="Applying for jobs">
        <p>
          When you click an apply link, you leave ApplyStraight and apply
          directly on the employer’s own careers page. We do not submit
          applications for you, and we do not ask for resumes, phone numbers or
          government identifiers.
        </p>
      </Section>

      <Section title="What we never do">
        <p>
          We do not sell your personal data, and we do not share it with
          employers or recruiters.
        </p>
      </Section>

      <Section title="Cookies">
        <p>
          We use cookies and your browser’s local storage to keep you signed in,
          save your sign-up progress and run PostHog and Google Analytics. We
          don’t use advertising cookies.
        </p>
      </Section>

      <Section title="How long we keep your data">
        <p>
          We keep your account data while your account is open. When you ask us
          to delete your account, we delete your profile and preferences within
          30 days. Payment records are kept by Dodo Payments for as long as tax
          and accounting law requires.
        </p>
      </Section>

      <Section title="Your choices">
        <p>
          You can change your preferences from your profile at any time. To get
          a copy of your data or delete your account, email{" "}
          {BUSINESS.contactEmail}.
        </p>
      </Section>

      <ContactSection />

      <LastUpdated date="21 December 2026" />
    </CustomerPageContainer>
  );
}

export function TermsPage() {
  useCustomerDocumentMeta({
    title: "Terms of Service",
    description:
      "Terms of service for ApplyStraight job discovery and the Premium subscription.",
    canonicalPath: "/terms",
  });

  return (
    <CustomerPageContainer className="max-w-3xl space-y-6">
      <LegalHeader
        title="Terms of Service"
        description="The rules for using ApplyStraight and ApplyStraight Premium."
      />

      <Section title="The service">
        <p>
          ApplyStraight (applystraight.com) is a job search platform operated by{" "}
          {BUSINESS.legalName}. We collect open roles from companies’ own career
          pages and show them newest first, with filters and a personalized
          feed.
        </p>
        <p>
          ApplyStraight is a software service only. We are not a recruiter or
          employment agency, we do not charge for job placement, and we never
          apply to jobs on your behalf. You apply directly on the employer’s
          website.
        </p>
      </Section>

      <Section title="Job listings">
        <p>
          Listings come from publicly available official company career pages.
          We do not list agency postings. Availability, pay and eligibility are
          set by the employer, and a job may close or change after we show it.
          We do not guarantee interviews, offers or employment.
        </p>
      </Section>

      <Section title="Your account">
        <p>
          You need a valid email address to create an account. Keep your
          password and your email secure, because we send account codes there.
          You are responsible for activity on your account.
        </p>
        <p>
          Don’t misuse the service, for example by scraping it in bulk,
          interfering with it, or using it for anything unlawful. We may suspend
          accounts that do.
        </p>
      </Section>

      <Section title="Free and Premium plans">
        <p>
          Browsing jobs is free. ApplyStraight Premium is an optional monthly
          subscription at {PREMIUM_PRICE} (USD) a month, tax included. It shows
          the company and apply link for every job, and adds early alerts for
          new jobs that match you and advanced matching. There is no annual
          plan. Your first Premium plan starts with a {FREE_TRIAL_DAYS}-day
          free trial. You add a payment method to start it, nothing is charged
          if you cancel before it ends, and {PREMIUM_PRICE} is charged when it
          ends if you don’t.
        </p>
        <p>
          Premium is sold and paid through Dodo Payments, our Merchant of
          Record, on its secure hosted checkout. Dodo Payments processes the
          payment and handles billing and any applicable taxes. Premium unlocks
          right away and renews automatically each month until you cancel. You
          can cancel anytime from Profile → Your plan → Manage billing. Premium
          stays active until the end of the paid month. Cancellation and refunds
          follow our{" "}
          <Link
            className="font-medium text-primary underline-offset-4 hover:underline"
            to="/refund-policy"
          >
            Refund and Cancellation Policy
          </Link>
          .
        </p>
        <p>
          If we change the price, we will tell you by email at least 30 days
          before it applies to your next renewal.
        </p>
      </Section>

      <Section title="Liability">
        <p>
          The service is provided “as is”. To the extent the law allows,{" "}
          {BUSINESS.legalName} is not liable for indirect or consequential
          losses, and our total liability is limited to the amount you paid us
          in the 12 months before the claim.
        </p>
      </Section>

      <Section title="Changes and governing law">
        <p>
          We may update these terms. If a change matters, we will tell you by
          email or on the site before it takes effect. These terms are governed
          by the laws of {BUSINESS.jurisdiction}.
        </p>
        <p>
          See also our{" "}
          <Link
            className="font-medium text-primary underline-offset-4 hover:underline"
            to="/privacy"
          >
            Privacy Policy
          </Link>
          .
        </p>
      </Section>

      <ContactSection />

      <LastUpdated date="21 December 2026" />
    </CustomerPageContainer>
  );
}
