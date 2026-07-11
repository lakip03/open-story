// ponytail: smoke test — replaced by real suites in later plans
import { expect, test } from "vitest";
import { createEditor } from "../src/lib/editor/setup";

test("createEditor is exported as a function", () => {
  expect(typeof createEditor).toBe("function");
});
