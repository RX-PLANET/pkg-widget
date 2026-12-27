# pkg-widget 协作规范

- 必须遵循团队已有风格。动手前先读 [README](README.md)、[组件接入与验证](docs/agents/components.md)、同类组件、相关基类或共享工具及调用方。保持分层、命名、目录、格式一致，沿用 Vue 3 Options API，避免顺手重排无关代码。
- 下游直接引用 `src/components/common/*.vue`。改动文件路径、属性、事件、回调参数或响应结构前，先核对调用方兼容性。业务请求由宿主注入，保留现有组件职责。
- 上传参考 [UploadImage](src/components/common/upload-image.vue)、[上传样式](src/assets/css/component/upload-image.less) 和 [示例请求](src/assets/data/upload.js)。选择器参考 [区号](src/components/common/phone-code-select.vue) 和 [语言](src/components/common/lang-select-v2.vue)。
- 支付先区分 [内嵌组件](src/components/common/payment.vue) 与 [弹窗示例](src/demo/pay-dialog-demo.vue)。验证使用本地桩，避免真实上传、下单或支付。
- 修改后按接入文档验证涉及的组件并同步文档。示例构建只覆盖入口引用的组件。
