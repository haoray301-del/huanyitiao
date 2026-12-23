# 换一条

一次只看一件事：一张大照片，一个大标题，随机跳到你平时看不到的领域。

打开：https://haoray301-del.github.io/huanyitiao/
安卓手机用 Chrome 打开，点右上角齿轮，再点“装到桌面”。

## 文件

- `index.html` 页面和全部功能
- `cards.js`、`cards.en.js` 自带的 10 条，中文和英文
- `feed.json` 后来加的内容，加在这里就会出现在软件里
- `img/` 照片，`icons/` 图标，`lib/` 简繁转换
- `sw.js` 断网也能看

## 每天自动写一条草稿

机器人每天用 AI 找一件事、写好、自己核对一遍，然后在 Issues 里开一个帖子通知你。回复 `上线`、`不要`，或者 `改：你的要求`。只有仓库主人的回复有用，不回复就不会上线。

要开始用，先在 Settings → Secrets and variables → Actions → Secrets 里新建一个，名字填 `AI_KEY`，内容填 DeepSeek 的 API key。钥匙只能填在那里，不要写进文件，也不要贴在帖子里。
想马上写一条：Actions → 每天写一条草稿 → Run workflow。

换别家 AI：同一页的 Variables 里新建 `AI`，填 `deepseek`、`openai`、`claude` 或 `doubao`，再把 `AI_KEY` 换成那家的。默认用“省钱”那档。想每天都用“更聪明”，新建 `AI_LEVEL`，填 `smart`；只想用一次，在 Run workflow 的小框里选。

- `maker.js` 写稿引擎，软件里的“我的 AI”用的是同一份
- `bot/` 机器人，`drafts/` 等你点头的草稿

## 照片和文字

照片的作者和授权写在每条内容里，各按原授权使用。`lib/` 里是 opencc-js，授权文件在同一个文件夹。
文章根据每条末尾列出的来源写成。
"加点修改"
