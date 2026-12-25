import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { dashboardAccess } from "../utils/dashboardAccess.js";

test("dashboard access keeps analytics gated until a user is authenticated", () => {
  assert.equal(dashboardAccess("loading", null), "loading");
  assert.equal(dashboardAccess("error", null), "error");
  assert.equal(dashboardAccess("guest", null), "guest");
  assert.equal(dashboardAccess("authenticated", null), "guest");
  assert.equal(dashboardAccess("authenticated", { id: "user" }), "ready");
});

test("dashboard layout shell unconditionally includes the route children", () => {
  const source = readFileSync(
    new URL("../components/DashboardShell.js", import.meta.url),
    "utf8",
  );
  const file = ts.createSourceFile(
    "DashboardShell.jsx",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JSX,
  );
  const shell = file.statements.find(
    (node) =>
      ts.isFunctionDeclaration(node) && node.name?.text === "DashboardShell",
  );
  assert.ok(shell?.body);
  const returns = shell.body.statements.filter(ts.isReturnStatement);
  assert.equal(
    returns.length,
    1,
    "the layout must not return before rendering the route slot",
  );
  let routeSlot = null;
  function visit(node) {
    if (
      ts.isJsxExpression(node) &&
      node.expression &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "children"
    )
      routeSlot = node;
    ts.forEachChild(node, visit);
  }
  visit(returns[0]);
  assert.ok(routeSlot, "the route slot must remain in the shell");
  for (
    let node = routeSlot.parent;
    node && node !== returns[0];
    node = node.parent
  ) {
    assert.equal(
      ts.isConditionalExpression(node) || ts.isBinaryExpression(node),
      false,
      "the route slot must not be conditional",
    );
  }
});
