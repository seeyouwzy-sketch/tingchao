# 听潮官网

[在线体验](https://tingchao.space.mcode.cn/) · [返回项目](../README.md)

页面直接使用 HTML、CSS 和 JavaScript，无需打包。演示使用预设的订单查询优化任务，不读取本地 Codex 会话。在仓库根目录运行以下命令，然后打开 [本地预览](http://127.0.0.1:8080/)。

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory Site
```

## 首页入口

手机和平板优先展示「观看演示」和「复制官网地址」。复制只在点击后执行，浏览器不允许写入时可以长按网址手动复制。「版本与校验」始终保留两个安装包。Mac 上仅在浏览器明确提供芯片信息时直接下载，其他情况弹出选择框。

## 切换主题

- `scene/coast.js` 在同一张画布中绘制两片天空和海面。星月首帧显示后，`tide.js` 以低优先级预备银河全景。浏览器报告省流量模式或 2G 网络时，按需加载。
- 首次点击时若全景还没准备好，天色和倒影先过渡，再融入银河细节。切回星月后，同一个 WebGL 上下文继续复用纹理。页面只在切换时提高绘制频率。
- 关闭 WebGL 或图片加载失败时，页面会使用静态海景。系统启用「减少动态效果」时，切换直接显示目标场景。

## 调整演示

`index.html` 中的 `#timeline` 定义时长和步长。`tide.js` 中的 `lines` 定义每句开始时间，`ending` 控制淡出、日出和完成提示。当前演示共 16 秒。修改 App 阅读器后，在仓库根目录运行 `node Tools/sync-reader.mjs Site/scene` 同步阅读器与排版。

可选的浏览器回归测试需要 Node.js 和 Playwright。保持本地预览运行，另开终端在仓库根目录执行以下命令。

```sh
npm install --no-save --no-package-lock --prefix build/site-test playwright
./build/site-test/node_modules/.bin/playwright install chromium
NODE_PATH="$PWD/build/site-test/node_modules" node Tests/site.cjs
```

## 发布资源

本地预览的主题切换和演示不依赖安装包。要使用下载、赞赏和反馈功能，需在部署时另行提供以下文件。

- `downloads/` 存放双架构 DMG 和 SHA-256 校验文件，见[制作 DMG](../docs/development.md#制作官网下载的-dmg)。
- `coffee.jpg` 和 `feishu.jpg` 分别是微信赞赏和飞书交流群的原始名片。请使用有权公开的图片，并按实际码区调整 `style.css` 中的裁切位置。这两张个人名片不随代码分发。

网站使用 [ESO/S. Brunier 的银河全景](https://www.eso.org/public/images/eso0932a/)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 授权。Mac 版保留原始文件，网页版缩放为 3200 × 1600 并压缩为 JPEG，两者均进行投影和调色。标题字体为 [Noto Serif SC 子集](scene/OFL.txt)。其他许可见[项目声明](../README.md#许可与致谢)。
