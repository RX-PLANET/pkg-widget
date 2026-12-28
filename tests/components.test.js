import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { createServer } from "vite";

// 只编译本地 SFC，调用真实的 Options API 方法，不挂载示例站。
Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => "zh-CN" },
});
const server = await createServer({
    server: { middlewareMode: true, watch: null },
    optimizeDeps: { noDiscovery: true },
    ssr: { noExternal: ["@2kog/pkg-common"] },
});
const load = async (name) =>
    (await server.ssrLoadModule("/src/components/common/" + name + ".vue")).default;
const Upload = await load("upload-image");
const Payment = await load("payment");
const LanguageDropdown = await load("language-dropdown");
await server.close();

test("language dropdown displays the host locale and falls back to its code", () => {
    const vm = instance(LanguageDropdown, { lang: "zh-CN" });
    const name = () => LanguageDropdown.computed.languageName.call(vm);
    assert.equal(name(), "简体中文");
    vm.lang = "en-US";
    assert.equal(name(), "English");
    vm.lang = "unknown";
    assert.equal(name(), "unknown");
});

function instance(component, props) {
    const events = [];
    return {
        ...component.data.call(props),
        ...component.methods,
        ...props,
        events,
        $emit: (...args) => events.push(args),
    };
}

function uploader(uploadFn) {
    return instance(Upload, {
        uploadFn,
        domain: "https://cdn.invalid/",
        size: [80, 80],
        defaultAvatar: "fallback",
        $refs: { uploadInput: { files: [{ name: "avatar.png" }], value: "avatar.png" } },
    });
}

test("上传与父表单回填使用相同预览地址，移除仍回传空字符串", async () => {
    for (const url of ["a.png", "https://cdn.invalid/a.png?sig=x", "//cdn.invalid/a", "data:image/png;base64,AA=="]) {
        const vm = uploader(async (file) => {
            assert.equal(file.name, "avatar.png");
            return { data: { data: url } };
        });
        const target = vm.$refs.uploadInput;
        await vm.add({ target });
        assert.deepEqual(vm.events, [["update", url]]);
        const preview = vm.data;
        if (url === "a.png") {
            assert.match(preview, /^https:\/\/cdn\.invalid\/a\.png\?x-oss-process=.*w_160,h_160/);
        } else {
            assert.equal(preview, url);
        }
        Upload.watch.url.handler.call(vm, url);
        assert.equal(vm.data, preview);
        vm.remove();
        assert.equal(vm.data, "");
        assert.deepEqual(vm.events[1], ["update", ""]);
        Upload.watch.url.handler.call(vm, "");
        assert.equal(vm.data, "fallback");
    }
});

test("同步错误、拒绝、空响应均复位并允许同一文件重试", async () => {
    const error = new Error("upload failed");
    for (const fail of [() => { throw error; }, () => Promise.reject(error), async () => ({ data: { data: "" } })]) {
        const vm = uploader(fail);
        const target = vm.$refs.uploadInput;
        await vm.add({ target: { files: [] } });
        assert.deepEqual(vm.events, []);
        await vm.add({ target });
        assert.equal(vm.loading, false);
        assert.equal(target.value, "");
        assert.equal(vm.events.length, 1);
        assert.equal(vm.events[0][0], "error");
        assert.ok(vm.events[0][1] instanceof Error);
        vm.uploadFn = async () => ({ data: { data: "retry.png" } });
        await vm.add({ target });
        assert.deepEqual(vm.events[1], ["update", "retry.png"]);
    }
});

function payment(t, api) {
    t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
    return instance(Payment, {
        api,
        orderParams: { count: 1 },
        defaultPaymentType: "wepay",
        actualPayChannel: "wepay",
    });
}

test("慢订单和支付请求不重叠，成功只通知一次", async (t) => {
    const order = Promise.withResolvers();
    const status = Promise.withResolvers();
    const calls = [];
    const vm = payment(t, {
        createOrder: async () => ({ id: 10 }),
        getOrderStatus: (id) => { calls.push(id); return order.promise; },
        getPaymentQRCode: async () => ({ qrcode: "qr" }),
        queryPaymentStatus: (id) => { calls.push(id); return status.promise; },
    });
    await vm.startPaymentProcess();
    t.mock.timers.tick(6000);
    assert.deepEqual(calls, [10]);
    order.resolve({ status: 2, payment_id: 20, total_amount: 30 });
    await new Promise(setImmediate);
    assert.equal(vm.qrcode, "qr");
    t.mock.timers.tick(9000);
    assert.deepEqual(calls, [10, 20]);
    status.resolve({ status: 1 });
    await new Promise(setImmediate);
    t.mock.timers.tick(499);
    assert.deepEqual(vm.events, []);
    t.mock.timers.tick(9000);
    assert.deepEqual(vm.events, [["success", { paymentId: 20, orderId: 10 }]]);
    assert.deepEqual(calls, [10, 20]);
});

test("重置后忽略旧响应，卸载后取消延迟通知", async (t) => {
    const vm = payment(t, { queryPaymentStatus: async () => ({ status: 1 }) });
    vm.startPaymentPolling();
    t.mock.timers.tick(3000);
    vm.resetPaymentState();
    await new Promise(setImmediate);
    assert.equal(vm.paymentSuccess, false);
    vm.startPaymentPolling();
    t.mock.timers.tick(3000);
    await new Promise(setImmediate);
    assert.equal(vm.paymentSuccess, true);
    Payment.beforeUnmount.call(vm);
    t.mock.timers.tick(1000);
    assert.deepEqual(vm.events, []);
});

test("发布清单保留所有源码路径，排除环境配置、构建和测试文件", () => {
    const [pkg] = JSON.parse(execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts", "--offline"]));
    const paths = new Set(pkg.files.map(({ path }) => path));
    for (const file of readdirSync("src", { recursive: true, withFileTypes: true })) {
        if (file.isFile() && !file.name.startsWith(".")) {
            const path = file.parentPath + "/" + file.name;
            assert.ok(paths.has(path), path);
        }
    }
    for (const path of paths) {
        assert.ok(path.startsWith("src/") || ["README.md", "package.json"].includes(path), path);
    }
});

test("切换支付方式后忽略旧二维码，卸载后忽略未完成的下单", async (t) => {
    const old = Promise.withResolvers();
    const vm = payment(t, {
        getPaymentQRCode: (_, channel) => channel === "wepay" ? old.promise : "new",
        createOrder: async () => ({ id: 99 }),
    });
    vm.paymentId = 1;
    const previous = vm.getPaymentQrcode();
    vm.actualPayChannel = "alipay_pc";
    await vm.switchPay("alipay");
    old.resolve("old");
    await previous;
    assert.equal(vm.qrcode, "new");
    assert.deepEqual(vm.events, [["payment-type-change", "alipay"]]);
    const pending = vm.startPaymentProcess();
    Payment.beforeUnmount.call(vm);
    await pending;
    assert.equal(vm.pendingOrderId, null);
    assert.equal(vm.orderPollingTimer, null);
    assert.equal(vm.paymentPollingTimer, null);
});
