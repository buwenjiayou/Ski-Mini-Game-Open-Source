# 网页版改造教程

从换标题和加载图开始，再修改一项两端共用的玩法。开始前在仓库根目录运行 `npm ci` 和 `npm start`，在浏览器打开 <http://localhost:8080/>。每次保存修改后，在另一个终端运行 `npm run build`，再刷新页面。也可以用 <http://localhost:8080/?backend=webgl2> 检查 WebGL2。

## 1. 修改网页名称和大厅

1. 打开 [`template.html`](../template.html)，把 `<title>天空之境</title>` 改成 `<title>极夜滑雪</title>`，更新浏览器标签页的标题。
2. 在同一个文件中搜索 `SKY REALM`，找到大厅标题，把对应的「天空之境」和 `SKY REALM` 改成「极夜滑雪」和 `POLAR NIGHT SKI`。文件里还有一处「天空之境」用于欢迎画面，可换成同一个名称。
3. 重新构建并刷新，检查浏览器标签、大厅和欢迎画面。缩窄浏览器并横屏试玩，确认长标题没有挡住赛道按钮。网页文字的中英文对照位于 [`src/00a_i18n.js`](../src/00a_i18n.js)。微信大厅的标题位于 [`wechat/ui.js`](../wechat/ui.js)。

## 2. 换一张网页加载图

1. 将自己有权发布的横屏 JPEG 放在 `docs/media/`。这个练习可以先用仓库里的 [`sunset.jpg`](media/sunset.jpg)。
2. 打开 [`build.js`](../build.js)，在 `loadingArt` 中把 `slope: 'day.jpg'` 改为 `slope: 'sunset.jpg'`。`slope` 对应入门赛道，`cave` 和 `summit` 是其他加载场景。
3. 重新构建后从大厅进入入门赛道，检查加载图、进度条和文字对比度。构建会把图片嵌入 `dist/index.html`，部署时可以直接上传这个文件。微信构建使用 [`tools/build-wechat.js`](../tools/build-wechat.js) 中的独立素材表。

## 3. 调整两端共用的喷气冷却

1. 打开 [`src/06d_adventure_run.js`](../src/06d_adventure_run.js)，找到 `thrustSkill`，把 `cooldown: 20` 改成 `cooldown: 16`，保留 `duration: 4`。普通模式冷却从启动技能起计时，棕熊追逐模式应用 [`src/06f_chase.js`](../src/06f_chase.js) 中的五倍倍率。
2. 重新构建网页，进入入门赛道后按 `3`。喷气持续约四秒，停止推进时还剩约十二秒冷却。到追逐模式验证冷却从八十秒开始。
3. 同步更新 [`tools/check-adventure.js`](../tools/check-adventure.js) 的三处期望值。启动时的冷却改为 `16`，四秒后的剩余冷却改为 `12`，追逐模式 `thrust` 用例改为 `80`。
4. 运行 `npm run check` 和 `npm run build:wechat`。在微信开发者工具里重新编译并真机预览，再按屏幕上的喷气技能验证同样的变化。 [微信开发与发布教程](wechat.md)

改造完成后，可以部署单人静态站点，也可以用 Cloudflare Workers 提供好友联机。 [网页部署教程](web-deploy.md)
