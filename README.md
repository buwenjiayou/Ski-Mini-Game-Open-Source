# 天空之境 · Sky Realm

《天空之境》是一款 3D 滑雪游戏，也是一套从网页改造到微信发布的教学源码。两端共用雪山、滑行物理和玩法逻辑，分别提供浏览器界面和微信 Canvas 界面。项目基于 Huisky 的《雪迹 · Cold Smoke》。 [上游仓库](https://github.com/huiskylabs/cold-smoke)

**[在线试玩](https://game.buwen.homes/)** · [本地运行](#快速开始) · [微信小游戏发布](docs/wechat.md) · [网页改造](docs/web-customization.md) · [网页部署](docs/web-deploy.md)

微信内搜索「天空之境」可体验已发布的小游戏。网页支持 2–4 人好友联机，微信小游戏包含入门、专业、棕熊追逐和计时挑战，可在包内离线运行。

## 快速开始

安装 **Node.js 22.23.x**、npm 和 Git。在终端运行以下命令。

```sh
git clone https://github.com/buwenjiayou/sky-realm.git
cd sky-realm
npm ci
npm start
```

打开 <http://localhost:8080/>。浏览器需要支持 WebGPU 或 WebGL2，可用 <http://localhost:8080/?backend=webgl2> 指定 WebGL2。关掉本地服务时按 Ctrl+C。

| 目标 | 从仓库根目录开始 |
| --- | --- |
| 做自己的微信小游戏 | 运行 `npm run build:wechat`，在微信开发者工具里以「小游戏」导入仓库根目录。教程覆盖注册自己的小游戏、配置 AppID、真机扫码、上传、审核和发布。 [微信小游戏全流程](docs/wechat.md) |
| 改造网页版 | 先修改大厅标题和加载画面，再尝试调整两端共用的喷气技能。 [网页改造教程](docs/web-customization.md) |
| 部署单人网页版 | 运行 `npm run build`，将生成的 `dist/index.html` 放进静态站点。 [静态网站部署](docs/web-deploy.md#静态部署单人版) |
| 部署带好友联机的网站 | 用 Cloudflare Worker 同时提供游戏页面和 WebSocket，给自己的域名配置 HTTPS。教程覆盖本地联机测试、首次部署、绑定域名、更新与回滚。 [Cloudflare Workers 部署](docs/web-deploy.md#在-cloudflare-workers-部署好友联机) |

## 代码结构

| 路径 | 用途 |
| --- | --- |
| `src/` | 网页与微信共用的滑行、赛道、渲染和游戏逻辑 |
| `template.html`、`build.js` | 网页界面与构建入口，产物在 `dist/` |
| `minigame/`、`wechat/` | 微信游戏入口、Canvas 界面、平台适配与打包素材 |
| `project.config.json` | 微信开发者工具配置，默认使用游客号 |
| `cloud/`、`cloudflare.config.ts` | 网页联机的 WebSocket 入口、房间状态和 Worker 配置 |

## 新增玩法

下方画面截自本仓库的网页构建，保留了滑行时的速度和距离读数。

### 断坡开伞

专业赛道从「天际陡降」开始。冲出断坡后，出现腾空失衡提示时长按 `E` 或屏幕上的开伞按钮，再用左右方向键或触屏箭头控伞。落回雪道后，前方是带跳台和冰障的「飞跃雪场」。

![专业赛道实拍，滑手在天际陡降的断坡外打开降落伞](docs/media/sky-realm/parachute.jpg)

### 喷气加速与滑行技能

在入门赛道可以练习腾跃、急刹和喷气加速。着地时按「急刹」可快速减速，腾空时按同一个按钮可转体 90°–720°，角度随剩余滞空时间变化。两个动作共用急刹的 8 秒冷却，追逐模式为 40 秒。喷气背包连续推进 4 秒。计时挑战开赛后可用急刹和喷气，在穿圈的同时还要避开冰块。

![喷气加速实拍，滑手的背包喷出尾焰](docs/media/sky-realm/jet-boost.jpg)

### 冰脊隧道与蓝冰窟

飞跃雪场之后，专业赛道进入冰脊隧道和蓝冰窟。洞道有弯，冰块会挡住滑行路线，地上的红圈会先标出落冰位置。通过前四段后，赛道继续生成雪坡、跳台和冰窟。

![冰窟实拍，滑手进入冰脊隧道，前方红圈标出落冰位置](docs/media/sky-realm/ice-cave.jpg)

### 棕熊追逐

追逐模式沿专业赛道展开。棕熊逼近时，界面会显示距离警示，滑手也能听到咆哮。四项技能的冷却时间延长至基础值的 5 倍，穿过沿途的金环可以一次刷新全部技能。重摔、严重碰撞、被落冰击中或被熊追上时，结算会显示事故原因。

![棕熊追逐实拍，棕熊追到滑手身后，画面提示距离 5 米](docs/media/sky-realm/bear-chase.jpg)

### 大厅、换装和雪山时间

网页大厅分别提供入门、专业、追逐、挑战和好友联机入口。换装页可旋转查看滑手，自定义头盔、外套、雪板和背包，装扮保存在当前浏览器。雪山照明默认跟随北京时间，也可点击大厅右上角的时钟切换城市。滑行界面会显示本局累计距离。

![网页大厅实拍，左侧为五种玩法入口，右侧滑手面朝雪山和云海](docs/media/sky-realm/lobby.jpg)

## 好友联机

1. 打开网页大厅的「好友联机」，选择入门或专业赛道，再点「创建房间」。
2. 把四位房间码或邀请链接发给好友。房间支持 2–4 人，能看到彼此的装扮并发送文字消息。
3. 全员点击「准备」后，由房主点击「确认开滑」。倒计时结束后，大家从同一座雪山并排出发。

滑行时可以看到雪友的装扮、距离和离开镜头后的方向。滑完可以回到原房间再组一局。最后一位雪友断开后，房间和邀请链接再保留 5 分钟。

![本地双人联机实拍，两位雪友已准备，房主可以确认开滑](docs/media/sky-realm/multiplayer-room.jpg)

同一台电脑可以开两个浏览器标签页试联机。局域网试玩时，用服务器电脑的局域网地址和 `8080` 端口打开游戏，再从那个页面复制邀请链接。

房间流程参考了 SuperTuxKart 的大厅和 Colyseus 的房间机制。滑行中的队友动作使用位置快照插值。 [SuperTuxKart 大厅](https://github.com/supertuxkart/stk-code/blob/master/src/network/protocols/server_lobby.cpp) · [Colyseus 房间](https://docs.colyseus.io/room) · [快照插值](https://gafferongames.com/post/snapshot_interpolation/)

## 本地试玩

按[快速开始](#快速开始)启动网页。修改 `src/` 或 `template.html` 后，运行 `npm run build` 并刷新页面。修改微信共用逻辑或打包素材后，运行 `npm run build:wechat`，再在开发者工具点击「编译」。

| 键位 | 动作 |
| --- | --- |
| `A` / `D` 或 `←` / `→` | 转向 |
| 转向时按住 `S` / `↓` | 压刃 |
| `W` / `↑` | 搓雪减速 |
| 空格 | 按住蓄力，松开起跳 |
| `Shift` | 压低加速 |
| `1` / `2` / `3` | 腾跃 / 急刹（空中转体） / 喷气加速 |
| 长按 `E` | 出现失衡提示时打开降落伞 |
| `V` / `Esc` / `H` | 切换机位 / 暂停 / 查看操作 |

手机横屏可在画面左侧拖动转向，或在设置中启用倾斜控制。跳跃、加速、技能和开伞在触屏界面都有对应按钮。暂停菜单可打开拍照模式或返回大厅。

<details>
<summary>开发与部署</summary>

| 命令 | 用途 |
| --- | --- |
| `npm run build` | 生成发布用的 `dist/index.html` 和本地服务器使用的 `dist/dev.html` |
| `npm run build:wechat` | 生成微信小游戏引擎和包内素材 |
| `npm run check` | 检查网页构建、原生代码隔离、玩法、地形与联机 |
| `npm run check:cloud` | 构建 Cloudflare 部署产物 |

用 `?lang=zh` 或 `?lang=en` 指定语言，用 `?backend=webgl2` 选择 WebGL2。用 `#seed-编号` 分享指定雪山，或用 `#today` 打开今日之山。开发选项可通过 `?dev` 或 `/dev` 打开。

Apple 原生工程可在 Xcode 中打开，对应项目是 `ios/ColdSmoke.xcodeproj` 和 `visionos/ColdSmokeVision.xcodeproj`。本页的玩法与实拍以网页版本为准。 [架构说明](docs/ARCHITECTURE.md) · [贡献指南](CONTRIBUTING.md)

</details>

## 来源与许可

原项目《雪迹 · Cold Smoke》由 **Huisky** 创作。本仓库沿用它的程序化雪山、滑行物理和合成音频，并在此基础上开发专业赛道、降落伞与技能、棕熊追逐及好友联机。 [HuiskyLabs/cold-smoke](https://github.com/huiskylabs/cold-smoke) · [上游在线版](https://huisky.xyz/cold-smoke/play)

代码沿用 MIT 许可证，原作者的版权声明见许可证文件。随附的 Jost、Cormorant Garamond 和 Noto Serif SC 字体采用 SIL Open Font License。动作数据的来源和各自许可见素材说明。冰窟水雾使用 Kenney 的 CC0 粒子贴图。 [MIT 许可证](LICENSE) · [网页字体许可](xhs/fonts/) · [微信字体许可](wechat/fonts/) · [动作数据署名](data/mocap/CREDITS.md) · [Kenney Particle Pack](https://kenney.nl/assets/particle-pack)
