# 西瓜切水果 iOS 1.3.0

已于 2026-10-19 使用 GitHub 云端 Mac / Xcode 编译成功，生成 **待签名 IPA**，程序结构、游戏资源和压缩包校验通过。目标设备为 iOS / iPadOS 16.0 及以上。尚未签名安装，也未在真实 iPhone 上验证。

构建记录：https://github.com/cyr0304/suika-fruit-slice-ios/actions/runs/39195788638 。对应源码提交为 `e586ade55e3cc2203e190382e108649d63eb164e`，后续文档更新不改变此安装包。

沿用 1.3.0 的 3D 切水果、连斩、每 40 秒水果派对和历史记录。原生 UIKit / WKWebView 加载随包资源，资源不依赖网站服务器。记录和设置使用固定应用内地址的持久化 WKWebsiteDataStore，正常游戏每两秒保存检查点。记录导出对接 iOS 分享菜单，可选择“存储到文件”。应用进入后台时请求暂停并存检查点。

## 没有 Mac：GitHub 云端编译

1. 将本工程内容提交到你自己的 GitHub 仓库根目录，保留 `.github/workflows/ios-unsigned.yml` 和 `ios/` 的目录结构。建议使用私有仓库。
2. 检查账户的 Actions 可用额度。私有仓库运行 macOS 会消耗相应额度，是否收费取决于你的套餐、剩余额度和账单设置。本流程只允许手动触发，单次超时 25 分钟。
3. 进入仓库 Actions，选择 **Build iPhone IPA (requires local signing)**，点击 **Run workflow**。
4. 云端会用 macOS / Xcode 真正编译 iPhone 程序，检查 Mach-O 可执行文件、Info.plist、游戏资源、ZIP 完整性并生成 SHA-256。编译失败时只会上传日志，不能把失败日志当成 IPA。
5. 成功后下载 `Suika-1.3.0-iPhone-unsigned` 产物并解压，取得 `Suika-1.3.0-unsigned.ipa`。这是**待签名 IPA，不能直接在 iPhone 点击安装**。

工作流不使用 Apple ID、苹果密码、开发者证书或项目原有的 Android 签名密钥。

## Windows 签名并安装到自己的 iPhone

1. 从 https://sideloadly.io/ 获取 Windows 版 Sideloadly，按照其官网说明安装 Apple 设备支持组件。
2. 使用数据线连接自己的 iPhone，并在手机上确认“信任此电脑”。
3. 在 Sideloadly 中选择自己的设备，拖入构建得到的 IPA，使用自己的 Apple ID 完成签名与安装。密码和验证码只在你本地的工具流程中输入，不要发给助手，也不要写进 GitHub 仓库或 Actions 日志。
4. 按手机提示启用“开发者模式”，并在“设置 → 通用 → VPN 与设备管理”中信任自己的开发者身份。
5. 普通免费 Apple ID 的个人签名通常有效 7 天，可按官方说明启用自动刷新；这不是永久免签安装。刷新时保持同一 Apple ID 与最终 Bundle ID，覆盖原应用；不要先卸载，以免丢失本地记录。升级前可导出记录备份。

这条路线用于自己的设备；TestFlight / App Store 分发需要独立的 Apple Developer Program 分发流程，不属于本未签名工作流。

## 本地更新和验证

在原 Windows 游戏项目中修改后运行 `node tools/prepare-ios.mjs`，将最新游戏资源复制到 `ios/Suika/Game/` 并生成图标和独立源码导出目录。完整原项目忽略该生成目录，上传云端时应使用源码导出目录 `.sites/ios-source-export/`，其中游戏资源已包含，不要提交任何 `.sites/android-signing/` 内容。

在 Mac 上可直接打开 `ios/Suika.xcodeproj`，或运行 `bash ios/build-unsigned.sh`。有旧 `ios/build/Payload` 时构建脚本会拒绝覆盖，应先保存旧产物，再使用干净的工作副本。源码校验：`python3 ios/verify-package.py --source-only`。

当前必须继续完成的验证：签名安装、真实 WKWebView 下的自定义资源地址与本地存储、iOS 分享导出、后台暂停和终止恢复、横竖屏安全区域、真机音效/震动/性能。桌面浏览器触屏模拟和 Xcode 编译不能代替这些验证。

参考：

- https://developer.apple.com/documentation/webkit/wkurlschemehandler
- https://developer.apple.com/documentation/webkit/wkwebviewconfiguration/websitedatastore
- https://docs.github.com/en/actions/concepts/billing-and-usage
- https://sideloadly.io/faq
- https://developer.apple.com/documentation/xcode/distributing-your-app-for-beta-testing-and-releases
