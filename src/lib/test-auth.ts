import { NextRequest } from "next/server";

const TEST_TOOLS_SECRET = process.env.TEST_TOOLS_SECRET ?? "dev-only-insecure-secret";

/**
 * The assignment explicitly requires that "ordinary visitors" cannot use the
 * test tools (e.g. to activate subscriptions for free). Every /api/test-tools
 * route checks this header; the /test-tools page asks for the key once and
 * keeps it in sessionStorage so it isn't re-typed per click.
 */
export function isAuthorizedTestRequest(req: NextRequest): boolean {
  const provided = req.headers.get("x-test-secret");
  return Boolean(provided) && provided === TEST_TOOLS_SECRET;
}

export function unauthorizedResponse() {
  return Response.json({ error: "Unauthorized: missing or invalid x-test-secret header" }, { status: 401 });
}
