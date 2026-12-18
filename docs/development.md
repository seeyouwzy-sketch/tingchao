# 开发与打包

[返回 README](../README.md)

## 构建

macOS 和 Swift 命令行工具。运行 `./build.zsh` 生成本地签名的 `build/听潮.app`。仅作本机体验。运行时使用 AppKit、WebKit、SQLite、AVFoundation、Core Audio 和 Accelerate，不依赖本地服务器。

默认构建当前环境的架构。分别构建 Apple 芯片版和 Intel 版时，在仓库根目录运行下面两条命令。两个目录各自保留一份应用。

```zsh
TIDE_ARCH=arm64 ./build.zsh build/arm64
TIDE_ARCH=x86_64 ./build.zsh build/x86_64
```

两个版本都以 macOS 14.0 为最低系统版本。素材生成工具在编译机上运行，构建脚本用 `lipo -archs` 校验应用的目标架构。公开分发前还需分别用 Developer ID 签名、提交 Apple 公证并核验公证结果。

## 代码导览

- `Sources/ActiveConversation.swift` 管理当前页面识别与进入条件。
- `Sources/Theme.swift` 管理主题偏好和菜单，`Web/galaxy.js` 管理全天影像的加载、投影和淡入淡出。
- `Sources/Panel.swift` 管理菜单栏、快捷键和屏幕位置。
- `Sources/Displays.swift` 管理多屏窗口与布局变化。
- `Sources/Session.swift` 增量解析所选记录。
- `Sources/App.swift` 控制显示、退出、音乐和状态同步。
- `Sources/MusicFollower.swift` 负责识别外部音源和控制播放，`Sources/MusicTap.swift` 获取外部播放器的音频，`Sources/MusicAnalysis.swift` 将频谱与节拍映射到海面。
- `Web/flow.js`、`Web/reader.js` 与 `Web/app.js` 负责分句、连续滚动、回看与模式过渡。
- `Tools/Luna.swift` 在构建时绘制月面的纹理和明暗。
- `Sources/Seascape.swift` 同步各屏时间和环境声，`Tools/Shore.swift` 在构建时合成可循环的双声道声场。
- `Web/ocean.js`、`Web/motion.js` 和 `Web/sea.js` 依据显示刷新回调绘制海面。波形使用连续时钟，音乐重新从头播放不会重置波形相位。波高对音量变化做平滑处理。

## 单项测试

运行 `./test.zsh` 会在 `build/tests` 下重新构建应用并执行全部常规检查。若只需跑单项，以下命令以仓库根目录为工作目录，渲染测试需先运行 `./build.zsh`。

```sh
mkdir -p build
node Tests/flow.cjs
node Tests/motion.cjs
# 构建后在后台用 WebKit 检查横竖屏海面和两种文字模式的切换
swift Tests/VisibilityTests.swift build/听潮.app
swiftc Sources/Session.swift Sources/ActiveConversation.swift Tests/SelectionTests.swift -o build/selection && build/selection
swiftc Sources/Session.swift Tests/ReaderTests.swift -o build/reader && build/reader
swiftc Vendor/Barbeat/*.swift Sources/MusicAnalysis.swift Sources/MusicTap.swift Sources/MusicFollower.swift Tests/MusicTests.swift -o build/music && build/music
```

## 同步网页演示

官网独立维护。若要复用滚动和字体样式，执行 `node Tools/sync-reader.mjs build/scene`，会生成 `reader.js` 和 `reader.css`。省略路径时使用维护者的相邻官网目录 `../tide-site/dist/scene/`。这一步与应用的构建和运行无关。

## 制作官网下载的 DMG

在 macOS 上准备同一版本、已使用 Developer ID 签名的两份 App，目录分别为 `bundles/arm64/听潮.app` 和 `bundles/x86_64/听潮.app`。在仓库根目录执行以下命令，`TIDE_SIGN_IDENTITY` 使用签署 App 的 Developer ID Application 证书标识。

```sh
python3 -m venv .venv-dmg
.venv-dmg/bin/python -m pip install -r Tools/DMG/requirements.txt
TIDE_SIGN_IDENTITY="<证书 SHA-1>" .venv-dmg/bin/python Tools/DMG/package.py bundles downloads
```

脚本用 App 的星月场景生成 1× 和 2× 安装背景，分别签署两份磁盘映像。挂载后会校验 App 签名、资源和“应用程序”链接，输出 DMG 与 SHA-256 校验文件。不要给已签名的 App 添加隐藏扩展名的 Finder 属性，严格签名校验会失败。Apple 公证需要另行提交。
