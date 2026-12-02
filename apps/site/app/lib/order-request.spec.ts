import { describe, expect, it } from "vitest";

import { loadOrderRequest, saveOrderRequest, stepErrors, validateDetails, type OrderRequest } from "./order-request";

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
    storage.setItem("mg-order-request-v2", "{oops");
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
