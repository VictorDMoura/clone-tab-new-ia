import { describe, expect, test } from "vitest";
import database from "../../../../../infra/database.js";

const baseUrl = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

describe("GET /api/v1/status", () => {
  test("retorna data/hora atual e status real do banco de dados", async () => {
    const beforeRequest = Date.now();
    const response = await fetch(`${baseUrl}/api/v1/status`);
    const afterRequest = Date.now();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/application\/json/i);

    const responseBody = await response.json();

    expect(typeof responseBody.updated_at).toBe("string");
    const parsedUpdatedAt = new Date(responseBody.updated_at);
    expect(responseBody.updated_at).toBe(parsedUpdatedAt.toISOString());
    expect(parsedUpdatedAt.getTime()).toBeGreaterThanOrEqual(
      beforeRequest - 1000,
    );
    expect(parsedUpdatedAt.getTime()).toBeLessThanOrEqual(afterRequest + 1000);

    const expectedEnvironment = process.env.VERCEL_ENV || "development";
    expect(responseBody.environment).toBe(expectedEnvironment);

    const dbStatus = responseBody.dependencies?.database;
    expect(dbStatus).toBeDefined();
    expect(dbStatus.version).toBe("19.0");
    expect(Number.isInteger(dbStatus.max_connections)).toBe(true);
    expect(dbStatus.max_connections).toBe(100);
    expect(Number.isInteger(dbStatus.opened_connections)).toBe(true);
    expect(dbStatus.opened_connections).toBeGreaterThanOrEqual(1);
  });

  test("reflete alterações nas conexões abertas do banco real sem vazar conexões", async () => {
    const initialResponse = await fetch(`${baseUrl}/api/v1/status`);
    expect(initialResponse.status).toBe(200);
    const initialBody = await initialResponse.json();
    const baselineConnections =
      initialBody.dependencies.database.opened_connections;

    const extraClient = await database.getNewClient();

    try {
      const duringResponse = await fetch(`${baseUrl}/api/v1/status`);
      expect(duringResponse.status).toBe(200);
      const duringBody = await duringResponse.json();

      expect(duringBody.dependencies.database.opened_connections).toBe(
        baselineConnections + 1,
      );
    } finally {
      await extraClient.end();
    }

    const finalResponse = await fetch(`${baseUrl}/api/v1/status`);
    expect(finalResponse.status).toBe(200);
    const finalBody = await finalResponse.json();

    expect(finalBody.dependencies.database.opened_connections).toBe(
      baselineConnections,
    );
  });
});
