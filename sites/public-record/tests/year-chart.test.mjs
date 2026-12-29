import assert from "node:assert/strict";
import test from "node:test";
import { axisSteps, everyYear } from "../js/year-chart.js";

test("the axis uses whole numbers and reaches the highest count", () => {
  for (const [highest, steps] of [[1, [0, 1]], [3, [0, 1, 2, 3]], [7, [0, 2, 4, 6, 8]], [66, [0, 20, 40, 60, 80]], [450, [0, 200, 400, 600]]]) assert.deepEqual(axisSteps(highest), steps, String(highest));
});

test("a year without records is a gap, and older years are counted, not dropped", () => {
  const { columns, earlier } = everyYear([{ year: 1979, total: 4 }, { year: 2024, total: 2 }, { year: 2026, total: 1 }], 2026);
  assert.deepEqual([columns.length, columns.at(-2), earlier], [25, { year: 2025, total: 0 }, 4]);
  assert.equal(everyYear([{ year: 2025, total: 2 }], 2026, 2020).columns.length, 7);
});
