import pg from "pg";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import database from "../../../infra/database.js";

const ENV_KEYS = [
  "DATABASE_URL",
  "POSTGRES_HOST",
  "POSTGRES_PORT",
  "POSTGRES_USER",
  "POSTGRES_DB",
  "POSTGRES_PASSWORD",
  "POSTGRES_SSL",
  "POSTGRES_CA",
  "VERCEL_ENV",
  "NODE_ENV",
];

describe("database.getClientConfig", () => {
  const originalEnv = {};

  beforeEach(() => {
    for (const key of ENV_KEYS) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  test("prefere DATABASE_URL quando ela e as credenciais separadas estão definidas", () => {
    process.env.DATABASE_URL =
      "  postgresql://neon_user:neon_pass@ep-demo-pooler.us-east-2.aws.neon.tech:5432/neondb?sslmode=require&channel_binding=require  ";
    process.env.POSTGRES_HOST = "localhost";
    process.env.POSTGRES_PORT = "5432";
    process.env.POSTGRES_USER = "local_user";
    process.env.POSTGRES_DB = "local_db";
    process.env.POSTGRES_PASSWORD = "local_password";
    process.env.NODE_ENV = "production";

    const config = database.getClientConfig();

    expect(config).toEqual({
      connectionString:
        "postgresql://neon_user:neon_pass@ep-demo-pooler.us-east-2.aws.neon.tech:5432/neondb?sslmode=require&channel_binding=require",
      ssl: true,
    });

    const client = new pg.Client(config);
    expect(client.connectionParameters.host).toBe(
      "ep-demo-pooler.us-east-2.aws.neon.tech",
    );
    expect(client.connectionParameters.port).toBe(5432);
    expect(client.connectionParameters.user).toBe("neon_user");
    expect(client.connectionParameters.database).toBe("neondb");
    expect(client.connectionParameters.ssl).toBeTruthy();
  });

  test("usa as credenciais separadas quando DATABASE_URL não existe ou está vazia", () => {
    process.env.DATABASE_URL = "   ";
    process.env.POSTGRES_HOST = "localhost";
    process.env.POSTGRES_PORT = "5432";
    process.env.POSTGRES_USER = "local_user";
    process.env.POSTGRES_DB = "local_db";
    process.env.POSTGRES_PASSWORD = "local_password";
    process.env.NODE_ENV = "development";

    const config = database.getClientConfig();

    expect(config).toEqual({
      host: "localhost",
      port: 5432,
      user: "local_user",
      database: "local_db",
      password: "local_password",
      ssl: false,
    });
  });

  test("habilita SSL em produção para DATABASE_URL remota mesmo sem sslmode na URL", () => {
    process.env.DATABASE_URL =
      "postgresql://neon_user:neon_pass@ep-demo.us-east-2.aws.neon.tech/neondb";
    process.env.NODE_ENV = "production";

    const config = database.getClientConfig();
    const client = new pg.Client(config);

    expect(config.ssl).toBe(true);
    expect(client.connectionParameters.ssl).toBe(true);
  });

  test("habilita SSL em desenvolvimento quando DATABASE_URL especifica sslmode=require", () => {
    process.env.DATABASE_URL =
      "postgresql://neon_user:neon_pass@ep-demo.us-east-2.aws.neon.tech/neondb?sslmode=require";
    process.env.NODE_ENV = "development";

    const config = database.getClientConfig();
    const client = new pg.Client(config);

    expect(config.ssl).toBe(false);
    expect(client.connectionParameters.ssl).toBeTruthy();
  });

  test("mantém SSL desabilitado para hosts locais mesmo em NODE_ENV=production", () => {
    process.env.NODE_ENV = "production";

    for (const host of ["localhost", "127.0.0.1", "[::1]"]) {
      process.env.DATABASE_URL = `postgres://local_user:local_password@${host}:5432/local_db`;

      const config = database.getClientConfig();
      const client = new pg.Client(config);

      expect(config.ssl).toBe(false);
      expect(client.connectionParameters.ssl).toBe(false);
    }
  });

  test("respeita sslmode=disable na DATABASE_URL mesmo em produção", () => {
    process.env.DATABASE_URL =
      "postgresql://user:pass@db.internal:5432/app?sslmode=disable";
    process.env.NODE_ENV = "production";

    const config = database.getClientConfig();
    const client = new pg.Client(config);

    expect(client.connectionParameters.ssl).toBe(false);
  });

  test("respeita POSTGRES_SSL explícito para habilitar ou desabilitar SSL", () => {
    process.env.DATABASE_URL =
      "postgres://local_user:local_password@localhost:5432/local_db";
    process.env.POSTGRES_SSL = "true";

    expect(database.getClientConfig().ssl).toBe(true);

    process.env.DATABASE_URL =
      "postgresql://neon_user:neon_pass@ep-demo.us-east-2.aws.neon.tech/neondb";
    process.env.NODE_ENV = "production";
    process.env.POSTGRES_SSL = "false";

    expect(database.getClientConfig().ssl).toBe(false);
  });

  test("preserva POSTGRES_CA customizado com DATABASE_URL usando sslmode=require", () => {
    process.env.DATABASE_URL =
      "postgresql://neon_user:neon_pass@ep-demo.us-east-2.aws.neon.tech/neondb?sslmode=require";
    process.env.POSTGRES_CA =
      "-----BEGIN CERTIFICATE-----\\nCERTDATA\\n-----END CERTIFICATE-----";

    const config = database.getClientConfig();
    const client = new pg.Client(config);

    expect(client.connectionParameters.ssl).toEqual({
      ca: "-----BEGIN CERTIFICATE-----\nCERTDATA\n-----END CERTIFICATE-----",
    });
  });

  test("habilita SSL em produção quando usa credenciais separadas com host remoto", () => {
    process.env.POSTGRES_HOST = "ep-demo.us-east-2.aws.neon.tech";
    process.env.POSTGRES_PORT = "5432";
    process.env.POSTGRES_USER = "neon_user";
    process.env.POSTGRES_DB = "neondb";
    process.env.POSTGRES_PASSWORD = "neon_pass";
    process.env.NODE_ENV = "production";

    const config = database.getClientConfig();

    expect(config.ssl).toBe(true);
  });

  test("reconhece o ambiente pela VERCEL_ENV com prioridade sobre NODE_ENV", () => {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "preview";
    expect(database.getEnvironment()).toBe("preview");

    process.env.VERCEL_ENV = "production";
    expect(database.getEnvironment()).toBe("production");

    process.env.VERCEL_ENV = "development";
    expect(database.getEnvironment()).toBe("development");

    delete process.env.VERCEL_ENV;
    process.env.NODE_ENV = "production";
    expect(database.getEnvironment()).toBe("production");

    process.env.NODE_ENV = "test";
    expect(database.getEnvironment()).toBe("test");

    delete process.env.NODE_ENV;
    expect(database.getEnvironment()).toBe("development");
  });

  test("usa VERCEL_ENV para decidir SSL automático em preview, produção e desenvolvimento", () => {
    process.env.DATABASE_URL =
      "postgresql://neon_user:neon_pass@ep-demo.us-east-2.aws.neon.tech/neondb";

    process.env.NODE_ENV = "development";
    process.env.VERCEL_ENV = "preview";
    expect(database.getClientConfig().ssl).toBe(true);

    process.env.VERCEL_ENV = "production";
    expect(database.getClientConfig().ssl).toBe(true);

    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "development";
    expect(database.getClientConfig().ssl).toBe(false);
  });
});
