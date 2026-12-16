# 网页构建与网站部署

网页版使用 WebGPU 或 WebGL2。单人滑雪可以托管一个 HTML 文件。好友联机还需要同域 WebSocket 服务。项目线上网站使用 Cloudflare，以下 Worker 部署包含页面、WebSocket 和房间状态。

## 1. 本地构建与试玩

按 [README 快速开始](../README.md#快速开始) 克隆仓库并使用 Node.js 22.23.x。在仓库根目录运行以下命令。

```sh
npm ci
npm run check
npm start
```

打开 <http://localhost:8080/>。在两个浏览器标签页中进入「好友联机」，一个创建房间，另一个输入房间码。全员准备后由房主确认开滑，检查聊天、倒计时和双方位置同步。`npm start` 使用 Node 本地房间服务器，方便开发调试。

## 静态部署单人版

1. 运行 `npm run build`，取用 `dist/index.html`。页面内嵌脚本、字体和加载图。
2. 将该文件上传到自己的 HTTPS 静态站点。例如，在服务器上将它放到网站文档根目录并设为首页，或用 Cloudflare Pages 的 Direct Upload 上传一个仅包含 `index.html` 的目录。绑定域名按托管平台的 DNS 和证书指引操作。
3. 在浏览器打开网站，进入入门、专业或追逐模式试玩。静态托管的好友联机入口仍会显示，建立房间需要后面的 Worker 部署。

可用 <https://ski.example.com/?backend=webgl2> 排查渲染兼容性，实际使用时把域名替换为自己的。手机倾斜控制需要 HTTPS 和浏览器的动作传感器权限。

[Cloudflare Pages Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)

## 在 Cloudflare Workers 部署好友联机

### 2. 先在本地跑 Worker

```sh
npm run check:cloud
npm run dev:cloud
```

`check:cloud` 生成可供 Cloudflare 部署的构建产物。`dev:cloud` 运行本地 Workers 环境。在浏览器打开终端显示的地址，再用两个标签页跑一次创建房间、加入、准备、开滑。页面和 WebSocket 使用同一域名与端口，联机请求发送到 `/multiplayer`，每个房间由 SQLite Durable Object `SkiRoom` 管理。

### 3. 登录、准备域名并部署

1. 准备一个自己的 Cloudflare 账号。在 Cloudflare 添加并激活要用的域名，提前选好专门给游戏使用的子域名，例如 `ski.example.com`。确认没有其他服务占用该主机名。也可以先创建 Workers 默认子域名，用 `workers.dev` 验证，再绑定自定义域名。
2. 执行以下命令，并在浏览器完成 Cloudflare 登录和授权。拥有多个账号时，按 CLI 提示选择域名所在的账户。

   ```sh
   npm exec -- cf auth login
   ```

3. 设置自己的 Worker 名称和主机名。域名只填主机名，无需 `https://` 和路径。选择下面符合当前终端的一套命令。

   PowerShell

   ```powershell
   $env:SKI_GAME_WORKER_NAME = 'my-ski-game'
   $env:SKI_GAME_DOMAIN = 'ski.example.com'
   npm run deploy:cloud
   ```

   macOS 或 Linux shell

   ```sh
   export SKI_GAME_WORKER_NAME=my-ski-game
   export SKI_GAME_DOMAIN=ski.example.com
   npm run deploy:cloud
   ```

   先用 `workers.dev` 验证时，运行部署前清除 `SKI_GAME_DOMAIN`（PowerShell 用 `Remove-Item Env:SKI_GAME_DOMAIN -ErrorAction SilentlyContinue`，Bash 用 `unset SKI_GAME_DOMAIN`）。首次使用 `workers.dev` 时，在 Workers 后台设置账号子域名。若部署后 URL 未启用，在 Worker 的「设置 → 域和路由」里检查 `workers.dev` 开关。

4. 在 Workers 后台打开这次部署的 Worker，检查「设置 → 域和路由」。自定义域名准备好后仍未绑定时，先对照部署输出，再在后台添加「自定义域」。Cloudflare 管理相应 DNS 记录和 TLS 证书，待域名状态生效后再验收。

国内服务器、域名或对外运营有对应备案、接入等要求时，按实际部署地和服务商要求办理。

[Workers 自定义域名](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) · [Workers WebSocket](https://developers.cloudflare.com/workers/runtime-apis/websockets/) · [SQLite Durable Objects](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/)

### 4. 验收与排查

1. 打开生产域名的 HTTPS 首页，等大厅加载后实际滑一段。分别检查电脑和手机横屏。
2. 在同一域名打开两个标签页，输入房间码或邀请链接，验证建房、准备、开滑、聊天和结束后返回。浏览器开发者工具的 Network → WS 中，正常联机握手显示 `101 Switching Protocols`。
3. 还可以运行随仓库附带的联机回归脚本。用自己的 HTTPS 域名替换示例。

   ```powershell
   $env:SKI_MULTIPLAYER_CHECK_URL = 'https://ski.example.com'
   node tools/check-multiplayer.js
   Remove-Item Env:SKI_MULTIPLAYER_CHECK_URL
   ```

   ```sh
   SKI_MULTIPLAYER_CHECK_URL=https://ski.example.com node tools/check-multiplayer.js
   ```

| 现象 | 检查项 |
| --- | --- |
| 首页打不开或证书未就绪 | Worker 是否部署成功，自定义域是否绑定到这个 Worker，DNS 与证书状态是否有效 |
| 页面可玩但无法建房 | 在 Network → WS 查看是否请求自己域名的 `/multiplayer`，检查路由、Worker 日志和 `ROOMS` 绑定 |
| WebSocket 握手报 403 | 用同一个域名打开游戏与好友邀请链接；联机服务校验浏览器的页面来源 |
| Cloudflare 构建提示 Node 版本不支持 | 对照 `node -v` 与 `.nvmrc`，切换至 Node.js 22.23.x，再运行 `npm ci` |

### 5. 以后更新或回滚

更新时在仓库根目录执行 `npm ci`、`npm run check` 和 `npm run check:cloud`。保持同一个 Worker 名称和域名，重新运行 `npm run deploy:cloud`，再做单人和双标签联机验收。

静态托管时保留上一个 `index.html`，可重新上传上一版。Worker 部署可在 Cloudflare 后台的「部署」中选择上一可用版本执行回滚。调整 Durable Object 类或存储结构时，先在独立 Worker 验证迁移并检查回滚限制。

[Workers 版本与回滚](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)
