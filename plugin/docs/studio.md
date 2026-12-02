# SuperAgent Studio 2.0 本地试用

在 DSH 侧栏打开 Superagent。使用任务切换器或新建任务进入 AI Studio 版工作台。任务看板、设置、帮助、工作区在工作台菜单中。

团队任务支持选择项目或独立目录，设置模型、权限、返工上限、成员依赖和验收命令。点击创建后进入总执行的 DSH 会话，单独发送“开工”开始执行。单成员任务点击创建后直接进入派发。点画布成员查看 DSH 原生对话、轨迹、上下文及宿主扩展。关闭成员详情后，可点另一个画布节点进入其会话。尚未派发的成员会显示等待会话。

画布支持拉线、断开依赖、添加下级、修改职责和独立审查。暂停分支控制后续派发。移出工作台的已结束任务保留原会话和磁盘文件。在交付面板点击文件可预览和下载。MCP、飞书、GitHub 使用原插件的账户与授权。设置中的「DSH 高级管理」可打开完整来源管理、凭据和策略。

## 安装到已有 DSH

在空闲时使用 DSH 的插件管理更新已有的 `@missher/dsh-superagent` 实例，选择本地安装包。如使用官方命令行，在当前插件停用后运行以下命令，再启用同一实例。

```sh
"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh" plugin --profile desktop add /绝对路径/missher-dsh-superagent-2.0.11.tgz
```

源码构建需要 Node 24、pnpm 和 Bun。Gemini-SuperAgent 根目录执行 `bun install --frozen-lockfile` 和 `pnpm --dir plugin install --frozen-lockfile`，之后执行 `bun run build:plugin` 和 `bun run pack:plugin`。正式插件直接使用 DSH 的模型目录，AI 拆解无需另配 Gemini 密钥。


新建团队任务时，点击「AI 自动拆解分工」会预览成员、职责、依赖和验收项。执行方式沿用高级执行配置中的选择。普通目录和独立任务目录使用同目录串行，已提交且干净的 Git 项目根目录可选择独立工作树。点击「创建并进入会话」后仍处于讨论阶段，由用户确认开工。
