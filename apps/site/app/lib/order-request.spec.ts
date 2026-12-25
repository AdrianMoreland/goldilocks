import { describe, expect, it } from "vitest";

import { loadOrderRequest, saveOrderRequest, sendOrderRequest, stepErrors, validateDetails, type OrderRequest } from "./order-request";

const valid = { name: "Jane Murphy", email: "jane@example.ie", phone: "+353 87 123 4567", branch: "DU" as const, notes: "", paymentAck: true as const, terms: true as const };

describe("validateDetails", () => {
  it("accepts complete details", () => {
    expect(validateDetails(valid).ok).toBe(true);
  });
  it("reports each bad field", () => {
    const result = validateDetails({ name: "J", email: "nope", phone: "abc", branch: undefined, notes: "", paymentAck: undefined, terms: undefined });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["branch", "email", "name", "paymentAck", "phone", "terms"]);
  });
  it("checks one folding step at a time", () => {
    const partial = { name: "Jane Murphy", email: "nope", phone: "+353 87 123 4567" };
    expect(Object.keys(stepErrors(partial, "details"))).toEqual(["email"]);
    expect(Object.keys(stepErrors(partial, "collection"))).toEqual(["branch"]);
    expect(Object.keys(stepErrors(partial, "payment"))).toEqual(["paymentAck"]);
    expect(stepErrors(valid, "review")).toEqual({});
  });
  it("rejects an unknown branch", () => {
    expect(validateDetails({ ...valid, branch: "BC" as never }).ok).toBe(false);
  });
  it("requires accepting the terms", () => {
    expect(validateDetails({ ...valid, terms: undefined }).ok).toBe(false);
  });
  it("trims the values it keeps", () => {
    const result = validateDetails({ ...valid, name: "  Jane Murphy ", email: " jane@example.ie " });
    expect(result.ok && result.data.name).toBe("Jane Murphy");
    expect(result.ok && result.data.email).toBe("jane@example.ie");
  });
});

describe("order request storage", () => {
  const request: OrderRequest = {
    reference: "MG-261202-ABCD",
    createdAt: "2026-12-02T10:00:00.000Z",
    spotAsOf: "2026-12-02T09:59:00.000Z",
    customer: { name: "Jane", email: "jane@example.ie", phone: "0871234567", notes: "" },
    branch: "CO",
    paymentMethod: "cash",
    readyBy: "2026-12-07T12:00:00.000Z",
    lines: [{ name: "1 oz Gold Bar", quantity: 1, unitPrice: 3465, lineTotal: 3465 }],
    indicativeTotal: 3465,
    placedWhileClosed: false,
  };
  const memory = () => {
    const data: Record<string, string> = {};
    return { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v) };
  };

  it("round-trips a request", () => {
    const storage = memory();
    saveOrderRequest(request, storage);
    expect(loadOrderRequest(storage)).toEqual(request);
  });
  it("does not throw when storage is blocked", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(saveOrderRequest(request, blocked)).toBe(false);
    expect(loadOrderRequest(blocked)).toBeNull();
  });
  it("returns null for nothing stored or damaged data", () => {
    const storage = memory();
    expect(loadOrderRequest(storage)).toBeNull();
    storage.setItem("mg-order-request-v3", "{oops");
    expect(loadOrderRequest(storage)).toBeNull();
  });
});

describe("payment method", () => {
  it("defaults to bank transfer, also for requests stored before it existed", () => {
    const stored = { reference: "MG-1", createdAt: "x", spotAsOf: "x", customer: { name: "J", email: "j@x.ie", phone: "087", notes: "" }, branch: "DU", readyBy: null, lines: [], indicativeTotal: 1, placedWhileClosed: false };
    const storage = { getItem: () => JSON.stringify(stored) };
    expect(loadOrderRequest(storage)?.paymentMethod).toBe("bank");
  });
});

describe("sending", () => {
  const body = { reference: "MG-261224-ABCD", ...valid, paymentMethod: "bank" as const, lines: [{ productId: 1, quantity: 1 }] };
  const answering = (status: number, json: unknown) => (async () => new Response(JSON.stringify(json), { status })) as typeof fetch;
  const send = (fetcher: typeof fetch) => sendOrderRequest(body, fetcher, "https://api.test");

  it("is stored only when the server says so", async () => {
    expect(await send(answering(200, { stored: true, reference: body.reference, indicativeTotal: 1 }))).toBe("stored");
    expect(await send(answering(200, { stored: false, reference: null, indicativeTotal: null }))).toBe("not-sent");
  });
  it("posts the request to the public endpoint", async () => {
    let seen: { url: string; init?: RequestInit } | undefined;
    await send((async (url: string, init?: RequestInit) => {
      seen = { url, init };
      return new Response("{}", { status: 500 });
    }) as typeof fetch);
    expect(seen?.url).toBe("https://api.test/public/order-requests");
    expect(seen?.init?.method).toBe("POST");
    expect(JSON.parse(String(seen?.init?.body))).toEqual(body);
  });
  it("reads a refusal as not sent", async () => {
    for (const status of [400, 404, 429]) expect(await send(answering(status, {}))).toBe("not-sent");
  });
  it("cannot confirm a repeated reference, a server error, a broken answer or no answer", async () => {
    expect(await send(answering(409, {}))).toBe("unconfirmed");
    expect(await send(answering(502, {}))).toBe("unconfirmed");
    expect(await send(answering(200, { ok: true }))).toBe("unconfirmed");
    expect(
      await send((async () => {
        throw new TypeError("offline");
      }) as typeof fetch),
    ).toBe("unconfirmed");
  });
  it("sends nothing without an API", async () => {
    expect(await sendOrderRequest(body, answering(200, { stored: true, reference: "x", indicativeTotal: 1 }), "")).toBe("not-sent");
  });
});
