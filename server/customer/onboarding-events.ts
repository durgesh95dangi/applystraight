import type { Pool } from "pg";
import type { OnboardingEventInput } from "../../src/shared/onboarding-events.ts";

/** Stores one funnel event. Analytics must never break sign-up, so errors are dropped. */
export async function recordOnboardingEvent(
  pool: Pool,
  event: OnboardingEventInput,
  userId: string | null,
): Promise<void> {
  try {
    await pool.query(
      `insert into public.onboarding_events (event_name, user_id, anonymous_id, properties)
       values ($1, $2, $3, $4::jsonb)`,
      [
        event.name,
        userId,
        event.anonymous_id,
        JSON.stringify(event.properties),
      ],
    );
  } catch {
    // Ignore: a lost analytics event is better than a failed sign-up.
  }
}
