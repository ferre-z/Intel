import { test } from "node:test";
import assert from "node:assert";
import { SECTORS, pickSector, classifyMany } from "./classifier.js";

test("SECTORS matches config exactly", () => {
  assert.deepStrictEqual(SECTORS, ["AI", "Physical AI", "Technology startups", "Stocks", "Politics", "Finance", "Relevant all-round news", "Science"]);
});

test("pickSector falls back to all-round on unknown", () => {
  assert.strictEqual(pickSector("DefinitelyNotASector"), "Relevant all-round news");
  assert.strictEqual(pickSector("stocks"), "Stocks");
});

test("classifyMany maps ids to validated sectors", async () => {
  const chatJson = async <T>(): Promise<T> => ({ a1: "AI", a2: "BogusSector", a3: "science" }) as T;
  const map = await classifyMany(
    [
      { id: "a1", title: "NVIDIA beats earnings", summary: "s" },
      { id: "a2", title: "Apple iPhone", summary: "s" },
      { id: "a3", title: "SpaceX launch", summary: "s" },
    ],
    chatJson,
  );
  assert.strictEqual(map.get("a1"), "AI");
  assert.strictEqual(map.get("a2"), "Relevant all-round news");
  assert.strictEqual(map.get("a3"), "Science");
});