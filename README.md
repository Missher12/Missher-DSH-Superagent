# Gemini-SuperAgent 的 DSH 插件

根目录包含 Gemini-SuperAgent 原版网页。原始入口、页面组件、样式和图片直接保存在原路径。运行网页可以继续使用 AI Studio 的设计预览。

`plugin/` 提供 Cordis 插件、DSH 会话和执行引擎。构建插件时，`plugin/scripts/prepare-studio.mjs` 把根目录的网页复制到 `plugin/.studio/`，应用 `plugin/studio/host.patch` 和宿主适配文件，再使用 Vite 构建。生成目录可删除后重建。更新原版后若补丁不能干净应用，构建会报错并指明文件。

## 源码分工

- `src/` 保存 Gemini 工作台原版页面。DSH 专用组件在 `plugin/studio/overlay/` 直接维护，构建时会覆盖到相同的网页路径。成员抽屉由 `NodeDetailSessionModal` 组合节点详情、上下文片段和宿主原生会话。
- `plugin/studio/shared/` 保存工作台与后端共用的数据类型和任务拆解校验。后端可在干净检出中单独执行类型检查和测试。
- `plugin/src/app/studio.ts` 负责把运行数据转换为工作台快照及增量。`studio-planning.ts` 调用 DSH 模型并校验返回的团队方案。`plugin/src/client/studio-host.tsx` 在宿主中挂载对应成员的原生会话。
- `plugin/studio/host.patch` 接入原版页面中需要 DSH 行为的位置。请修改原版、适配组件或该补丁的源文件。`plugin/.studio/` 仅存放构建时生成的文件。

## 使用

在 DSH 侧栏打开 **Superagent**，点插件左上角的工作区切换器，可以切换任务、添加工作区或派发新任务。点画布成员，右侧可进入官方对话、轨迹和上下文。插件内容宽度低于 896 像素时，点左上角菜单打开项目侧栏。

## 开发与安装

从仓库根目录执行下列命令安装依赖并构建插件。网页开发使用 `bun run dev`，前端类型检查使用 `bun run lint`。DSH 工作台类型检查使用 `pnpm --dir plugin typecheck:studio`，宿主适配和执行服务使用 `pnpm --dir plugin typecheck` 和 `pnpm --dir plugin test`。

```sh
bun install --frozen-lockfile
pnpm --dir plugin install --frozen-lockfile
bun run build:plugin
bun run pack:plugin
```

本地安装包位于 `delivery/`。已有 DSH 可更新原 `@missher/dsh-superagent` 实例。具体步骤见 [安装说明](plugin/docs/studio.md)。
