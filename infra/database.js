import pg from "pg";

const { Client } = pg;

function getEnvironment() {
  const vercelEnv = process.env.VERCEL_ENV?.trim().toLowerCase();

  if (
    vercelEnv === "production" ||
    vercelEnv === "preview" ||
    vercelEnv === "development"
  ) {
    return vercelEnv;
  }

  const nodeEnv = process.env.NODE_ENV?.trim().toLowerCase();

  if (nodeEnv === "production") {
    return "production";
  }

  if (nodeEnv === "test") {
    return "test";
  }

  return "development";
}

function isHostedEnvironment(environment) {
  return environment === "production" || environment === "preview";
}

function isLocalHost(host) {
  if (!host) {
    return false;
  }

  const normalizedHost = host.replace(/^\[|\]$/g, "").toLowerCase();
  return (
    normalizedHost === "localhost" ||
    normalizedHost === "127.0.0.1" ||
    normalizedHost === "::1"
  );
}

function getHostFromConnectionString(connectionString) {
  try {
    return new URL(connectionString).hostname;
  } catch {
    return undefined;
  }
}

function normalizeConnectionStringForCustomCA(connectionString) {
  try {
    const url = new URL(connectionString);
    if (url.searchParams.get("sslmode") === "disable") {
      return connectionString;
    }

    url.searchParams.delete("sslmode");
    url.searchParams.delete("ssl");
    return url.toString();
  } catch {
    return connectionString;
  }
}

function getSSLValues({ host, environment = getEnvironment() } = {}) {
  const postgresCa = process.env.POSTGRES_CA?.trim();

  if (postgresCa) {
    return {
      ca: postgresCa.replace(/\\n/g, "\n"),
    };
  }

  if (process.env.POSTGRES_SSL === "true") {
    return true;
  }

  if (process.env.POSTGRES_SSL === "false") {
    return false;
  }

  if (isLocalHost(host)) {
    return false;
  }

  return isHostedEnvironment(environment);
}

function getClientConfig() {
  const environment = getEnvironment();
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl) {
    const host = getHostFromConnectionString(databaseUrl);
    const connectionString = process.env.POSTGRES_CA?.trim()
      ? normalizeConnectionStringForCustomCA(databaseUrl)
      : databaseUrl;

    return {
      connectionString,
      ssl: getSSLValues({ host, environment }),
    };
  }

  const host = process.env.POSTGRES_HOST;

  return {
    host,
    port: process.env.POSTGRES_PORT
      ? Number(process.env.POSTGRES_PORT)
      : undefined,
    user: process.env.POSTGRES_USER,
    database: process.env.POSTGRES_DB,
    password: process.env.POSTGRES_PASSWORD,
    ssl: getSSLValues({ host, environment }),
  };
}

async function getNewClient() {
  const client = new Client(getClientConfig());

  await client.connect();
  return client;
}

async function query(queryObject) {
  let client;

  try {
    client = await getNewClient();
    return await client.query(queryObject);
  } catch (error) {
    console.error(error);
    throw error;
  } finally {
    await client?.end();
  }
}

const database = {
  query,
  getNewClient,
  getClientConfig,
  getEnvironment,
};

export default database;
