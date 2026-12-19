import type { BillingOptions } from "../server/billing/dodo.ts";

export declare const FAKE_DODO_WEBHOOK_SECRET: string;
export declare function fakeDodo(origin: string): Required<BillingOptions>;
