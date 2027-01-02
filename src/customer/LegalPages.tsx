import { useEffect, useState, type ReactNode } from "react";
import { CheckIcon } from "@/components/ui/icons";
import { Link, useSearchParams } from "react-router-dom";
import {
  startPremiumCheckout,
  type BillingSummary,
} from "@/components/customer/PlanCard";
import { customerRequest } from "@/lib/customer/api";
import {
  CheckoutFootnote,
  payLabel,
  PlanPicker,
  usePlanChoice,
} from "@/components/customer/PlanPicker";
import {
  firstPayment,
  money,
  planOfferText,
  planPriceText,
  PREMIUM_PLANS,
  WEEKLY_INTRO_ON,
  type PlanId,
} from "@/shared/premium-plans";
import { useCustomerSession } from "@/lib/customer/session";
import { longDate, PAGE_UPDATED } from "@/shared/page-dates";
import { FREE_TRIAL_ON, TRIAL_DAYS, TRIAL_OFFER } from "@/shared/paywall";
import { PRICING_DESCRIPTION } from "@/shared/seo-text";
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
} as const;

/** First in the policies' plan sections while the offer is on (shared/paywall.ts). */
const TRIAL_TERMS = `New accounts get a ${TRIAL_DAYS}-day free trial with the apply link of every job, counted from the day you sign up. We don’t ask for a card, so nothing is charged when it ends. After it you can still see every job with its full details, but the apply links need Premium.`;

export const PREMIUM_FEATURES = [
  "Every open job, your matches and all filters",
  FREE_TRIAL_ON
    ? "The apply link of every job, as soon as we find it"
    : "The full details and apply link of every job, as soon as we find it",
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
    <Card className="public-section">
      <CardHeader>
        <CardTitle className="text-base">
          <h2>{title}</h2>
        </CardTitle>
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
        <a className="link" href={`mailto:${BUSINESS.contactEmail}`}>
          {BUSINESS.contactEmail}
        </a>
        . We reply within 2 business days.
      </p>
    </Section>
  );
}

/** The owner's name and address are on the policy pages only (Durga, 24 Dec 2026). */
function LastUpdated({ page }: { page: keyof typeof PAGE_UPDATED }) {
  return (
    <p className="legal-updated text-xs text-muted-foreground">
      Last updated {longDate(PAGE_UPDATED[page])}.{" "}
      {page !== "/pricing" &&
        `ApplyStraight is operated by ${BUSINESS.legalName}, ${BUSINESS.address}. `}
      Contact: {BUSINESS.contactEmail}.
    </p>
  );
}

function FeatureList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2.5 text-sm text-foreground">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5">
          <CheckIcon className="mt-0.5 text-primary" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

type BillingStatus = {
  enabled: boolean;
  mode: "test" | "live" | null;
  plans?: PlanId[];
};

const MONTHLY = money(PREMIUM_PLANS.monthly.usd);
const WEEKLY = money(PREMIUM_PLANS.weekly.usd);
const FIRST_WEEK = planOfferText("weekly", true);

/** What the signed-in person's account allows on the pricing page. */
type Account = {
  plan: "free" | "premium";
  introAvailable: boolean;
  paymentProblem: boolean;
  trialEndsAt: string | null;
};

/**
 * The Premium card's button: checkout when payments are
 * on and the person is signed in, sign-up first for visitors, "coming soon"
 * while payments are off.
 */
function PremiumAction({
  billing,
  account,
  plan,
  intro,
}: {
  billing: BillingStatus | null;
  account: Account | null;
  plan: PlanId;
  intro: boolean;
}) {
  const { status } = useCustomerSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  let action;
  if (FREE_TRIAL_ON && status !== "authenticated") {
    // A visitor's button never waits for anything: it is in the page's own
    // HTML and always works (Durga, 2 Jan 2027).
    action = (
      <Button asChild className="min-h-12 w-full gap-2 text-base">
        <Link to="/signup?next=%2Fexplore">Start free trial</Link>
      </Button>
    );
  } else if (!billing || status === "loading") {
    action = (
      <Button className="min-h-12 w-full" loading>
        Get Premium
      </Button>
    );
  } else if (!billing.enabled) {
    action = (
      <>
        <Button asChild className="min-h-11 w-full">
          <Link to="/signup?next=%2Fexplore">Create a free account</Link>
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Premium checkout is coming soon. You’ll upgrade from your account.
        </p>
      </>
    );
  } else if (status !== "authenticated") {
    action = (
      <Button asChild className="min-h-12 w-full gap-2 text-base">
        {/* Back here with the same plan picked, once they have an account. */}
        <Link
          to={`/signup?next=${encodeURIComponent(`/pricing?plan=${plan}`)}`}
        >
          {payLabel(plan, intro)}
        </Link>
      </Button>
    );
  } else if (account?.plan === "premium") {
    action = (
      <Button asChild variant="outline" className="min-h-11 w-full">
        <Link to="/profile#plan">You have Premium · Manage</Link>
      </Button>
    );
  } else if (account?.paymentProblem) {
    // A renewal failed: paying again would charge twice, so fix the payment.
    action = (
      <>
        <Button asChild className="min-h-11 w-full">
          <Link to="/profile#plan">Update payment method</Link>
        </Button>
        <p className="text-center text-xs text-muted-foreground">
          Your last payment didn't go through. Update it and Premium turns back
          on.
        </p>
      </>
    );
  } else {
    action = (
      <Button
        className="min-h-12 w-full gap-2 text-base"
        loading={busy}
        onClick={() => {
          setBusy(true);
          setError("");
          startPremiumCheckout("pricing", plan).catch((err: Error) => {
            setError(err.message);
            setBusy(false);
          });
        }}
      >
        {payLabel(plan, intro)}
      </Button>
    );
  }

  return (
    <div className="mt-auto space-y-3">
      {action}
      {billing?.enabled && (
        <CheckoutFootnote
          testMode={billing.mode === "test"}
          plan={plan}
          intro={intro}
        />
      )}
      {error && (
        <p role="alert" className="text-center text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** "2 January" */
function trialDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
  });
}

export function PricingPage() {
  // "Apply with Premium" sits far down a job page: show the plans, not the
  // same place on this page.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  useCustomerDocumentMeta({
    title: "Pricing",
    description: PRICING_DESCRIPTION,
    canonicalPath: "/pricing",
  });
  const { status } = useCustomerSession();
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  useEffect(() => {
    let active = true;
    void customerRequest<BillingStatus>("/api/billing/status")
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
        setAccount({
          plan: res.plan,
          introAvailable: res.intro_available === true,
          paymentProblem: Boolean(res.subscription?.payment_problem),
          trialEndsAt: res.trial_ends_at ?? null,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [status, billing?.enabled]);
  const [params, setParams] = useSearchParams();
  const [plan, setPlan] = usePlanChoice(params.get("plan"));
  const choosePlan = (next: PlanId) => {
    setPlan(next);
    // Keep the address in step, or going back from checkout undoes the pick.
    if (params.has("plan"))
      setParams({ plan: next }, { replace: true, preventScrollReset: true });
  };
  // While the $1 week is sold, visitors can get it too; an account that had
  // a plan can't.
  const intro =
    WEEKLY_INTRO_ON &&
    (account ? account.introAvailable : status !== "authenticated");
  // The free trial, while it is running.
  const trialNote =
    billing?.enabled && account?.plan === "free" && account.trialEndsAt
      ? `Your free trial is on until ${trialDate(account.trialEndsAt)}. If you pay now, your paid plan starts today.`
      : null;

  return (
    <CustomerPageContainer className="public-page max-w-4xl space-y-6">
      <PageHeader
        eyebrow="Pricing"
        title={
          !FREE_TRIAL_ON
            ? "Looking is free. Premium lets you apply."
            : status !== "authenticated"
              ? TRIAL_OFFER
              : account?.plan === "free" && !account.trialEndsAt
                ? "Your free trial is over. Pick a plan to apply."
                : "Premium lets you apply."
        }
        description={
          FREE_TRIAL_ON
            ? `Everyone can see all jobs and their full details. Apply links are free for your first ${TRIAL_DAYS} days, then they come with Premium.`
            : "Everyone can see all jobs. The full details and apply links come with Premium."
        }
      />

      <div className="pricing-frame mx-auto w-full max-w-2xl">
        <Card className="pricing-premium flex flex-col">
          <CardHeader className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-lg">Premium</CardTitle>
              <Badge variant="secondary">Tax included</Badge>
            </div>
            <CardDescription>
              For people who are ready to apply.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-6">
            <FeatureList items={PREMIUM_FEATURES} />
            {trialNote && (
              <div className="rounded-md bg-accent p-4 text-sm font-medium text-foreground">
                {trialNote}
              </div>
            )}
            <PlanPicker plan={plan} onChange={choosePlan} intro={intro} />
            <PremiumAction
              billing={billing}
              account={account}
              plan={plan}
              intro={intro}
            />
          </CardContent>
        </Card>
      </div>

      <Section title="How billing works">
        <p>
          Premium comes as two plans, in US dollars with tax included. Monthly
          is {planPriceText("monthly")}. Weekly is {FIRST_WEEK}. Both give you
          the same thing, and both renew until you cancel.
        </p>
        <p>
          {WEEKLY_INTRO_ON &&
            `The ${money(firstPayment("weekly", true))} first week is for your first plan, once per account. Cancel during that week and you won’t be charged again. `}
          You pay by card, or UPI in India (the price is shown in rupees at
          checkout).{" "}
          {FREE_TRIAL_ON
            ? `New accounts first get ${TRIAL_DAYS} days free, without a card. After that you still see every job with its full details, but the apply link needs Premium.`
            : "Without Premium you still see every job and its company, but not its full details or the apply link."}
        </p>
        <p>
          Payment is taken through our payment partner’s secure hosted checkout.
          Premium starts as soon as checkout is done.
        </p>
        <p>
          You can cancel anytime from Profile → Your plan → Manage billing.
          Premium stays active until the end of the week or month you have paid
          for, and you won’t be charged again. See our{" "}
          <Link className="link" to="/refund-policy">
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

      <LastUpdated page="/pricing" />
    </CustomerPageContainer>
  );
}

export function RefundPolicyPage() {
  useCustomerDocumentMeta({
    title: "Refund and Cancellation Policy",
    description:
      "Cancellation and refund policy for the ApplyStraight Premium subscription.",
    canonicalPath: "/refund-policy",
  });

  return (
    <CustomerPageContainer className="public-page max-w-3xl space-y-6">
      <LegalHeader
        title="Refund and Cancellation Policy"
        description="How to cancel ApplyStraight Premium and how refunds work."
      />

      <Section title="What you pay for">
        {FREE_TRIAL_ON && <p>{TRIAL_TERMS}</p>}
        <p>
          Browsing jobs and your personalized feed are free.{" "}
          {FREE_TRIAL_ON
            ? "After the free trial, the apply links of jobs come with Premium."
            : "The full details and apply links of jobs come with Premium."}{" "}
          The only paid product is ApplyStraight Premium, a subscription that
          renews automatically until you cancel. The prices are in US dollars
          with tax included.
        </p>

        <ul className="list-disc space-y-1 pl-5">
          <li>
            Monthly: {MONTHLY} when you start, then {MONTHLY} every month.
          </li>
          <li>
            {WEEKLY_INTRO_ON
              ? `Weekly: ${money(firstPayment("weekly", true))} for the first week, then ${WEEKLY} every week. The lower first week is once per account. Without it, the first week is ${WEEKLY} too.`
              : `Weekly: ${WEEKLY} when you start, then ${WEEKLY} every week.`}
          </li>
        </ul>
        <p>You pay the first amount on the day you start a paid plan.</p>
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
          Cancelling stops all future charges.{" "}
          {WEEKLY_INTRO_ON &&
            `If you cancel during the first week of the weekly plan, the ${WEEKLY} payment is never taken. `}
          Premium stays active until the end of the week or month you have
          already paid for, then your account moves to the free plan. Nothing is
          deleted. If you can’t sign in, email {BUSINESS.contactEmail} and we
          will cancel it for you.
        </p>
      </Section>

      <Section title="Refunds">
        <p>
          If you are not happy with Premium, email {BUSINESS.contactEmail}{" "}
          within 7 days of a charge and we will refund that charge in full.
        </p>
        <p>
          After 7 days, the current billing period is not refunded, but you can
          cancel so you are not charged again.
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

      <LastUpdated page="/refund-policy" />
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
    <CustomerPageContainer className="public-page max-w-3xl space-y-6">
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
          PostHog and Google Analytics, described here, are off unless you say
          yes to them under “Cookies” on this page.
        </p>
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
          We use cookies and your browser’s local storage to keep you signed in
          and save your sign-up progress. PostHog and Google Analytics use them
          too, but only if you said yes. We don’t use advertising cookies.
        </p>
        <Button
          type="button"
          variant="outline"
          className="min-h-11"
          onClick={() => window.dispatchEvent(new Event("as-consent-open"))}
        >
          Change my cookie choice
        </Button>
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

      <LastUpdated page="/privacy" />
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
    <CustomerPageContainer className="public-page max-w-3xl space-y-6">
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
        {FREE_TRIAL_ON && <p>{TRIAL_TERMS}</p>}
        <p>
          Browsing jobs is free. ApplyStraight Premium is an optional
          subscription, in US dollars with tax included.{" "}
          {FREE_TRIAL_ON
            ? "Every job, its company and its full details are free to see. After the free trial, the apply link of a job is part of Premium, whatever the job’s age."
            : "Every job and its company is free to see. The full details and the apply link of a job are part of Premium, whatever the job’s age."}
        </p>

        <p>
          There are two plans. Monthly is {MONTHLY} when you start, then{" "}
          {MONTHLY} every month until you cancel. Weekly is {FIRST_WEEK} until
          you cancel.
          {WEEKLY_INTRO_ON &&
            ` The lower first week is for an account’s first plan only; after that, weekly is ${WEEKLY} from the start.`}
        </p>
        <p>
          Paid Premium is sold through Dodo Payments, our Merchant of Record, on
          its secure hosted checkout. Dodo Payments processes the payment and
          handles billing and any applicable taxes. A paid plan starts right
          away and renews automatically at the end of each billing period until
          you cancel. You can cancel anytime from Profile → Your plan → Manage
          billing. Premium stays active until the end of the paid period.
          Cancellation and refunds follow our{" "}
          <Link className="link" to="/refund-policy">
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
          <Link className="link" to="/privacy">
            Privacy Policy
          </Link>
          .
        </p>
      </Section>

      <ContactSection />

      <LastUpdated page="/terms" />
    </CustomerPageContainer>
  );
}
