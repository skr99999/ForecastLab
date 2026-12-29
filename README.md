# ForecastLab

在同一个问题上，你和 AI 为什么会有不同判断？哪些建议真的让你的概率更接近结果？

ForecastLab 是一款中文、本地优先的二元事件预测日志。先独立写下概率与依据，再揭示各模型的回答。核验结果时，回看当时的分歧，以及保留或修订判断带来的分数变化。不涉及真钱或下注。

**[打开网页版](https://skr99999.github.io/ForecastLab/)**　·　**[试做一道盲测题](https://skr99999.github.io/ForecastLab/#/demo/q/00000000-0000-4000-8000-000000000045)**　·　**[下载 Windows x64 版](https://github.com/skr99999/ForecastLab/releases/latest/download/ForecastLab-win-x64.zip)**

[使用手册](docs/GUIDE.md)　·　[评分与设计依据](docs/METHOD.md)　·　[验证记录](docs/VERIFICATION.md)　·　[发行版本](https://github.com/skr99999/ForecastLab/releases)

![ForecastLab 判断概览。展示合成空间中的 40 道问题，32 道有有效前后对照。](docs/images/overview.png)

> 图中所有人物判断、模型、材料、事件结果均为合成示例。个人空间首次打开为空。示例空间仅驻留内存，刷新重置。

## 第一次使用

1. **先试一题。** 打开上面的盲测题，写下你的概率和理由。揭示两份合成模型答卷，保留或修订判断，再查看模拟核验材料。这个练习可以直接走到结算。
2. **记录真实问题。** 返回「我的记录」，选择「新建预测」。写清主题、截止时间、哪些证据算发生，以及不计入的情况。题面一经提交即固定。
3. **让各模型独立回答。** 锁定自己的判断。把本题的独立提示词分别发到各模型的新对话，手动录入或粘贴 JSON。也可以事先导入别人准备的密封答卷文件。软件不需要 API 密钥，不会替你向模型发请求。
4. **记录分歧。** 揭示时会固定你看到的版本。选择保留或修订，说明原因，可勾选影响你的模型。此后的新消息和再修订都会单独保留。
5. **到期自行核验。** 到期只锁定预测。附来源或由你确认结果。可继续等待、标记无法判定或取消。后两种均不计分。

## 复盘时可以查什么

| 问题 | 入口 | 如何理解 |
| --- | --- | --- |
| 我在哪些题上容易过度自信？ | 概率校准 → 判断偏差 | 按主题或预测周期看方向置信偏差，正值代表平均把握高于实际命中率 |
| 我说的 70% 有多少兑现？ | 概率校准 → 曲线 | 点击概率分箱，查看平均概率、实际发生率、题数和对应问题 |
| 哪个模型倾向于高估？ | 人机对照 → 同题表现与分歧 | 事件偏差为正表示高估发生率。点击模型名回看分歧大的问题 |
| 为什么会得出不同结论？ | 题目详情 → 追加复盘 → 人机对照 | 标记基准率、定义差异、信息时差等原因，按原因和参考模型找回相似案例 |
| 参考 AI 以后有改善吗？ | 人机对照 → 逐题复盘 | 比较同题揭示前的判断与首次明确决定。保留计零，缺失不计，正值代表改善 |
| 后来的信息改变了什么？ | 题目详情 → 版本时间线 | 查看每个版本的概率、依据、反证、链接、原文和记录时间 |

二元 Brier 分数为 `(p − y)²` 的平均，范围 0 到 1，越低越好。首版和末版可切换。每人每题只计一个版本。前后分差是观察结果，不能单独证明 AI 带来因果改善。详见[样本选择与计算方法](docs/METHOD.md)。

## 使用与保管

- **Windows** 请完整解压 ZIP，保留 `www` 和运行库，双击 `ForecastLab.exe`。需要 Windows x64、.NET Framework 4.8 和 [Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。无需启动服务器。发行包未做代码签名。
- **手机** 用 Safari 或 Chrome 打开[网页版](https://skr99999.github.io/ForecastLab/)，从浏览器菜单添加到主屏幕。第一次需要联网。离线资源准备好后可断网重开。
- **本地记录** 存在当前应用或浏览器的 IndexedDB，桌面、不同浏览器和手机各自独立。没有云账户或自动同步。不要把隐私浏览窗口作为长期存储位置。清除站点数据、卸载应用或设备故障都可能导致丢失。
- **迁移** 在「数据与备份」导出 JSON，传到新设备后恢复。CSV 和 Markdown 也能往返恢复本工具的完整备份。文件含明文原始材料和未揭示答案，应单独安全保存。不要将个人数据放入仓库。
- **证据边界** 应用只追加历史，无法改写已保存版本。备份校验可发现意外损坏。设备所有者仍能改动系统时钟、底层存储或重制备份。本工具不提供第三方可信时间戳、来源自动查证或模型身份认证。

## 从源码运行

建议使用 Node.js 24 和 npm。源码使用 React、TypeScript、Vite、IndexedDB。只需静态文件即可部署。

```sh
git clone https://github.com/skr99999/ForecastLab.git
cd ForecastLab
npm ci
npm run dev
```

| 命令 | 用途 |
| --- | --- |
| `npm test` | 运行评分、版本、导入和并发存储测试 |
| `npm run build` | 类型检查，生成 `dist/` 与离线缓存清单 |
| `npm run preview` | 在 `http://127.0.0.1:4173/` 预览构建，先运行 build |
| `npx playwright install chromium webkit` | 准备浏览器测试环境 |
| `npm run verify` | 依次运行单元测试、构建和两种浏览器的端到端测试 |
| `npm run windows` | 在 Windows 上构建应用、ZIP 和 SHA-256 校验文件。需要 .NET 8 SDK 与 .NET Framework 4.8 开发包 |

自行部署时只发布干净构建的 `dist/` 内容，使用 HTTPS 和固定的独立来源。直接双击 `index.html` 不支持完整功能。GitHub Pages 使用 `gh-pages` 分支的静态文件，源码位于 `main` 分支。换域名、端口或浏览器前请先备份。

## 代码与参考

- [不可覆写的事件记录](src/core/journal.ts)、[本地数据库](src/core/store.ts)、[备份与迁移](src/core/archive.ts)
- [概率评分与人机对照](src/core/metrics.ts)、[模型答卷协议](src/core/answers.ts)、[合成数据](src/demo.ts)
- [交互界面](src/ui)、[Windows 容器](desktop/Program.cs)、[离线资源](scripts/worker.js)

复用了 [Fatebook](https://github.com/Sage-Future/fatebook) 的隐藏与按人取版本思路，以及 [Prognos](https://github.com/JakeJasko/prognos) 的二元评分与分箱实现。参考 [Decision Log](https://github.com/Warlockobama/decision-log) 的事前理由与反证记录设计。[研究和适配细节](docs/METHOD.md)及[第三方许可](public/THIRD_PARTY_NOTICES.txt)随项目提供。
