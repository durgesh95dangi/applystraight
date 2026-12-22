import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import {
  apiEndpoint,
  AtsError,
  type BoardConfig,
  type ConnectionResult,
} from "../../src/shared/ats.ts";
// The receipt binds the tested endpoint and, for JSON API boards, the exact settings.
function target(config: BoardConfig) {
  return config.source_config
    ? apiEndpoint(config) +
        "#" +
        createHash("sha256")
          .update(JSON.stringify(config.source_config))
          .digest("base64url")
    : apiEndpoint(config);
}
export function connectionReceipts(secret: string) {
  const sign = (payload: string) =>
    createHmac("sha256", secret)
      .update(`directapply:ats-verification:v1:${payload}`)
      .digest();
  return {
    issue(actor: string, config: BoardConfig, result: ConnectionResult) {
      const payload = Buffer.from(
        JSON.stringify({
          actor,
          endpoint: target(config),
          result,
          expires: Date.now() + 300000,
        }),
      ).toString("base64url");
      return `${payload}.${sign(payload).toString("base64url")}`;
    },
    read(
      token: unknown,
      actor: string,
      config: BoardConfig,
    ): ConnectionResult | undefined {
      if (token === undefined || token === null || token === "")
        return undefined;
      try {
        if (typeof token !== "string" || token.length > 4096) throw new Error();
        const [payload, signature, ...extra] = token.split(".");
        const actual = Buffer.from(signature, "base64url"),
          expected = sign(payload);
        if (
          extra.length ||
          actual.length !== expected.length ||
          !timingSafeEqual(actual, expected)
        )
          throw new Error();
        const value = JSON.parse(
          Buffer.from(payload, "base64url").toString("utf8"),
        );
        if (
          value.actor !== actor ||
          value.endpoint !== target(config) ||
          value.expires < Date.now() ||
          value.expires > Date.now() + 300000
        )
          throw new Error();
        return value.result as ConnectionResult;
      } catch {
        throw new AtsError(
          400,
          "INVALID_VERIFICATION",
          "This test verification has expired or does not match the configuration. Test again or save an untested draft.",
        );
      }
    },
  };
}
