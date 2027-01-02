import type { Pool } from "pg";
import type { AuthenticatedUser } from "../authorization.ts";
import { AccessError } from "../security.ts";
import { readJson } from "../input.ts";
import {
  CustomerError,
  validateOnboardingStep,
  validatePreferencesUpdate,
  validateProfileUpdate,
} from "../../src/shared/customer.ts";
import { createCustomerRepository } from "./repository.ts";
import { getPersonalizedRecommendations } from "./matching.ts";
import { removeRelevanceFlag, saveRelevanceFlag } from "../roles/flags.ts";
import { recordCustomerSearchEvent, searchPublicJobs } from "./search.ts";
import { loadJobSignals, markJob } from "./signals.ts";
import { parseCustomerSearchParams } from "../../src/shared/jobs-discovery.ts";
import { adminAudit } from "../imports/repository.ts";

/** Ban reason stored when a customer closes their own account. */
export const ACCOUNT_CLOSED_REASON = "Closed by the customer (Delete account)";

export function createCustomerService(
  pool: Pool,
  authorize: (request: Request) => Promise<AuthenticatedUser>,
) {
  const repository = createCustomerRepository(pool);

  return async function customerApi(
    request: Request,
    path: string,
  ): Promise<Response> {
    try {
      if (path === "/api/customer/session") {
        if (request.method !== "GET") {
          return Response.json(
            { error: "Method not allowed" },
            { status: 405, headers: { Allow: "GET" } },
          );
        }
        try {
          const user = await authorize(request);
          const full = await repository.getFullState(user);
          return Response.json({ authenticated: true, ...full });
        } catch (err) {
          if (
            (err instanceof AccessError || err instanceof CustomerError) &&
            err.status === 401
          ) {
            return Response.json({ authenticated: false });
          }
          throw err;
        }
      }

      // Role search is public taxonomy (no account data): signed-out visitors
      // pick their role during onboarding, before they give an email.
      if (path === "/api/customer/taxonomy/roles" && request.method === "GET") {
        const params = new URL(request.url).searchParams;
        const q = (params.get("q") ?? "").slice(0, 120);
        const categoryId = params.get("category_id")?.slice(0, 80) || undefined;
        // all=1: the whole list, which the browser searches as people type.
        const all = params.get("all") === "1";
        return Response.json(
          await repository.searchRoles(q, categoryId, { all }),
        );
      }
      // Place search is public for the same reason: countries plus cities and
      // regions that have jobs, no account data.
      if (
        path === "/api/customer/taxonomy/locations" &&
        request.method === "GET"
      ) {
        const q = (new URL(request.url).searchParams.get("q") ?? "").slice(
          0,
          120,
        );
        return Response.json({
          locations: await repository.searchLocations(q),
        });
      }

      const user = await authorize(request);

      if (path === "/api/customer/profile") {
        if (request.method === "GET") {
          return Response.json(await repository.getFullState(user));
        }
        if (request.method === "PATCH") {
          const input = validateProfileUpdate(await readJson(request));
          const profile = await repository.updateProfile(user, input);
          return Response.json({ profile });
        }
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers: { Allow: "GET, PATCH" } },
        );
      }

      if (path === "/api/customer/preferences") {
        if (request.method === "GET") {
          const full = await repository.getFullState(user);
          return Response.json(full.preferences);
        }
        if (request.method === "PUT") {
          const input = validatePreferencesUpdate(
            await readJson(request),
            false,
          );
          const preferences = await repository.updatePreferences(user, input);
          void recordCustomerSearchEvent(pool, {
            eventType: "preference_updated",
            userId: user.id,
            filterMeta: { source: "preferences_page" },
            resultCount: preferences.roles.length,
          });
          return Response.json({ preferences });
        }
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers: { Allow: "GET, PUT" } },
        );
      }

      if (path === "/api/customer/onboarding") {
        if (request.method === "GET") {
          return Response.json(await repository.getFullState(user));
        }
        if (request.method === "PATCH") {
          const input = validatePreferencesUpdate(
            await readJson(request),
            true,
          );
          return Response.json(
            await repository.saveOnboardingProgress(user, input),
          );
        }
        return Response.json(
          { error: "Method not allowed" },
          { status: 405, headers: { Allow: "GET, PATCH" } },
        );
      }

      if (path === "/api/customer/onboarding/step") {
        if (request.method !== "PATCH") {
          return Response.json(
            { error: "Method not allowed" },
            { status: 405, headers: { Allow: "PATCH" } },
          );
        }
        const input = validateOnboardingStep(await readJson(request));
        const saved = await repository.saveOnboardingStep(user, input);
        if (input.step === "preferences")
          void recordCustomerSearchEvent(pool, {
            eventType: "preference_updated",
            userId: user.id,
            filterMeta: {
              source: input.skip
                ? "onboarding_preferences_skipped"
                : "onboarding_preferences_completed",
            },
            resultCount: saved.preferences.roles.length,
          });
        return Response.json(saved);
      }

      if (path === "/api/customer/onboarding/complete") {
        if (request.method !== "POST") {
          return Response.json(
            { error: "Method not allowed" },
            { status: 405, headers: { Allow: "POST" } },
          );
        }
        let input: ReturnType<typeof validatePreferencesUpdate> | undefined;
        const bodyText = await request.text();
        if (bodyText.trim()) {
          if (bodyText.length > 131072) {
            throw new CustomerError(
              413,
              "INPUT_TOO_LARGE",
              "Payload is too large.",
            );
          }
          let parsed: unknown;
          try {
            parsed = JSON.parse(bodyText);
          } catch {
            throw new CustomerError(
              400,
              "INVALID_JSON",
              "Submit valid JSON data.",
            );
          }
          input = validatePreferencesUpdate(parsed, false);
        }
        const completed = await repository.completeOnboarding(user, input);
        void recordCustomerSearchEvent(pool, {
          eventType: "preference_updated",
          userId: user.id,
          filterMeta: { source: "onboarding_complete" },
          resultCount: completed.preferences.roles.length,
        });
        return Response.json(completed);
      }

      if (
        path === "/api/customer/jobs/recommended" &&
        request.method === "GET"
      ) {
        const params = new URL(request.url).searchParams;
        const rawLimit = params.get("limit")?.trim();
        let limit = 20;
        if (rawLimit) {
          const parsed = Number(rawLimit);
          if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
            throw new CustomerError(
              400,
              "INVALID_LIMIT",
              "Page size must be an integer between 1 and 50.",
            );
          }
          limit = parsed;
        }
        const cursor = params.get("cursor")?.trim();
        let offset = 0;
        if (cursor) {
          if (!/^[A-Za-z0-9_-]+$/.test(cursor)) {
            throw new CustomerError(
              400,
              "INVALID_CURSOR",
              "Pagination cursor is invalid.",
            );
          }
          try {
            const parsed = JSON.parse(
              Buffer.from(cursor, "base64url").toString("utf8"),
            ) as { offset?: number };
            if (
              typeof parsed?.offset !== "number" ||
              !Number.isInteger(parsed.offset) ||
              parsed.offset < 0
            ) {
              throw new Error("bad offset");
            }
            offset = parsed.offset;
          } catch {
            throw new CustomerError(
              400,
              "INVALID_CURSOR",
              "Pagination cursor is invalid.",
            );
          }
        }
        return Response.json(
          await getPersonalizedRecommendations(pool, user, {
            limit,
            offset,
            adjacent: ["1", "true"].includes(params.get("adjacent") ?? ""),
          }),
          { headers: { "Cache-Control": "private, no-store" } },
        );
      }

      // Saved jobs that are still on our list, newest first.
      if (path === "/api/customer/jobs/saved" && request.method === "GET") {
        const signals = await loadJobSignals(pool, user.id);
        const feed = signals.saved.size
          ? await searchPublicJobs(
              pool,
              {
                ...parseCustomerSearchParams(new URLSearchParams()),
                limit: 50,
              },
              { signals: { ...signals, hidden: [] }, only: [...signals.saved] },
            )
          : { items: [], total: 0 };
        return Response.json(
          { items: feed.items, total: feed.total, saved: signals.saved.size },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      }

      // Save and Hide on a job card: PUT sets, DELETE undoes.
      const marked = path.match(
        /^\/api\/customer\/jobs\/([0-9a-f-]{36})\/(saved|hidden)$/i,
      );
      if (marked) {
        if (request.method !== "PUT" && request.method !== "DELETE")
          return Response.json(
            { error: "Method not allowed" },
            { status: 405, headers: { Allow: "PUT, DELETE" } },
          );
        const on = request.method === "PUT";
        const kind = marked[2].toLowerCase() as "saved" | "hidden";
        if (!(await markJob(pool, user.id, marked[1], kind, on)))
          throw new CustomerError(404, "JOB_NOT_FOUND", "Job not found.");
        return Response.json(
          { [kind]: on },
          { headers: { "Cache-Control": "no-store" } },
        );
      }

      // "Not relevant" on a job card: POST saves (user, job, role), DELETE undoes.
      const notRelevant = path.match(
        /^\/api\/customer\/jobs\/([0-9a-f-]{36})\/not-relevant$/i,
      );
      if (notRelevant) {
        const jobId = notRelevant[1].toLowerCase();
        if (request.method === "DELETE") {
          await removeRelevanceFlag(pool, user.id, jobId);
          return Response.json(
            { flagged: false },
            { headers: { "Cache-Control": "no-store" } },
          );
        }
        if (request.method !== "POST") {
          return Response.json(
            { error: "Method not allowed" },
            { status: 405, headers: { Allow: "POST, DELETE" } },
          );
        }
        const bodyText = await request.text();
        if (bodyText.length > 4096) {
          throw new CustomerError(
            413,
            "INPUT_TOO_LARGE",
            "Payload is too large.",
          );
        }
        let roleId: string | null = null;
        if (bodyText.trim()) {
          let parsed: unknown;
          try {
            parsed = JSON.parse(bodyText);
          } catch {
            throw new CustomerError(
              400,
              "INVALID_JSON",
              "Submit valid JSON data.",
            );
          }
          const value = (parsed as { role_id?: unknown })?.role_id;
          if (value !== undefined && value !== null) {
            if (
              typeof value !== "string" ||
              !/^[a-z0-9][a-z0-9-]{0,79}$/.test(value)
            ) {
              throw new CustomerError(400, "INVALID_ROLE", "Invalid role.");
            }
            roleId = value;
          }
        }
        const saved = await saveRelevanceFlag(pool, user.id, jobId, roleId);
        if (!saved) {
          throw new CustomerError(404, "JOB_NOT_FOUND", "Job not found.");
        }
        return Response.json(
          { flagged: true },
          { status: 201, headers: { "Cache-Control": "no-store" } },
        );
      }

      if (path === "/api/customer/account" && request.method === "GET") {
        const full = await repository.getFullState(user);
        return Response.json({
          profile: full.profile,
          account_deletion_supported: true,
          account_deletion_reason:
            "Deleting closes your account and signs you out everywhere. Nothing is erased: contact support from your account email to reopen it.",
        });
      }

      // Self-service "Delete account" (Dec 16): Durga chose deactivate only.
      // The account is closed with the same flag an admin suspension uses
      // (banned + reason), every session ends, and all data stays. An admin
      // can reopen it from Admin > Users (Restore).
      if (
        path === "/api/customer/account/deactivate" &&
        request.method === "POST"
      ) {
        if (user.role === "admin") {
          throw new CustomerError(
            403,
            "ADMIN_ACCOUNT_PROTECTED",
            "Administrator accounts can't be closed here.",
          );
        }
        const client = await pool.connect();
        try {
          await client.query("begin");
          const old = (
            await client.query(
              'select banned from directapply_auth."user" where id=$1 for update',
              [user.id],
            )
          ).rows[0] as { banned: boolean } | undefined;
          await client.query(
            'update directapply_auth."user" set banned=true,"banReason"=$2,"banExpires"=null,"updatedAt"=clock_timestamp() where id=$1',
            [user.id, ACCOUNT_CLOSED_REASON],
          );
          await client.query(
            'delete from directapply_auth.session where "userId"=$1',
            [user.id],
          );
          await adminAudit(
            client,
            user.id,
            "user.self_deactivate",
            user.id,
            { banned: true },
            ACCOUNT_CLOSED_REASON,
            undefined,
            { banned: old?.banned ?? false },
          );
          await client.query("commit");
        } catch (error) {
          await client.query("rollback");
          throw error;
        } finally {
          client.release();
        }
        return Response.json(
          { closed: true },
          { headers: { "Cache-Control": "no-store" } },
        );
      }

      return Response.json(
        { error: "Unknown customer API route" },
        { status: 404 },
      );
    } catch (error) {
      if (error instanceof CustomerError) {
        return Response.json(
          {
            error: error.message,
            code: error.code,
            fields: error.fields,
          },
          { status: error.status },
        );
      }
      throw error;
    }
  };
}
