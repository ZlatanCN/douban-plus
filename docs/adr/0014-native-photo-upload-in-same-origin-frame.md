# 原生图片上传在同源 iframe 弹窗内完成

2026-11-30 确认。图集总览页的「上传图片」不再把用户带回豆瓣原生页面，而是在根级 modal 内挂载豆瓣原生上传页的同源 iframe（`src/modules/subject-all-photos/presentation/photo-upload-modal.tsx`、`photo-upload-frame.ts`）。

## 决策

上传依赖豆瓣的 FilePond 脚本、分步表单、服务端字段校验和提交协议。复刻这些行为等于把权限判断、错误文案和提交流程复制一份，并且会随豆瓣改版失真。因此父页只负责容器：校验 href 必须是 `https://movie.douban.com/subject/<id>/mupload`，再以 `allow-forms allow-scripts allow-same-origin` 的 sandbox iframe 装载原生页。

父页在已装载的同源文档内做三件事，且只做这三件事：注入 ATV 主题样式与颜色 token；在元数据表单上补充可访问性标注（`enhanceUploadMetadataForm`）；监听原生步骤与提交事件以显示加载／保存状态（`watchUploadFormProgress`）。它不填写作品字段、不代替用户提交、不读取 iframe 中的凭据或会话数据。

URL 不属于允许的 `mupload` 路径、iframe 报错或原生页缺少必需 DOM 证据时，弹窗显示「上传表单暂时无法载入」并给出新标签页打开原生页的链接。未登录时先打开登录弹窗，登录成功后再装载上传页。

## 后果

- ADR-0002 的「只读宿主 DOM」在此处不适用于某个独立同源 iframe 文档；父页对该文档的写入仅限主题、标注和观察，且不改变提交语义。
- 该弹窗依赖一份显式的主机 DOM 证据列表（`PHOTO_UPLOAD_FRAME_DOM_EVIDENCE`）和一份内联样式表；豆瓣改版会让弹窗进入错误状态而不是静默损坏，但需要人工维护。
- 上传成功只刷新当前图集，不把上传结果并入本地缓存结构；后续读取仍走正常页面请求。
