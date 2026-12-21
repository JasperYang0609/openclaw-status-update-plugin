import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import entry from "../index.js";

const read = file => JSON.parse(readFileSync(new URL("../" + file, import.meta.url)));
const route = {channel: "discord", to: "channel:example", accountId: "test", threadId: "thread-a"};
function make(ctx, adapter) {
  let tool;
  const calls = [];
  entry.register({
    registerTool(factory) { tool = factory(ctx); },
    runtime: {channel: {outbound: {loadAdapter: async channel => {
      assert.equal(channel, "discord");
      return adapter ?? {sendText: async input => { calls.push(input); return {messageId: "demo"}; }};
    }}}},
  });
  return {tool, calls};
}
test("package, manifest, exported tool and schema agree", () => {
  const pkg = read("package.json"), manifest = read("openclaw.plugin.json");
  assert.equal(pkg.version, manifest.version);
  assert.equal(entry.id, manifest.id);
  assert.deepEqual(Object.keys(pkg.dependencies ?? {}), []);
  const {tool} = make({});
  assert.deepEqual(manifest.contracts.tools, [tool.name]);
  assert.deepEqual(tool.parameters.required, ["message"]);
  assert.equal(tool.parameters.additionalProperties, false);
  assert.equal(tool.parameters.properties.message.type, "string");
});
test("one delivery to the bound thread, never a parameter-selected target", async () => {
  const {tool, calls} = make({deliveryContext: route});
  await tool.execute("test", {message: "驗收完成", to:"channel:other"});
  assert.equal(calls.length, 1);
  assert.equal(calls[0].to, route.to);
  assert.equal(calls[0].threadId, route.threadId);
  assert.equal(calls[0].accountId, route.accountId);
  assert.equal(calls[0].text, "狀態更新：驗收完成");
});
test("no route, invalid input and absent adapter cannot send", async () => {
  for (const [ctx,msg,adapter] of [[{},"ok"],[{deliveryContext:route},"  "],[{deliveryContext:route},null],[{deliveryContext:route},{}],[{deliveryContext:route},"ok",{}]]) {
    const {tool,calls}=make(ctx,adapter);
    assert.equal((await tool.execute("test",{message:msg})).isError,true);
    assert.equal(calls.length,0);
  }
});
