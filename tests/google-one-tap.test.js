import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "vite";

const server = await createServer({
    server: { middlewareMode: true, watch: null },
    optimizeDeps: { noDiscovery: true },
});
const component = (await server.ssrLoadModule("/src/components/common/google-one-tap.vue")).default;
await server.close();

const challenge = { client_id: "demo", nonce: "one-use", expires_in: 300 };

function instance(getChallenge = async () => challenge) {
    const events = [];
    return {
        ...component.data(),
        ...component.methods,
        enabled: true,
        getChallenge,
        events,
        $emit: (...args) => events.push(args),
    };
}

function browser(t, withSDK = true) {
    t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 5000 });
    const scripts = [];
    const calls = [];
    const id = {
        initialize(options) { calls.push(options); },
        prompt() { calls.push("prompt"); },
        cancel() { calls.push("cancel"); },
    };
    const fake = { isSecureContext: true, AbortController };
    fake.top = fake;
    const load = () => { fake.google = { accounts: { id } }; };
    if (withSDK) load();
    globalThis.window = fake;
    globalThis.document = {
        createElement() {
            const script = new EventTarget();
            script.remove = () => scripts.splice(scripts.indexOf(script), 1);
            return script;
        },
        head: { appendChild: el => scripts.push(el) },
        querySelector: () => scripts[0],
    };
    const vm = instance();
    t.after(() => {
        component.beforeUnmount.call(vm);
        delete globalThis.document;
        delete globalThis.window;
    });
    return { calls, id, scripts, load, vm };
}

test("SSR、嵌入页面、不安全页面以及禁用状态都不会请求 Google", async t => {
    assert.equal(component.render(), null);
    await instance().prompt();
    const { vm, scripts } = browser(t, false);
    vm.enabled = false;
    await vm.prompt();
    vm.enabled = true;
    window.isSecureContext = false;
    await vm.prompt();
    window.isSecureContext = true;
    window.top = {};
    await vm.prompt();
    assert.equal(scripts.length, 0);
    assert.equal(vm.events.length, 0);
});

test("同一页面只初始化一个 One Tap，用户确认只提交一次，保留原 nonce", async t => {
    const { calls, vm } = browser(t);
    const other = instance();
    await Promise.all([vm.prompt(), vm.prompt(), other.prompt()]);
    other.cancel();
    assert.equal(calls.length, 2);
    const { client_id, nonce, callback, auto_select } = calls[0];
    assert.deepEqual({ client_id, nonce, auto_select }, { client_id: "demo", nonce: "one-use", auto_select: false });
    assert.equal(calls[1], "prompt");
    callback({ credential: "original", nonce: "unexpected", select_by: "other" });
    callback({ credential: "duplicate" });
    assert.deepEqual(vm.events, [["credential", { credential: "original", nonce: "one-use" }]]);
    assert.deepEqual(other.events, []);
});

test("共享正在下载的 Google 脚本，原页面卸载后不再申请挑战", async t => {
    const { vm, scripts, calls, load } = browser(t, false);
    let requested = 0;
    const old = instance(() => { requested++; });
    const pending = old.prompt();
    component.beforeUnmount.call(old);
    const next = vm.prompt();
    assert.equal(scripts.length, 1);
    assert.equal(scripts[0].src, "https://accounts.google.com/gsi/client");
    load();
    scripts[0].dispatchEvent(new Event("load"));
    await Promise.all([pending, next]);
    assert.equal(requested, 0);
    assert.equal(calls[1], "prompt");
});

test("脚本超时或失败可重试，错误不携带请求和账号信息", async t => {
    const { vm, scripts, calls, load } = browser(t, false);
    const pending = vm.prompt();
    t.mock.timers.tick(10000);
    await pending;
    assert.equal(scripts.length, 0);
    const retry = vm.prompt();
    scripts[0].dispatchEvent(new Event("error"));
    await retry;
    assert.equal(scripts.length, 0);
    assert.deepEqual(vm.events, [["error", "sdk"], ["error", "sdk"]]);
    load();
    await vm.prompt();
    assert.equal(calls[1], "prompt");
});

test("切换登录方式会中断挑战，过期、已取消和旧页面回调均无效", async t => {
    const { vm, calls } = browser(t);
    const deferred = Promise.withResolvers();
    let signal;
    vm.getChallenge = options => { signal = options.signal; return deferred.promise; };
    const pending = vm.prompt();
    await new Promise(setImmediate);
    vm.enabled = false;
    component.watch.enabled.call(vm, false);
    assert.ok(signal.aborted);
    deferred.resolve(challenge);
    await pending;
    assert.deepEqual(calls, []);
    vm.enabled = true;
    vm.getChallenge = async () => challenge;
    await vm.prompt();
    const old = calls[0];
    component.deactivated.call(vm);
    assert.equal(calls.at(-1), "cancel");
    component.activated.call(vm);
    await new Promise(setImmediate);
    const current = calls.at(-2);
    assert.notEqual(current, old);
    old.callback({ credential: "stale" });
    t.mock.timers.tick(300000);
    current.callback({ credential: "expired" });
    assert.equal(calls.at(-1), "cancel");
    assert.deepEqual(vm.events, []);
});

test("无效挑战、请求中断以及 SDK 报错均能安全退出", async t => {
    const { vm, id, calls } = browser(t);
    vm.getChallenge = async () => ({ client_id: "demo" });
    await vm.prompt();
    vm.getChallenge = async () => { throw new Error("sensitive"); };
    await vm.prompt();
    assert.deepEqual(calls, []);
    vm.getChallenge = async () => challenge;
    id.prompt = () => { throw new Error("sensitive"); };
    id.cancel = () => { throw new Error("sensitive"); };
    await vm.prompt();
    assert.deepEqual(vm.events, [["error", "challenge"], ["error", "challenge"], ["error", "prompt"]]);
});
