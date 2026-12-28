# 公共组件接入与验证

## 宿主准备

按 [包清单](../../package.json) 安装依赖，结合 [Vite 配置](../../vite.config.js) 检查 Vue 插件、Less 和 csslab。上传样式依赖 csslab 的位置、尺寸等混入，示例通过 Less 的 `additionalData` 引入 csslab/base.less、csslab/reset.less 和 [项目变量](../../src/assets/css/var.less)。宿主已有 reset 时检查全局样式影响。Logo 使用 require，涉及 SVG 的组件要核对加载器返回的是 URL 还是 Vue 组件。

参考 [main.js](../../src/main.js) 注册 Element Plus、样式、图标和 [i18n](../../src/locale/index.js)。按需注册时别漏掉上传的 v-loading。组件均从 `@2kog/pkg-widget/src/components/common/` 下导入。

| 文件 | 职责与调用约定 |
| --- | --- |
| [card-header.vue](../../src/components/common/card-header.vue) | title 显示标题，right 具名插槽放操作 |
| [logo.vue](../../src/components/common/logo.vue) | 当前固定加载 iruxu.svg，传 app 不会换图 |
| [google-one-tap.vue](../../src/components/common/google-one-tap.vue) | 0.1.28 新增。注入 getChallenge，接收 credential 事件，由宿主完成登录 |
| [lang-select.vue](../../src/components/common/lang-select.vue)、[lang-select-v2.vue](../../src/components/common/lang-select-v2.vue) | lang、showFlag、showName、optionsWithFlag 控制选择与展示。切换时触发 change，并更新 $i18n.locale 和 User.setLocale |
| [language-dropdown.vue](../../src/components/common/language-dropdown.vue) | 0.1.27 新增。传入 lang 和可选的无障碍标签 label，深色背景传 dark。change 返回语言代码，由宿主更新 lang、国际化及用户偏好。800px 及以下隐藏语言名 |
| [phone-code-select.vue](../../src/components/common/phone-code-select.vue) | v-model 绑定电话区号 dialCode，多个国家可能共用同一区号，不能据此唯一确定 ISO 国家码 |
| [upload-image.vue](../../src/components/common/upload-image.vue) | 单图预览、调用上传函数、通知父表单更新 |
| [payment.vue](../../src/components/common/payment.vue) | 内嵌订单与支付轮询，接收 api 对象 |
| [pay.vue](../../src/components/common/pay.vue) | 弹窗通过 v-model、apiRequest 和 done、cancel 等事件接入，见 [弹窗示例](../../src/demo/pay-dialog-demo.vue) |

## Google One Tap

在未登录的 HTTPS 顶层页面挂载一次。桌面端通常在右上方显示，位置和是否展示由 Google 或浏览器决定。
保留手动登录入口。用户选择其他方式时将 `enabled` 置为 `false` 或调用 `cancel()`。
页面卸载、KeepAlive 停用、挑战过期时组件会取消提示并忽略旧回调。禁用后再启用会申请新的挑战。
不要在同一页面另行初始化 GIS，或将 ID token 写入 URL、缓存和日志。

示例中的 `uc` 是宿主配置的请求器，带 `/api/uc` 前缀并处理 UC 业务错误。宿主需把
`signedIn` 绑定到实际登录态，在 `success` 后复用本应用的会话保存与安全回跳逻辑。

```vue
<template>
    <GoogleOneTap :enabled="!signedIn && !manual && !busy" :get-challenge="getChallenge" @credential="exchange" />
    <button :disabled="busy" @click="manual = true">使用其他方式登录</button>
</template>

<script>
import GoogleOneTap from "@2kog/pkg-widget/src/components/common/google-one-tap.vue";
import { uc } from "@/service/http";

const path = "/user/union/google/one-tap";
const params = { app: "2kog", lang: "zh-CN" };
export default {
    components: { GoogleOneTap },
    props: { signedIn: Boolean },
    emits: ["success", "failed"],
    data() {
        return { manual: false, busy: false, request: null };
    },
    beforeUnmount() {
        this.request?.abort();
    },
    methods: {
        async getChallenge({ signal }) {
            const response = await uc.post(path + "/challenge", {}, { params, signal });
            return response.data.data;
        },
        async exchange(payload) {
            if (this.signedIn || this.manual || this.busy) return;
            this.busy = true;
            const request = new AbortController();
            this.request = request;
            try {
                const response = await uc.post(path, payload, { params, signal: request.signal });
                if (!request.signal.aborted && !this.signedIn) this.$emit("success", response.data.data);
            } catch {
                if (!request.signal.aborted) this.$emit("failed");
            } finally {
                this.manual = true;
                this.busy = false;
            }
        },
    },
};
</script>
```

- `getChallenge({ signal })` 返回 `{ client_id, nonce, expires_in }`，有效期按秒计。两次请求使用相同的来源、应用和语言。
- `credential` 仅发出一次 `{ credential, nonce }`。宿主提交给 UC 验签，成功后收到 `{ token, user }`。不要将 Google 的 ID token 当作应用令牌。
- `error` 只传递出错阶段 `sdk`、`challenge`、`prompt` 或 `credential`。网络不通时正常展示原登录表单。用户忽略提示或浏览器抑制提示时不一定有事件。
- 新应用的 HTTPS 来源需分别加入 Google Web 客户端的已授权 JavaScript 来源和 UC 的 `GOOGLE_ONE_TAP_ORIGINS`。配置 CSP 时按 [Google 接入要求](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid) 放行必要资源。另见 [FedCM 展示行为](https://developers.google.com/identity/gsi/web/guides/fedcm-migration)。
- [组件测试](../../tests/google-one-tap.test.js) 使用本地 SDK 替身，覆盖重复实例、脚本失败、禁用、超时、卸载和重复回调。

## 单图上传

以下示例只模拟响应。选择文件后用本地已有的 SVG 验证回填，替换为业务上传时保留返回结构。

```vue
<template>
    <UploadImage
        :url="avatar"
        domain="/"
        :upload-fn="upload"
        :size="[80, 80]"
        shape="circle"
        @update="avatar = $event"
    />
</template>

<script>
import UploadImage from "@2kog/pkg-widget/src/components/common/upload-image.vue";

export default {
    components: { UploadImage },
    data() {
        return { avatar: "" };
    },
    methods: {
        async upload(file) {
            return { data: { data: "src/assets/img/earth.svg" } };
        },
    },
};
</script>
```

- 示例路径适用于本仓库 Vite 开发服务。生产接入时 domain 以斜杠结尾，返回的对象键去掉前导斜杠。上传回调接收 File，须返回 Promise，组件读取 res.data.data。OSS 返回 name 时按上述结构包装，并先确认键非空。
- 初始 url 和上传返回值均直接显示 HTTP(S)、协议相对地址、data: 和 blob: 地址。相对路径会拼接 domain 和 [pkg-common 的 buildOssSuffix](../../src/components/common/upload-image.vue)，按宽高两倍裁剪。完整地址保留签名和查询参数。
- size 默认 [120, 120]，shape 默认 square。accept 为扩展名数组，仅用于文件选择提示。空 url 会回退到 defaultAvatar，有预览时需先移除才能选择文件。
- update 传原始对象键或完整地址，移除传空字符串。同步抛错、Promise 拒绝或响应缺少有效地址时触发 error，参数为捕获的错误，保留已有值并允许重选同一文件。父组件负责保存和回填，移除不会删除远端文件。[示例请求](../../src/assets/data/upload.js) 使用 VITE_APP_CMS_API 向 /user/upload/avatar 发送原始文件，Content-Type 取文件类型或 application/octet-stream。该请求仅由示例应用注入。

## 内嵌支付

传入必填的 orderParams 和 api。autoStart 默认关闭，可通过组件 ref 调用 startPaymentProcess()。默认支付方式为 wepay。以下为组件直接读取的返回值，宿主按实际 HTTP 封装解包。

| api 方法 | 响应 |
| --- | --- |
| createOrder(orderParams) | id 为待查询订单号 |
| getOrderStatus(id) | 数字 status 为 2 时读取 payment_id、total_amount，为 -1 时失败 |
| getPaymentQRCode(paymentId, channel, params) | 二维码字符串或含 qrcode 的对象，可带 long_url、skip_url |
| queryPaymentStatus(paymentId) | 数字 status 为 1 时触发 success，载荷含 paymentId、orderId。字符串 failed 表示失败 |

同一阶段有查询在途时跳过本轮。重置、重新开始或卸载会作废旧请求，并取消尚未发出的成功通知。切换方式监听 payment-type-change，失败监听 error。不要照抄 [App.vue](../../src/App.vue) 中只传 term-link 的展示用法，它缺少两个必填属性。

## 下游核对

本地快照以 2d84c5d、widget 0.1.25 为基准。库锁定 pkg-common 0.1.21、Vue 3.5.25、Element Plus 2.11.9。以下路径相对各宿主仓库，版本来自各自 package-lock.json。

| 宿主 | widget 声明 / 锁定 | pkg-common | 调用范例 |
| --- | --- | --- | --- |
| i | ^0.1.25 / 0.1.25 | 0.1.28 | src/main.js 注册语言 v2 与区号，src/views/setting/components/info.vue 上传头像，src/views/assets/purchase.vue 接入内嵌支付 |
| os | ^0.1.25 / 0.1.25 | 0.1.27 | src/views/cms/document/document-form.vue 的 uploadCover 包装 OSS name，src/views/omp/user/components/account-edit.vue 使用头像与语言选择 |
| www | ^0.1.24 / 0.1.25 | 0.1.27 | src/main.js 注册旧版语言选择器。核对时本地 node_modules 仍为 widget 0.1.24 |

## 本地验证

在独立工作树使用 Node 22、npm 10。无需启动示例站或连接业务服务。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm ls --depth=0
npm test
npm run build
node --input-type=module -e 'import {build} from "vite"; import fs from "node:fs"; const d="src/components/common/"; await build({build:{write:false,rollupOptions:{input:fs.readdirSync(d).filter(x=>x.endsWith(".vue")).map(x=>d+x)}}})'
npm pack --dry-run --ignore-scripts
```

[回归测试](../../tests/components.test.js) 用 Vite 加载真实组件脚本，用模拟计时器和本地响应检查上传回填、异常重试、轮询并发、重置与卸载、切换支付方式以及打包清单。全量编译补充覆盖示例入口未引用的组件。测试不覆盖浏览器交互和真实服务。

0.1.26 起，上传不再依赖间接安装的 lodash。发布清单使用 files 保留 src 下的深层导入，排除根目录 .env 和示例 dist。构建后再运行 npm test 可检查产物未混入发布包。
