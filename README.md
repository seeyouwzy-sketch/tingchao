# 听潮 · Tingchao

**等待时，去看海。**

听潮是一款给 Mac 版 Codex 用的菜单栏应用。等一次编译、一次测试，或一段迟迟没有新消息的任务时，按下 **⌃ ⌥ ↩**，当前对话的回复就会在海面上逐句浮现。安静下来，最后一句慢慢淡下来。任务完成，天色转亮，动一下鼠标就回到 Codex。

[English](README.en.md) · [官网与演示](https://tingchao.space.mcode.cn/) · [备用官网](https://tingchao.ruby-spice-5955.chatgpt.site/) · [使用指南](docs/guide.md) · [开发与打包](docs/development.md) · [反馈问题](https://github.com/seeyouwzy-sketch/tingchao/issues)

![星月主题的逐行阅读模式，演示如何把订单列表的 51 次 SQL 查询减少到 2 次](docs/images/reading.png)

*画面由 Mac 版听潮渲染。图中文字是编程示例。实际运行时，听潮只跟随你在 Codex 中选中的本地对话。*

## 下载与安装

**1.0.0** · macOS 14.0 及以上 · 需要 Codex 桌面端

| 在「苹果菜单 → 关于本机」里看到 | 安装包 |
| --- | --- |
| 芯片为 Apple M 系列 | [下载 Apple 芯片版 · arm64](https://tingchao.space.mcode.cn/downloads/Tide-1.0.0-arm64.dmg) |
| 处理器为 Intel | [下载 Intel 版 · x86_64](https://tingchao.space.mcode.cn/downloads/Tide-1.0.0-x86_64.dmg) |

1. 打开 DMG，把「听潮」拖进「应用程序」，再从那里启动。菜单栏里会出现一个波形图标。
2. 在 Codex 桌面端打开一个本地对话，发出任务。按 **Control + Option + 回车**，或点击菜单栏波形图标。
3. 任务完成时，屏幕从夜色过渡到晨光。移动鼠标即可返回。想提前离开，按 **Esc**。

> 官网的两个安装包已用 Developer ID 签名，尚未通过 Apple 公证。macOS 可能阻止打开。你也可以直接[从源码构建](#从源码构建)。

<details>
<summary>校验下载文件的 SHA-256</summary>

在下载目录执行对应命令，与下方或[官网校验文件](https://tingchao.space.mcode.cn/downloads/SHA256SUMS.txt)中的同名条目比较。若结果不同，请勿安装。

```sh
shasum -a 256 Tide-1.0.0-arm64.dmg
shasum -a 256 Tide-1.0.0-x86_64.dmg
```

```text
3cbd22be67ff5ebfd896f0bacc1154b84e01aa7e8965bd451b42e0f86456512d  Tide-1.0.0-arm64.dmg
6d0e8ae3aeb606b864c1652430af95463c0a381bfe0d6237e97e9757be90919b  Tide-1.0.0-x86_64.dmg
```

</details>

## 把等待交给听潮

**想自己决定何时看海**，保留默认设置，按快捷键进入即可。**想等得久了再自动出现**，右键点击波形图标，勾选「安静等待 30 秒后自动进入」。它只跟踪听潮启动后新发出的任务。Codex 要一直在前台，任务仍在运行，且连续 30 秒没有键鼠操作和新进度文字。收到可识别的提问或授权请求时，这一轮会取消自动进入。

| 操作 | 效果 |
| --- | --- |
| ⌃ ⌥ ↩ | 进入或收起所有屏幕上的海景 |
| ← / → | 逐行阅读 / 放空 |
| 滚轮、触控板或 ↑ | 回看之前的句子，新回复不会抢走阅读位置 |
| ↓ 或滚到底部 | 回到最新一句 |
| 点按主画面 | 切换阅读模式，回看时先回到最新一句 |
| Esc 或右上角 × | 立即收起海景 |

**逐行与放空**　回复按完整的句子浮现。执行中约 10 秒没有新句时，最后一句变淡。新进度先以单句出现，连续输出时再展开。手动选择放空会保持单句。

**多屏**　Codex 所在的屏幕负责阅读，其余扩展屏幕只显示同步的风景。结束时所有屏幕一起迎来晨光。中止任务会显示「已停止」。

| 银河 · 等待中 | 晨光 · 任务完成时的海面 |
| --- | --- |
| ![银河主题的海湾和星空](docs/images/galaxy.png) | ![晨光照亮海面的场景](docs/images/morning.png) |

右键点击菜单栏图标，在「主题」中切换**星月**和**银河**。星月的月相与云影缓慢变化，银河的星空由 ESO/S. Brunier 的全天照片投影而成。两种主题都在本机渲染，切换时保留阅读位置。

## 声音与权限

- **正在听歌**时，进入海景检测到其他音频输出，听潮会让自己的配乐与环境声保持安静。网易云音乐、Apple Music、QQ 音乐、Spotify 等可识别的播放器能驱动地平线上的光带。遇到多个播放器或未知音源时，听潮保持安静。
- **没有其他音频**时，默认播放钢琴和潮声。也可以在菜单栏选择本地曲目。音量由 macOS 控制。
- **外部音乐波形**需要 macOS 14.2 及以上和「系统录音」权限。授权可选。只在沉浸时对识别到的播放器做内存分析，不保存或上传音频，无需麦克风或屏幕画面权限。拒绝授权后仍可正常看海。
- **减少动态效果**开启时，海景以静帧呈现，听潮不读取外部音乐波形。无法启用 WebGL 2 时会回退到静态海岸。

## 会话与隐私

听潮在本机只读访问 Codex 的数据，无需提供 API Key。它通过 `~/.codex/.codex-global-state.sqlite` 识别当前账号选中的本地页面，再从 `~/.codex/state_5.sqlite` 找到对应的记录。路径必须位于 `~/.codex/sessions/` 下，且文件名与会话 ID 匹配。

听潮不修改会话，不上传对话，不读取屏幕像素。界面仅展示可见的回复文字，过滤工具调用、内部通道和代码块。分享屏幕时，阅读屏上的文字也会对观众可见。**涉及确认或授权，请回到 Codex 操作。**

### 常见问题

**为什么按快捷键没有出现海景？**

先确认菜单栏有波形图标，并在 Mac 版 Codex 里打开已写入本地记录的对话。可以试着点击图标排除快捷键冲突。网页、远程会话、刚创建的空会话或多个窗口快速切换时，听潮可能无法确定当前页面。识别失败时不会改读其他会话。

**为什么文字有时会稍晚出现？**

听潮等待 Codex 把可见消息写入本地文件，再分句展示。写入时机由 Codex 决定。桌面端更新若改变数据库或事件格式，识别也可能失效。

**为什么音乐还在播，光带却很安静？**

检查系统版本、系统录音授权和「减少动态效果」。确认只有一个可识别的播放器在输出，然后重新进入。某些播放器暂停后仍会占用音频设备。

## 从源码构建

在 Mac 上准备 Xcode 命令行工具及支持 macOS 14.2 Core Audio API 的 SDK。普通构建只需本机工具链与仓库文件，无需下载额外素材或启动服务器。

```sh
git clone https://github.com/seeyouwzy-sketch/tingchao.git
cd tingchao
./build.zsh
open "build/听潮.app"
```

脚本默认构建当前架构，生成本机临时签名的应用。需要指定架构时，运行对应的命令。

```sh
TIDE_ARCH=arm64 ./build.zsh build/arm64
TIDE_ARCH=x86_64 ./build.zsh build/x86_64
```

### 验证和贡献

运行 `./test.zsh`。测试需要 Node.js、Swift 和可运行 WebKit / WebGL 2 的 Mac 图形会话。脚本用临时数据检查当前对话识别、等待条件、增量读取、滚动、音频分析和场景时钟，再构建测试应用，离屏检查横竖屏亮度与文字可见性。

| 路径 | 从这里读起 |
| --- | --- |
| [Sources](Sources/) | AppKit 菜单栏、多屏窗口、SQLite 会话选择、Core Audio |
| [Web](Web/) | 内嵌 WKWebView 使用的阅读器、动画和 WebGL 海景 |
| [Site](Site/) | 官网源码、16 秒编程演示、星月与银河的切换 |
| [Assets](Assets/) · [Tools](Tools/) | 本地素材、月面与环境音生成器、图标与 DMG 打包 |
| [Tests](Tests/) | Swift 与 JavaScript 测试 |
| [Vendor](Vendor/) · [Notices](Notices/) | 第三方模块与许可声明 |

欢迎提交 [Issue](https://github.com/seeyouwzy-sketch/tingchao/issues) 或 Pull Request。反馈问题时请附上 macOS 和 Codex 版本、芯片、显示器布局与最短复现步骤。请隐去真实对话、账号及本机路径，无需上传会话文件或数据库。修改交互时，可以附一段使用示例文字的录屏。更多细节见[实现说明](docs/guide.md)和[开发文档](docs/development.md)。

## 许可与致谢

听潮的原创代码采用 [MIT 许可](LICENSE)。第三方代码、图标和素材各自保留原许可与署名。

- [Barbeat](https://github.com/IchiroA/Barbeat/tree/v2.4/Sources/MenuBarEQ) 的采样缓冲、频谱和节拍分析模块，见 [MIT 声明](Notices/Barbeat.txt)。
- [VibeAudio](https://github.com/kiril6/vibeaudio) 的 Piano Session，见[许可声明](Notices/VibeAudio.txt)。
- [Lucide](https://lucide.dev/) 与 Feather 衍生图标，见[图标许可](Notices/Lucide.txt)。
- 银河底图 [The Milky Way panorama](https://www.eso.org/public/images/eso0932a/) © ESO/S. Brunier，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。Mac 版保留原始 JPEG，官网使用缩放压缩的副本。海景与上方银河截图包含球面投影、调色、星点调整和水面反射。详见[影像说明](Notices/Galaxy.txt)。

听潮是独立项目，与 OpenAI 无隶属关系。
