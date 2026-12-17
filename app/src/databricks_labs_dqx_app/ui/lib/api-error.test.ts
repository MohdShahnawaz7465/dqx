import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { extractApiError } from "./api-error";

const UI_ROOT = path.resolve(import.meta.dirname, "..");

function collectUiSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectUiSourceFiles(fullPath));
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx)$/.test(entry.name)
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("extractApiError", () => {
  test("returns a string FastAPI error detail", () => {
    const error = { response: { data: { detail: "Warehouse not found." } } };

    expect(extractApiError(error, "Fallback")).toBe("Warehouse not found.");
  });

  test("returns the summary from a structured FastAPI error detail", () => {
    const error = {
      response: {
        data: {
          detail: {
            code: "warehouse_permissions_missing",
            summary: "The app service principal needs CAN_USE on the SQL warehouse.",
            instructions: ["Grant CAN_USE to the app service principal."],
          },
        },
      },
    };

    expect(extractApiError(error, "Couldn't save compute settings.")).toBe(
      "The app service principal needs CAN_USE on the SQL warehouse.",
    );
  });

  test("returns the fallback for an undefined error", () => {
    expect(extractApiError(undefined, "Couldn't save compute settings.")).toBe(
      "Couldn't save compute settings.",
    );
  });

  test("returns the fallback for a null error", () => {
    expect(extractApiError(null, "Couldn't save compute settings.")).toBe(
      "Couldn't save compute settings.",
    );
  });

  test("returns the fallback when a structured detail has no string summary", () => {
    const error = { response: { data: { detail: { code: "conflict", summary: null } } } };

    expect(extractApiError(error, "Fallback")).toBe("Fallback");
  });

  test("returns the fallback for blank string details or blank structured summaries", () => {
    expect(extractApiError({ response: { data: { detail: "   " } } }, "Fallback")).toBe("Fallback");
    expect(
      extractApiError({ response: { data: { detail: { code: "err", summary: "  " } } } }, "Fallback"),
    ).toBe("Fallback");
  });

  test("returns the fallback for FastAPI validation error arrays instead of [object Object]", () => {
    const error = { response: { data: { detail: [{ loc: ["body", "name"], msg: "Field required" }] } } };

    expect(extractApiError(error, "Fallback")).toBe("Fallback");
  });

  test("no Studio UI component defines duplicate local extractApiError or unsafe string-only detail casts", () => {
    const offenders: string[] = [];
    for (const file of collectUiSourceFiles(UI_ROOT)) {
      const rel = path.relative(UI_ROOT, file).replace(/\\/g, "/");
      if (rel === "lib/api-error.ts") continue;
      const content = fs.readFileSync(file, "utf8");
      if (/function\s+extractApiError\s*\(/.test(content) || /detail\?:\s*string/.test(content)) {
        offenders.push(rel);
      }
    }

    expect(offenders).toEqual([]);
  });
});
