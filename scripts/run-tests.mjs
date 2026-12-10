import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const envFilePath = path.resolve(process.cwd(), ".env.development");
if (existsSync(envFilePath)) {
  process.loadEnvFile(envFilePath);
}

const { default: database } = await import("../infra/database.js");

async function waitForPostgres(retries = 10, intervalMs = 500) {
  let lastError;

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await database.query("SELECT 1;");
      return;
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await delay(intervalMs);
      }
    }
  }

  const host = process.env.POSTGRES_HOST ?? "localhost";
  const port = process.env.POSTGRES_PORT ?? "5432";
  throw new Error(
    `Não foi possível conectar ao PostgreSQL em ${host}:${port}. Execute "npm run services:up" antes de rodar os testes. Detalhe: ${lastError?.message ?? lastError}`,
  );
}

function getAvailablePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(address.port));
    });
  });
}

async function isServerResponding(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return response.status > 0;
  } catch {
    return false;
  }
}

async function waitForWebServer(
  url,
  serverProcess,
  getLogs,
  timeoutMs = 45000,
) {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) {
      throw new Error(
        `O servidor Next.js encerrou prematuramente (código ${serverProcess.exitCode}).\n${getLogs()}`,
      );
    }

    if (await isServerResponding(url)) {
      return;
    }

    await delay(300);
  }

  throw new Error(
    `Tempo esgotado aguardando o servidor Next.js em ${url}.\n${getLogs()}`,
  );
}

function stopServerProcess(serverProcess) {
  if (!serverProcess || serverProcess.exitCode !== null) {
    return;
  }

  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(serverProcess.pid), "/t", "/f"], {
      stdio: "ignore",
    });
  } else {
    serverProcess.kill("SIGTERM");
  }
}

async function startWebServer() {
  const devLockPath = path.resolve(process.cwd(), ".next", "dev", "lock");
  const defaultDevUrl = "http://127.0.0.1:3000";

  if (existsSync(devLockPath) && (await isServerResponding(defaultDevUrl))) {
    return { baseUrl: defaultDevUrl, serverProcess: null };
  }

  const port = await getAvailablePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const nextBin = path.resolve(
    process.cwd(),
    "node_modules",
    "next",
    "dist",
    "bin",
    "next",
  );

  let serverLogs = "";
  const serverProcess = spawn(
    process.execPath,
    [nextBin, "dev", "--hostname", "127.0.0.1", "--port", String(port)],
    {
      env: {
        ...process.env,
        NEXT_TELEMETRY_DISABLED: "1",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  serverProcess.stdout?.on("data", (chunk) => {
    serverLogs += chunk.toString();
  });
  serverProcess.stderr?.on("data", (chunk) => {
    serverLogs += chunk.toString();
  });

  try {
    await waitForWebServer(baseUrl, serverProcess, () => serverLogs);
    return { baseUrl, serverProcess };
  } catch (error) {
    stopServerProcess(serverProcess);
    throw error;
  }
}

async function run() {
  await waitForPostgres();

  let baseUrl = process.env.TEST_BASE_URL;
  let serverProcess = null;

  if (!baseUrl) {
    const started = await startWebServer();
    baseUrl = started.baseUrl;
    serverProcess = started.serverProcess;
  }

  const extraArgs = process.argv.slice(2);
  const vitestBin = path.resolve(
    process.cwd(),
    "node_modules",
    "vitest",
    "vitest.mjs",
  );

  const handleSignal = () => {
    stopServerProcess(serverProcess);
    process.exit(130);
  };
  process.on("SIGINT", handleSignal);
  process.on("SIGTERM", handleSignal);

  try {
    const testResult = spawnSync(
      process.execPath,
      [vitestBin, "run", ...extraArgs],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          TEST_BASE_URL: baseUrl,
        },
      },
    );

    process.exitCode = testResult.status ?? 1;
  } finally {
    process.off("SIGINT", handleSignal);
    process.off("SIGTERM", handleSignal);
    stopServerProcess(serverProcess);
  }
}

run().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
