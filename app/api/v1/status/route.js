import { NextResponse } from "next/server";
import database from "../../../../infra/database";

export const dynamic = "force-dynamic";

export async function GET() {
  const updatedAt = new Date().toISOString();
  const databaseName = process.env.POSTGRES_DB;

  try {
    const databaseStatusResult = await database.query({
      text: `
        SELECT
          current_setting('server_version') AS version,
          current_setting('max_connections')::int AS max_connections,
          count(*)::int AS opened_connections
        FROM pg_stat_activity
        WHERE datname = $1;
      `,
      values: [databaseName],
    });

    const { version, max_connections, opened_connections } =
      databaseStatusResult.rows[0];

    return NextResponse.json(
      {
        updated_at: updatedAt,
        dependencies: {
          database: {
            version,
            max_connections,
            opened_connections,
          },
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch {
    return NextResponse.json(
      {
        error: "Internal Server Error",
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }
}
