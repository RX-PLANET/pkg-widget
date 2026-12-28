# @2kog/pkg-widget

RxPlanet 的 Vue 3 公共组件，提供 Google One Tap 登录、单图上传、语言与电话区号选择、支付和基础展示组件。

```sh
npm install @2kog/pkg-widget
```

按源码路径导入，交给宿主编译 Vue 单文件组件和 Less。包未声明统一入口。

```js
import LanguageDropdown from "@2kog/pkg-widget/src/components/common/language-dropdown.vue";
import GoogleOneTap from "@2kog/pkg-widget/src/components/common/google-one-tap.vue";
import UploadImage from "@2kog/pkg-widget/src/components/common/upload-image.vue";
```

在深色顶栏使用 `<LanguageDropdown :lang="lang" label="语言" dark @change="onLangChange" />`。浅色背景省略 `dark`。宿主负责在回调中同步语言。

未登录时可挂载 `<GoogleOneTap :get-challenge="getChallenge" @credential="onCredential" />`。宿主负责向服务端申请一次性随机数和交换会话，Google 或浏览器控制浮层位置和展示时机。参见 [Google One Tap 接入说明](https://github.com/RX-PLANET/pkg-widget/blob/master/docs/agents/components.md#google-one-tap)。

- [组件职责、上传示例、支付接口与本地验证](docs/agents/components.md)
- [项目协作规范](AGENTS.md)
- [示例应用初始化](src/main.js) 与 [Vite 配置](vite.config.js)

本仓库的 `npm run build` 构建示例站。接入时按宿主目录调整 Less 导入路径，示例站的支付代理仅服务于演示。离线验证请使用模拟请求。
