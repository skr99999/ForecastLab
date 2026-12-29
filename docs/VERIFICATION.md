# ForecastLab v1.0.0 验证记录

[返回项目](../README.md) · [评分定义](METHOD.md) · [使用手册](GUIDE.md)

验证日期为 2026-12-29。所有问题、模型、概率、输入材料和核验结果均为合成数据。演示分数只用于检查软件，不代表实际的个人或模型能力。Windows x64，Node.js 24.19.0，npm 11.17.0，.NET SDK 8.0.202。应用代码对应 [497c8e6](https://github.com/skr99999/ForecastLab/commit/497c8e6)，网页版对应[静态发布记录](https://github.com/skr99999/ForecastLab/actions/runs/52510652173)。

## 如何复跑

在仓库根目录安装锁定的依赖，准备 Chromium 与 WebKit。请让本机 4173 端口保持可用。浏览器测试自动启动并关闭预览服务，在新的临时浏览器空间里操作合成题。

```sh
npm ci
npx playwright install chromium webkit
npm run verify
```

| 检验 | 结果 | 重点 |
| --- | --- | --- |
| [单元与存储测试](../tests) | 29 / 29 通过 | 评分、盲测、版本、截止、备份、并发、示例隔离 |
| 类型检查与应用构建 | 通过 | TypeScript 与 Vite，离线清单包含 9 个静态资源 |
| [桌面浏览器流程](../e2e/lab.spec.ts) | 7 / 7 通过 | Chromium，1440 × 920 |
| [手机视口流程](../playwright.config.ts) | 7 / 7 通过 | WebKit，模拟 iPhone 13，390 × 844 |
| Windows x64 | 构建及独立启动通过 | .NET Framework 4.8，WebView2，独立临时用户目录 |
| [已发布网页](https://skr99999.github.io/ForecastLab/) | 两种引擎均返回 HTTP 200 | 开启离线后刷新，提交个人判断，揭示两份合成模型答卷 |

浏览器的 7 个流程覆盖个人首判与多份模型答卷、保留原判断、导出到另一个浏览器空间并恢复、图表与窄屏布局、按分歧原因与模型筛选、从盲测练习走到模拟结算、断网重开和追加判断。公开网页加载并进入示例的观察窗口内，仅记录到应用路径下的 GET 请求。主动访问外部证据、复制提示词给其他服务不在这个范围内。

在 Chromium 和 WebKit 分别检查了 10 个页面与 15 种宽度的组合，宽度从 320 到 1920 CSS 像素。300 次检查未发现整页横向溢出，宽表格在容器内滚动。用 axe-core 抽查桌面和手机视口的概览、题目、列表、校准、对照、备份、指南和新建表单，所选规则未报告违规。以上为浏览器测试，未在实体 iPhone 或 Android 上验收，也不构成完整的无障碍认证。

## 最容易误算的场景

| 合成情形 | 已检验的行为 |
| --- | --- |
| 截止前 1 毫秒、截止瞬间 | 前者允许预测，后者拒绝预测并允许结算。提前锁定后仍须到期才计分 |
| 回拨记录时间、未来时间、无效概率和网址 | 拒绝违反事件顺序或字段约束的写入。拒绝用无链接的「来源」核验 |
| 同一毫秒追加两版、两个窗口同时保存 | 按事件序号选版本。并发写同一版本只允许一次成功，旧窗口不能覆盖已写入的判断 |
| 模型答卷题号不匹配、用户已看到答卷 | 错配导入失败且不回显隐藏内容。主动声明已看过的首判不入独立前后对照 |
| 提前知道结果、未核验、无法判定、取消 | 早知截点起的版本保留且排除。没有二元结果的题不计分 |
| 25% 首判 → 揭示 → 65% 决定 → 后改 95%，结果发生 | 前后损失 0.5625 和 0.1225，改善 0.4400。末版单独评分 0.0025 |
| 保留判断、没有回应、多次标记同一原因 | 保留计零，未回应不进入均值，同一原因每题至多一次 |
| CSV 中有公式前缀、引号、换行，Markdown 中有代码围栏 | 原始内容可恢复，导出阅读字段转义。缺行、校验失败和冲突历史均拒绝写入 |
| 旧备份、新增版本、整批导入中一题分叉 | 旧记录不回滚，合法后续只追加，存在分叉时整批不写入 |

## 与独立计算工具对照

[评分测试](../tests/metrics.test.ts)包含 10,000 行确定性的合成输入。将相同的输入分别交给本项目和 scikit-learn 1.7.2 的 [brier_score_loss](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.brier_score_loss.html) 与 [calibration_curve](https://scikit-learn.org/stable/modules/generated/sklearn.calibration.calibration_curve.html)。以下 Python 代码可独立生成参考值，不是运行应用的依赖。

```python
import numpy as np
from sklearn.metrics import brier_score_loss
from sklearn.calibration import calibration_curve

i = np.arange(10_000)
p = (((193*i) % 10_000 + 0.5) / 100) / 100
y = (((37*i + 13) % 997) / 997 < (i % 317) / 317).astype(int)
rate, expected = calibration_curve(y, p, n_bins=10, strategy="uniform")
print(brier_score_loss(y, p))
print(100 * expected, 100 * rate)
print(100 * np.mean(np.abs(expected - rate)))  # 每箱恰好 1000 题
```

| 指标 | 实测 |
| --- | --- |
| ForecastLab 平均 Brier | 0.3332663725000013 |
| scikit-learn 平均 Brier | 0.33326637249999996 |
| Brier 绝对差 | 1.33 × 10⁻¹⁵ |
| 十档平均概率的最大绝对差 | 4.44 × 10⁻¹⁶ |
| 十档发生率的最大绝对差 | 5.55 × 10⁻¹⁷ |
| ECE | 25.12 个百分点 |

差值按 0 至 1 计算。该组输入避开内部分箱边界，单独用固定案例测试 0%、10%、50%、100% 和空档的归属。

## 大批量恢复

在独立 Chromium 临时空间内，将 [demoData](../src/demo.ts) 的时钟固定到 `Date.UTC(2026, 11, 29)`。循环取前 32 道已结算题，逐题分配新 UUID，生成 2,000 道问题。调用 [openJournal](../src/core/store.ts) 写入独立测试库并读回，得到 13,192 条后续事件、6,000 条按题按人选出的分数和 2,000 组有效前后配对。依次调用[导出和恢复函数](../src/core/archive.ts)，逐格式比较整组记录的序列化内容，包含原文、时间、标签和版本顺序。

| 格式 | 这批样本的文件字节数 | 解码后的记录 |
| --- | ---: | --- |
| JSON | 4,687,945 | 完全一致 |
| CSV | 7,335,450 | 完全一致 |
| Markdown | 6,998,131 | 完全一致 |

该检查针对本次样本规模。整个备份需在内存中处理，文件容量上限取决于设备、可用空间与浏览器策略。手机迁移前请保留原文件。实际跨浏览器空间下载和上传另由端到端测试覆盖。

## Windows 包与升级

```powershell
npm.cmd run windows
Get-FileHash -LiteralPath 'release\ForecastLab-win-x64.zip' -Algorithm SHA256
Get-Content -LiteralPath 'release\SHA256SUMS.txt'
```

下载[发布的 Windows x64 压缩包](https://github.com/skr99999/ForecastLab/releases/download/v1.0.0/ForecastLab-win-x64.zip)后，计算 ZIP 的 SHA-256，与[同次发布的 SHA256SUMS.txt](https://github.com/skr99999/ForecastLab/releases/download/v1.0.0/SHA256SUMS.txt)对照。校验值不能替代代码签名，本版本没有签名。

从 Git 仓库构建时，.NET 会把当前提交号写入可执行文件的产品版本。复核源码与发布包时应先检出同一标签，再比较解压后的 17 个应用文件。重新打包时即使内部文件内容相同，归档时间等元数据也可能改变 ZIP 的哈希。

实际启动 Windows 程序，在隔离的 WebView2 用户目录创建一条 71% 的合成判断，经系统保存对话框导出 JSON 并核对，关闭后重新打开。升级到本版后仍能读出原始概率。另核对合成题 82% → 87% 的改善为 +0.0155，「时间估计」筛选返回 3 题。未接触使用者的默认应用数据目录。

## 证据范围

测试覆盖本地行为、计分和记录的一致性。软件无法为来源的真实性、模型身份、设备时钟或底层数据库提供外部证明。没有使用真实的私人预测，也没有从这些合成案例推断任何模型有益或有害。
