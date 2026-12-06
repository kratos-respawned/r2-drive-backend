import { SELF } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { BASE_URL, createTestUser, setupOutboundMocks } from "./helpers";

beforeAll(() => {
  setupOutboundMocks();
});

const keyCheck = (cookie?: string) => {
  const headers = { Origin: BASE_URL, "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) };
  return {
    get: () => SELF.fetch(`${BASE_URL}/api/keys/check`, { headers }),
    put: (check: string) =>
      SELF.fetch(`${BASE_URL}/api/keys/check`, { method: "PUT", headers, body: JSON.stringify({ check }) }),
  };
};

describe("key check", () => {
  it("is set once per user, even when two devices race", async () => {
    const owner = keyCheck((await createTestUser()).cookie);
    const other = keyCheck((await createTestUser()).cookie);

    expect((await keyCheck().get()).status).toBe(401);
    expect(await (await owner.get()).json()).toEqual({ check: null });

    const race = await Promise.all([owner.put("first_device-A"), owner.put("second_device-B")]);
    expect(race.map((res) => res.status).sort()).toEqual([200, 409]);
    const winner = (await race.find((res) => res.status === 200)!.json()) as { check: string };
    expect(await (await owner.get()).json()).toEqual(winner);

    expect((await owner.put("later_value")).status).toBe(409);
    expect(await (await owner.get()).json()).toEqual(winner);

    expect(await (await other.get()).json()).toEqual({ check: null });
    expect(await (await other.put("other_user")).json()).toEqual({ check: "other_user" });
    expect(await (await owner.get()).json()).toEqual(winner);
  });
});
