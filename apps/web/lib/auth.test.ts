import { describe, expect, it } from "vitest";
import { decodeUser, roleCanView } from "./auth-core";

describe("frontend authentication helpers", () => {
  it("decodes a valid access-token payload", () => {
    const encoded = Buffer.from(JSON.stringify({ sub: "1", organizationId: "2", role: "OWNER" })).toString("base64url");
    expect(decodeUser(`header.${encoded}.signature`)).toEqual({ sub: "1", organizationId: "2", role: "OWNER" });
  });

  it("rejects a malformed access token", () => {
    expect(decodeUser("not-a-token")).toBeNull();
  });

  it("allows only permitted roles and always permits platform administrators", () => {
    expect(roleCanView("MEMBER", ["OWNER", "PROJECT_MANAGER"])).toBe(false);
    expect(roleCanView("PROJECT_MANAGER", ["OWNER", "PROJECT_MANAGER"])).toBe(true);
    expect(roleCanView("PLATFORM_ADMIN", ["AUDITOR"])).toBe(true);
  });
});
