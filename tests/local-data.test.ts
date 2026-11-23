import assert from "node:assert/strict";
import test from "node:test";
import { clearLocalData, LOCAL_DATA_KEYS } from "../src/lib/storage/local-data";

test("deleting local data removes learner data and keeps display preferences", () => {
  const data = new Map<string, string>([...LOCAL_DATA_KEYS.map(key => [key, "{}"] as const), ["certprep.theme", "dark"], ["certprep.shortcuts", "on"]]);
  clearLocalData({ removeItem: key => { data.delete(key); } });
  assert.deepEqual([...data.keys()], ["certprep.theme", "certprep.shortcuts"]);
});
