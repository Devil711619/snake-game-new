# 贪吃蛇小游戏

经典贪吃蛇网页游戏，含 Node.js 后端与**全网排行榜**。

## 快速开始

### 1. 安装依赖

```bash
cd snake-game
npm install
```

### 2. 启动服务器

```bash
npm start
```

### 3. 打开游戏

浏览器访问：**http://localhost:3000**

> 注意：必须通过服务器访问（`npm start`），直接双击 `index.html` 无法连接排行榜 API。

## 操作说明

| 操作 | 按键 |
|------|------|
| 向上 | ↑ / W |
| 向下 | ↓ / S |
| 向左 | ← / A |
| 向右 | → / D |
| 暂停/继续 | 空格 |
| 重新开始 | Enter |

手机端可使用屏幕下方的方向按钮。

## 游戏规则

- 控制蛇吃掉红色食物，每吃一个得 10 分
- 蛇身会变长，移动速度会逐渐加快
- 撞到墙壁或自己的身体则游戏结束
- 填写昵称后，成绩可进入**全网 Top 10** 排行榜
- 个人最高分会从服务器查询当前昵称的历史最佳成绩

## 音效

- 吃食物、开始、暂停、游戏结束、上榜时有音效
- 点击右上角 🔊 按钮可开关音效

## 全网排行榜

- 所有玩家共用同一份排行榜，数据保存在服务器 `data/leaderboard.json`
- 记录昵称、得分、蛇长和日期
- 游戏结束后自动提交成绩（仅分数够进 Top 10 时上榜）
- 点击「刷新」可手动更新排行榜

## API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/health` | 健康检查 |
| GET | `/api/leaderboard` | 获取全网 Top 10 |
| GET | `/api/personal-best?name=昵称` | 查询个人最高分 |
| POST | `/api/leaderboard` | 提交成绩 `{ name, score, length }` |

## 如何让其他玩家玩到

### 局域网（身边多人）

1. 运行 `npm start`
2. 查看本机 IP（Windows：`ipconfig`，找到 IPv4 地址）
3. 把 `http://192.168.x.x:3000` 发给同一 WiFi 下的朋友

### 部署到公网（推荐）

需要能运行 Node.js 的平台，例如：

| 平台 | 说明 |
|------|------|
| [Railway](https://railway.app/) | 拖拽部署，免费额度 |
| [Render](https://render.com/) | 免费 Web Service |
| [Fly.io](https://fly.io/) | 支持全球部署 |
| 自己的云服务器 | 安装 Node.js 后 `npm start` |

部署步骤（以 Render 为例）：

1. 将项目上传到 GitHub
2. 在 Render 创建 Web Service，连接仓库
3. Build Command: `npm install`
4. Start Command: `npm start`
5. 部署完成后获得 `https://xxx.onrender.com` 链接，分享给所有人

> 纯静态托管（GitHub Pages / Netlify Drop）**不支持** Node.js 后端。要用全网排行榜，必须部署到能运行 Node.js 的服务器。

## 项目结构

```
snake-game/
├── index.html      # 游戏页面
├── style.css       # 样式
├── game.js         # 前端逻辑
├── server.js       # 后端 API + 静态文件服务
├── package.json
└── data/           # 排行榜数据（运行时自动创建）
    └── leaderboard.json
```
