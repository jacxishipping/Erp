import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadSources, projectRoot } from "./helpers/source-loader.mjs";

test("shared form dialog renders an accessible titled native modal", () => {
  const sources = loadSources();
  const { FormDialog } = sources.load("components/FormDialog.tsx");
  const html = renderToStaticMarkup(
    React.createElement(
      FormDialog,
      { title: "Add Record", closeLabel: "Close", onClose: () => {} },
      React.createElement("form", null, "Form fields")
    )
  );

  assert.ok(html.includes("<dialog"));
  assert.ok(html.includes('aria-label="Add Record"'));
  assert.ok(html.includes("form-dialog-header"));
  assert.ok(html.includes('aria-label="Close"'));
  assert.ok(html.includes("Form fields"));
});

test("primary creation flows use the shared modal instead of inline expansion panels", () => {
  for (const component of [
    "WeighbridgeModule.tsx",
    "ExtractionModule.tsx",
    "ProcessingInventoryModule.tsx",
    "FinanceSalesModule.tsx",
    "HrHseModule.tsx",
  ]) {
    const source = fs.readFileSync(`${projectRoot}src/components/${component}`, "utf8");
    assert.ok(source.includes("<FormDialog"), `${component} should use FormDialog`);
  }
});
