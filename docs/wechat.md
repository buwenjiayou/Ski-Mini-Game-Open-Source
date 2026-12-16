# 微信小游戏开发与发布

《天空之境》的微信端是横屏 Canvas 小游戏，使用 WebGL2。它包含入门、专业、棕熊追逐和穿圈计时挑战。包内带字体、加载图和备用音频，单人游戏可以离线运行。网页好友房间由网站端提供。

## 1. 准备小游戏账号

1. 如果要正式发布，先在微信公众平台注册小游戏主体，完成平台要求的身份认证，并在小游戏后台找到开发设置中的 **AppID**。如果已有账号，确认产品类型为小游戏，并在后台把本人的微信号设为管理员或开发者。
2. 检查后台的主体、服务类目、资质和游戏备案指引。按实际主体、地区、类目和运营方式填写。审核所需的备案、版号或其他材料，以该账号后台显示的要求为准。
3. 安装微信开发者工具的稳定版，用有开发权限的微信号扫码登录。只想在模拟器尝试时，可以先跳过小游戏注册，使用项目配置中的游客号。

[微信公众平台](https://mp.weixin.qq.com/) · [微信小游戏开发指南](https://developers.weixin.qq.com/minigame/dev/guide/) · [微信开发者工具下载](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)

## 2. 下载并构建

安装 Git 和 Node.js 22.23.x，再在终端执行以下命令。已下载源码的读者可从仓库根目录直接执行 `npm ci`。

```sh
git clone https://github.com/buwenjiayou/Ski-Mini-Game-Open-Source.git
cd Ski-Mini-Game-Open-Source
npm ci
npm run build:wechat
node --check minigame/engine.js
```

构建将共享引擎和微信适配层编译到 `minigame/engine.js`，并复制 `minigame/assets/`。终端会打印主包大小。构建器检查 4 MiB 上限，上传前再以开发者工具给出的包体报告为准。源码不依赖原作者的 AppID、网站、云开发环境或服务器域名。

| 修改内容 | 文件 | 刷新方式 |
| --- | --- | --- |
| 赛道、玩法、渲染 | `src/` | 构建小游戏，再点「编译」 |
| 微信大厅、暂停、结算和触屏交互 | `wechat/ui.js` | 构建小游戏，再点「编译」 |
| 微信 API 适配、音频 | `wechat/platform.js`、`wechat/audio.js` | 构建小游戏，再点「编译」 |
| 微信入口、窗口和覆盖层 | `minigame/game.js`、`runtime.js`、`overlay.js`、`game.json` | 在工具里重新编译 |

## 3. 导入、编译与真机预览

1. 在开发者工具选择「小游戏 → 导入项目」，项目目录选含有 `project.config.json` 的**仓库根目录**。配置已指定 `compileType: "game"` 和 `miniprogramRoot: "minigame/"`。
2. 本地试玩选「测试号」「游客模式」或保留 `touristappid`，以工具界面支持的选项为准。真机预览与上传时，在导入界面填自己的小游戏 AppID，也可先在本地编辑根目录 `project.config.json` 的 `appid`。推送到公共仓库前，保留模板中的 `touristappid`，避免提交开发者工具生成的 `project.private.config.json`。
3. 点「编译」，等加载结束进入横屏大厅。点「预览」并用微信扫码，在真实 iOS 和 Android 设备上验证操作。需要排查真机日志时用「真机调试」。
4. iOS 真机使用 WebGL2 时，在自己小游戏账号中开通所需的 iOS 高性能能力，并在后台检查高性能模式及高性能+模式的可用范围。`minigame/game.json` 已启用两个标志。模拟器能编译只代表当前工具环境可以运行，仍需用实际机型确认 WebGL2、字体、音频与帧率。

真机至少走通一次入门滑行、一次专业赛道的断坡开伞，以及追逐或挑战结算。检查换装保存、技能按钮、横屏安全区、切换前后台、点击继续滑行及音效恢复。

[项目配置说明](https://developers.weixin.qq.com/miniprogram/dev/devtools/projectconfig.html) · [小游戏配置](https://developers.weixin.qq.com/minigame/dev/reference/configuration/app.html) · [WebGL2 支持说明](https://developers.weixin.qq.com/minigame/dev/guide/game-engine/unity-webgl-transform/Design/WebGL2.html)

## 4. 上传、审核与发布

1. 对自己的游戏准备名称、图标、简介和操作截图。按后台要求填写用户隐私保护指引，并以实际代码和平台能力使用情况为准。本项目的微信端用本地存储保存装扮、设置等游戏状态，报错弹窗提供主动复制错误详情的选项。
2. 确认开发者工具显示自己的 AppID，重新构建并编译。点「上传」，填写版本号和变更说明。上传的微信主包由项目配置指向 `minigame/`。
3. 在微信公众平台小游戏后台进入「版本管理」，找到刚上传的开发版本。先设为体验版，添加体验成员，再扫体验版二维码验证一次。
4. 选择已验收的开发版本提交审核，按页面要求填写类目、功能说明、备案信息和审核材料。需要说明玩法时，可注明横屏模式、操作按钮和各赛道入口。
5. 审核通过后点击「发布」，使用普通微信账号复测线上入口。下一次更新时递增版本号，重复构建、真机预览、上传、提审与发布。需要撤回上线变更时，在后台查看当前版本可用的回退选项。

## 常见问题

| 现象 | 检查项 |
| --- | --- |
| 工具找不到入口或识别成小程序 | 选「小游戏」，导入仓库根目录，检查 `miniprogramRoot` 和 `minigame/game.js` |
| 找不到 `engine.js` 或出现缺资源 | 在仓库根目录执行 `npm ci` 和 `npm run build:wechat` |
| 模拟器提示无法启动 WebGL2 | 检查工具版本和 WebGL 支持，并在满足条件的手机上验证 |
| 无法预览或上传 | 检查是否使用自己的小游戏 AppID，微信扫码账号是否有对应的项目角色 |
| 上传提示包体超限 | 检查 `minigame/` 内误放的文件以及自定义素材体积，按工具的包体分析调整；需要拆包时同时修改微信资源加载逻辑 |

[微信小游戏分包](https://developers.weixin.qq.com/minigame/dev/guide/base-ability/subPackage/useSubPackage.html)
