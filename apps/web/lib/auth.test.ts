import { describe, expect, it } from "vitest";
import { decodeUser, roleCanView, roleLayouts } from "./auth-core";

describe("frontend authentication helpers", () => {
  it("decodes a valid access-token payload", () => {
    const encoded = Buffer.from(JSON.stringify({ sub: "1", organizationId: "2", role: "OWNER" })).toString("base64url");
    expect(decodeUser(`header.${encoded}.signature`)).toEqual({ sub: "1", organizationId: "2", role: "OWNER" });
  });

  it("rejects a malformed access token", () => {
    expect(decodeUser("not-a-token")).toBeNull();
  });

  it("rejects unknown roles and expired tokens", () => {
    const unknownRole = Buffer.from(JSON.stringify({ sub: "1", organizationId: "2", role: "ROOT" })).toString("base64url");
    const expired = Buffer.from(JSON.stringify({ sub: "1", organizationId: "2", role: "OWNER", exp: 1 })).toString("base64url");
    expect(decodeUser(`header.${unknownRole}.signature`)).toBeNull();
    expect(decodeUser(`header.${expired}.signature`)).toBeNull();
  });

  it("allows only permitted roles and always permits platform administrators", () => {
    expect(roleCanView("MEMBER", ["OWNER", "PROJECT_MANAGER"])).toBe(false);
    expect(roleCanView("PROJECT_MANAGER", ["OWNER", "PROJECT_MANAGER"])).toBe(true);
    expect(roleCanView("PLATFORM_ADMIN", ["AUDITOR"])).toBe(true);
  });

  it("provides distinct workspace navigation for every application role", () => {
    expect(roleLayouts.MEMBER.navigation.some((item) => item.href === "/tasks")).toBe(true);
    expect(roleLayouts.AUDITOR.navigation.some((item) => item.href === "/audit")).toBe(true);
    expect(roleLayouts.OWNER.navigation.some((item) => item.href === "/invitations")).toBe(true);
  });
});
