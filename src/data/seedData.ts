import type {
  AppSettings,
  TeamProject,
  WorkspaceItem,
} from '../types/superagent';

export const MODEL_OPTIONS = [
  { id: 'dsh-default', label: '跟随 DSH 默认模型' },
  { id: 'deepseek-reasoner', label: 'DeepSeek Reasoner (R1)' },
  { id: 'deepseek-chat', label: 'DeepSeek V3.2' },
  { id: 'claude-sonnet-4', label: 'Claude Sonnet 4' },
  { id: 'gpt-5-codex', label: 'GPT-5 Codex' },
];

export const EFFORT_OPTIONS: { id: 'low' | 'medium' | 'high'; label: string }[] = [
  { id: 'low', label: '轻量思考' },
  { id: 'medium', label: '标准思考' },
  { id: 'high', label: '深度推理' },
];

export const PERMISSION_OPTIONS: { id: 'follow_dsh' | 'read_only' | 'workspace_write' | 'full_auto'; label: string; desc: string }[] = [
  { id: 'follow_dsh', label: '跟随 DSH 权限', desc: '沿用当前宿主会话的读写与命令策略' },
  { id: 'read_only', label: '只读分析', desc: '仅允许读取文件与检索代码，禁止修改磁盘' },
  { id: 'workspace_write', label: '工作区读写', desc: '可在任务目录或独立 worktree 内修改并运行测试' },
  { id: 'full_auto', label: '自动执行测试与提交', desc: '允许本地交付提交，仍禁止自动推送远端' },
];

export const TEAM_PRESETS = [
  {
    id: 'fullstack',
    name: '全栈研发交付团队',
    summary: '策划拆解 → 前端与后端并行实现 → 独立审查验收',
    members: [
      { id: 'm-fe', name: '前端实施', responsibility: 'implementer' as const, instructions: '负责界面组件重构、状态同步与交互验证，交付可运行页面与组件单测。' },
      { id: 'm-be', name: '后端实施', responsibility: 'implementer' as const, instructions: '负责接口契约、数据持久化与边界错误处理，保证接口兼容。' },
      { id: 'm-qa', name: '独立审查', responsibility: 'reviewer' as const, instructions: '独立运行构建与集成检查命令，核对需求偏差与潜在缺陷，退回问题项。' },
    ],
  },
  {
    id: 'audit',
    name: '架构审查与修复',
    summary: '策划定界 → 安全与性能排查 → 针对性修复 → 复核验收',
    members: [
      { id: 'm-audit', name: '代码审计', responsibility: 'implementer' as const, instructions: '定位鉴权、并发与状态一致性问题，输出可复现清单。' },
      { id: 'm-fix', name: '缺陷修复', responsibility: 'implementer' as const, instructions: '按审计清单最小化修改代码，补充回归测试。' },
      { id: 'm-review', name: '独立审查', responsibility: 'reviewer' as const, instructions: '核验回归用例并确认无次生破坏。' },
    ],
  },
  {
    id: 'mcp-bridge',
    name: '飞书与 MCP 专项接入',
    summary: '策划接口定义 → MCP 桥接实施 → 飞书回传联调 → 独立验收',
    members: [
      { id: 'm-mcp', name: 'MCP 桥接', responsibility: 'implementer' as const, instructions: '实现 Streamable HTTP 与 stdio 协议适配与工作区白名单校验。' },
      { id: 'm-feishu', name: '飞书回传', responsibility: 'implementer' as const, instructions: '处理工单卡片状态回传与断线重连等待逻辑。' },
      { id: 'm-verify', name: '联调检验', responsibility: 'reviewer' as const, instructions: '模拟重载、撤权与失败重试场景，输出完整验收证据。' },
    ],
  },
];

export const INITIAL_WORKSPACES: WorkspaceItem[] = [
  {
    id: 'ws-root',
    title: 'Superagent 独立任务区',
    directory: '~/.dsh/superagent-local/tasks',
    isGitRepo: false,
    isRootTaskDir: true,
    lastUsedAt: '刚刚',
  },
  {
    id: 'ws-checkout',
    title: 'omni-pay-gateway',
    directory: '/Users/missher/Projects/omni-pay-gateway',
    isGitRepo: true,
    branch: 'main',
    lastUsedAt: '10 分钟前',
  },
  {
    id: 'ws-dsh-ui',
    title: 'Missher-DSH-Superagent',
    directory: '/Users/missher/Projects/Missher-DSH-Superagent',
    isGitRepo: true,
    branch: 'feat/ui-refactor',
    lastUsedAt: '26 分钟前',
  },
  {
    id: 'ws-feishu',
    title: 'feishu-ops-bridge',
    directory: '/Users/missher/Projects/feishu-ops-bridge',
    isGitRepo: true,
    branch: 'release/2.4',
    lastUsedAt: '2 小时前',
  },
  {
    id: 'ws-docs',
    title: 'internal-api-specs',
    directory: '/Users/missher/Documents/workspace/internal-api-specs',
    isGitRepo: true,
    branch: 'main',
    lastUsedAt: '昨日 19:40',
  },
];

export const INITIAL_TEAMS: TeamProject[] = [
  {
    id: 'team-pay-01',
    code: 'team-20261126-01',
    kind: 'team',
    name: '支付网关幂等重试与控制台重构',
    objective: '基于现有 omni-pay-gateway 仓库，在独立 Git worktree 中并行完成幂等队列引擎升级、异常重试面板 UI 重构，并由独立审查运行集成测试后交付总指挥。',
    phase: 'reviewing',
    executionMode: 'git_parallel',
    workspaceName: 'omni-pay-gateway',
    directory: '/Users/missher/Projects/omni-pay-gateway',
    permission: 'workspace_write',
    maxReworkRounds: 3,
    currentReworkRound: 1,
    updatedAt: '17:52',
    createdAt: '2026-11-26 16:10',
    defaultModel: { modelId: 'deepseek-reasoner', effort: 'high' },
    sourceDelivery: {
      source: 'github',
      targetLabel: 'GitHub PR #408 · omni-pay-gateway',
      state: 'sent',
    },
    reworkArcs: [
      {
        id: 'rw-1',
        fromId: 'reviewer-qa',
        toId: 'impl-backend',
        count: 1,
        reason: '幂等键在并发超时回滚时缺少事务锁，需补充单元测试并重新提交交付',
        active: true,
      },
    ],
    deliverables: [
      {
        path: 'src/retry/idempotency-guard.ts',
        memberId: 'impl-backend',
        memberName: '后端引擎',
        changeType: 'modified',
        linesAdded: 86,
        linesRemoved: 19,
        updatedAt: '17:46',
        language: 'typescript',
        content: `export interface IdempotencyRecord {
  key: string;
  status: 'pending' | 'committed' | 'failed';
  attempt: number;
  lockedUntil: number;
}

export class IdempotencyGuard {
  private readonly records = new Map<string, IdempotencyRecord>();

  acquire(key: string, nowMs: number, ttlMs = 30000): { granted: boolean; attempt: number } {
    const existing = this.records.get(key);
    if (existing && existing.status === 'committed') {
      return { granted: false, attempt: existing.attempt };
    }
    if (existing && existing.status === 'pending' && existing.lockedUntil > nowMs) {
      return { granted: false, attempt: existing.attempt };
    }
    const nextAttempt = (existing?.attempt ?? 0) + 1;
    this.records.set(key, {
      key,
      status: 'pending',
      attempt: nextAttempt,
      lockedUntil: nowMs + ttlMs,
    });
    return { granted: true, attempt: nextAttempt };
  }

  commit(key: string): void {
    const existing = this.records.get(key);
    if (existing) {
      this.records.set(key, { ...existing, status: 'committed', lockedUntil: 0 });
    }
  }
}`,
      },
      {
        path: 'src/ui/RetryQueueTable.tsx',
        memberId: 'impl-frontend',
        memberName: '前端工作台',
        changeType: 'added',
        linesAdded: 142,
        linesRemoved: 0,
        updatedAt: '17:38',
        language: 'tsx',
        content: `import React from 'react';

export interface RetryRow {
  orderId: string;
  channel: string;
  attempts: number;
  amount: string;
  state: 'retrying' | 'succeeded' | 'manual';
}

export function RetryQueueTable({ rows, onRetry }: { rows: RetryRow[]; onRetry: (id: string) => void }) {
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-slate-200 text-xs text-slate-500">
          <th className="py-2.5 font-medium">订单编号</th>
          <th className="py-2.5 font-medium">通道</th>
          <th className="py-2.5 font-medium text-right">重试次数</th>
          <th className="py-2.5 font-medium text-right">金额</th>
          <th className="py-2.5 font-medium text-right">操作</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((row) => (
          <tr key={row.orderId}>
            <td className="py-2.5 numeric-text">{row.orderId}</td>
            <td className="py-2.5">{row.channel}</td>
            <td className="py-2.5 text-right numeric-text">{row.attempts}</td>
            <td className="py-2.5 text-right numeric-text">{row.amount}</td>
            <td className="py-2.5 text-right">
              <button type="button" onClick={() => onRetry(row.orderId)}>
                立即重试
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}`,
      },
      {
        path: 'docs/delivery-verification-report.md',
        memberId: 'reviewer-qa',
        memberName: '独立审查',
        changeType: 'report',
        linesAdded: 54,
        linesRemoved: 0,
        updatedAt: '17:51',
        language: 'markdown',
        content: `# 独立审查与接口验收记录

## 验收摘要
- 前端控制台组件已通过类型检查与空态边界核验。
- 后端幂等锁在首轮审查中发现并发回滚竞态，已退回「后端引擎」完成第 1 轮返工。
- 返工提交 \`a8f20c9\` 已重新合入最终集成 worktree，正在执行最终回归复审。

## 已执行检查命令
1. \`pnpm test --filter retry-guard\` — 通过（14 / 14 用例）
2. \`pnpm typecheck\` — 通过（0 错误）
3. \`node scripts/replay-webhook.mjs --concurrency=20\` — 复审执行中`,
      },
    ],
    interfaceChecks: [
      {
        id: 'chk-1',
        name: '幂等锁并发单元测试',
        command: 'pnpm test --filter retry-guard',
        status: 'passed',
        memberName: '独立审查',
        runAt: '17:49',
        output: 'PASS src/retry/idempotency-guard.spec.ts (14 passed, 0 failed, 312ms)',
      },
      {
        id: 'chk-2',
        name: '前端类型与构建检查',
        command: 'pnpm --filter console typecheck && pnpm --filter console build',
        status: 'passed',
        memberName: '独立审查',
        runAt: '17:41',
        output: 'tsc --noEmit completed cleanly. vite build produced 3 chunks in 1.84s.',
      },
      {
        id: 'chk-3',
        name: '20 并发 Webhook 重复投递压测',
        command: 'node scripts/replay-webhook.mjs --concurrency=20',
        status: 'pending',
        memberName: '独立审查',
        runAt: '等待复审完成',
        output: '前置后端返工已送达，正在独立集成工作区运行复审脚本。',
      },
    ],
    unverifiedNotes: [
      '生产灰度环境的第三方通道回调延迟需在合并 PR 后通过观测面板验证。',
    ],
    roomMessages: [
      {
        id: 'rm-1',
        fromName: '总指挥',
        toName: '策划',
        kind: 'handoff',
        timestamp: '16:12',
        content: '已完成需求澄清：使用 Git 独立并行模式，不动主工作树，重点保证幂等键防重入与控制台表格数字字形清晰。',
      },
      {
        id: 'rm-2',
        fromName: '策划',
        toName: '后端引擎 · 前端工作台',
        kind: 'handoff',
        timestamp: '16:18',
        content: '已创建 2 个并行 worktree 分支并下发接口契约；前端与后端并行实施，完成后汇入「独立审查」。',
      },
      {
        id: 'rm-3',
        fromName: '独立审查',
        toName: '后端引擎',
        kind: 'review_return',
        timestamp: '17:24',
        content: '退回返工：并发超时期内未校验 lockedUntil，可能导致重复扣款回调。',
        reason: '缺少 pending 态锁过期判定',
      },
      {
        id: 'rm-4',
        fromName: '后端引擎',
        toName: '独立审查',
        kind: 'update',
        timestamp: '17:46',
        content: '已完成返工修复并提交本地交付记录 a8f20c9，补充了 6 条并发竞争单测，请复审。',
      },
    ],
    events: [
      {
        id: 'ev-4',
        timestamp: '17:48:30',
        category: 'delivery',
        title: '前置返工交付已自动汇入集成工作区',
        detail: '本地交付提交 a8f20c9 无冲突合并，触发「独立审查」复审。',
      },
      {
        id: 'ev-3',
        timestamp: '17:24:11',
        category: 'review',
        title: '独立审查触发第 1 轮局部返工',
        detail: '退回目标：后端引擎；保留「前端工作台」已验收交付，不重跑无关节点。',
      },
      {
        id: 'ev-2',
        timestamp: '16:18:22',
        category: 'handoff',
        title: '策划完成分工拆解与并发派发',
        detail: '并行启动「后端引擎」与「前端工作台」，并发占用 2 / 3 席位。',
      },
      {
        id: 'ev-1',
        timestamp: '16:10:04',
        category: 'dispatch',
        title: '创建并行团队并初始化 Git Worktree',
        detail: '以 Git 独立并行模式派单，目标仓库 /Users/missher/Projects/omni-pay-gateway，已启用原生子代理拦截。',
        policyVersion: 'v2.4.0',
      },
    ],
    members: [
      {
        id: '$commander',
        name: '总指挥',
        responsibility: 'commander',
        instructions: '理解用户目标与边界约束，完成后统一汇总真实交付文件、检查证据与未验证事项。',
        parentId: null,
        dependencies: [],
        status: 'completed',
        model: { modelId: 'deepseek-reasoner', effort: 'high' },
        deliveredFilesCount: 0,
        reworkCount: 0,
        contextPercent: 24,
        updatedAt: '16:12',
        messages: [
          {
            id: 'c-1',
            role: 'user',
            senderLabel: '你',
            timestamp: '16:10',
            content: '在 omni-pay-gateway 里用 Git 独立并行方式重构幂等重试引擎和异常队列控制台，注意别改我的主工作树，所有数字遵循普通圆形 0 规范。',
          },
          {
            id: 'c-2',
            role: 'assistant',
            senderLabel: '总指挥',
            timestamp: '16:12',
            content: '已确认需求范围与执行约束：\n1. 执行方式采用 **Git 独立并行**，所有成员在独立分支与 worktree 中开发，仅创建本地交付提交，不推送远端、不改动原工作树。\n2. 已将需求与验收标准交接给「策划」，待「独立审查」通过并由策划复核后，在此会话汇总最终成品目录与检查报告。',
            handoffTarget: '策划',
          },
        ],
      },
      {
        id: 'coordinator',
        name: '策划',
        responsibility: 'planner',
        instructions: '拆解分工、定义接口验收命令与依赖拓扑，审核通过后执行最终复核并移交总指挥。',
        parentId: '$commander',
        dependencies: ['$commander'],
        status: 'waiting',
        model: { modelId: 'deepseek-reasoner', effort: 'high' },
        deliveredFilesCount: 0,
        reworkCount: 0,
        contextPercent: 38,
        updatedAt: '17:48',
        messages: [
          {
            id: 'p-1',
            role: 'system',
            senderLabel: '系统交接',
            timestamp: '16:12',
            content: '收到总指挥需求交接，目标仓库：/Users/missher/Projects/omni-pay-gateway',
          },
          {
            id: 'p-2',
            role: 'assistant',
            senderLabel: '策划',
            timestamp: '16:18',
            content: '已完成分工编排与接口契约定义：\n- **后端引擎**（分支 `team-01/backend`）：重构 `IdempotencyGuard`，补齐并发锁与过期回收。\n- **前端工作台**（分支 `team-01/frontend`）：新建 `RetryQueueTable` 并对齐紧凑列表与数字字形规范。\n- **独立审查**（分支 `team-01/integration`）：待前后端均交付后自动合并并运行 3 项真实验收命令。',
            toolCalls: [
              {
                id: 'tc-p1',
                toolName: 'orchestrator_team.revise_plan',
                summary: '配置 2 个并行实施节点与 1 个汇合审查节点',
                durationMs: 184,
                status: 'ok',
                outputSnippet: 'Plan revision 2 applied. 3 acceptance checks registered.',
              },
            ],
          },
        ],
      },
      {
        id: 'impl-backend',
        name: '后端引擎',
        responsibility: 'implementer',
        instructions: '实现幂等键锁、并发超时回收及单元测试，输出真实可验证的代码提交。',
        parentId: 'coordinator',
        dependencies: ['coordinator'],
        status: 'completed',
        model: { modelId: 'deepseek-reasoner', effort: 'high' },
        worktreeBranch: 'team-01/backend',
        lastTool: 'run_tests',
        deliveredFilesCount: 1,
        reworkCount: 1,
        contextPercent: 52,
        updatedAt: '17:46',
        messages: [
          {
            id: 'b-1',
            role: 'system',
            senderLabel: '策划派发',
            timestamp: '16:18',
            content: '请在独立 worktree 分支 team-01/backend 中升级 IdempotencyGuard，确保同键并发请求不会穿透。',
          },
          {
            id: 'b-2',
            role: 'assistant',
            senderLabel: '后端引擎',
            timestamp: '17:46',
            content: '已根据独立审查的退回意见完成第 1 轮返工修复：\n- 在 `acquire()` 中增加 `lockedUntil > nowMs` 活跃租约判断，阻断并发重入。\n- 已运行 `pnpm test --filter retry-guard`，14 条单测全部通过，并生成本地交付提交 `a8f20c9`。',
            toolCalls: [
              {
                id: 'tc-b1',
                toolName: 'edit_file',
                summary: '更新 src/retry/idempotency-guard.ts 增加租约锁判断',
                durationMs: 92,
                status: 'ok',
              },
              {
                id: 'tc-b2',
                toolName: 'run_command',
                summary: 'pnpm test --filter retry-guard (14 passed)',
                durationMs: 312,
                status: 'ok',
                outputSnippet: '14 passed, 0 failed',
              },
            ],
            deliverablePaths: ['src/retry/idempotency-guard.ts'],
          },
        ],
      },
      {
        id: 'impl-frontend',
        name: '前端工作台',
        responsibility: 'implementer',
        instructions: '重构异常重试队列界面，保证零斜杠数字、单行操作按钮和清晰空态处理。',
        parentId: 'coordinator',
        dependencies: ['coordinator'],
        status: 'completed',
        model: { modelId: 'claude-sonnet-4', effort: 'medium' },
        worktreeBranch: 'team-01/frontend',
        lastTool: 'vite_build',
        deliveredFilesCount: 1,
        reworkCount: 0,
        contextPercent: 41,
        updatedAt: '17:38',
        messages: [
          {
            id: 'f-1',
            role: 'system',
            senderLabel: '策划派发',
            timestamp: '16:18',
            content: '请在 team-01/frontend 中实现 RetryQueueTable 组件，严格使用系统无衬线字体与 tabular-nums 对齐金额与订单编号。',
          },
          {
            id: 'f-2',
            role: 'assistant',
            senderLabel: '前端工作台',
            timestamp: '17:38',
            content: '已完成 `RetryQueueTable.tsx` 开发与本地类型检查，列表行高控制在 40px，数字列统一挂载 `.numeric-text` 类，确保无斜杠零。',
            deliverablePaths: ['src/ui/RetryQueueTable.tsx'],
          },
        ],
      },
      {
        id: 'reviewer-qa',
        name: '独立审查',
        responsibility: 'reviewer',
        instructions: '对集成工作区执行真实构建、单测与并发重放压测，核验所有交付文件。',
        parentId: 'coordinator',
        dependencies: ['impl-backend', 'impl-frontend'],
        status: 'reviewing',
        model: { modelId: 'deepseek-reasoner', effort: 'high' },
        worktreeBranch: 'team-01/integration',
        lastTool: 'replay-webhook.mjs',
        deliveredFilesCount: 1,
        reworkCount: 0,
        contextPercent: 47,
        updatedAt: '17:52',
        messages: [
          {
            id: 'r-1',
            role: 'system',
            senderLabel: '汇合触发',
            timestamp: '17:48',
            content: '前置成员（后端引擎、前端工作台）最新交付均已无冲突汇入集成工作区，开始第 2 次复审。',
          },
          {
            id: 'r-2',
            role: 'assistant',
            senderLabel: '独立审查',
            timestamp: '17:51',
            content: '已复核「后端引擎」的返工提交 `a8f20c9`：\n- 幂等锁单测（14 / 14）与前端类型检查均已通过。\n- 正在执行最后一项 20 并发 Webhook 重复投递压测，通过后将立即交回「策划」进行最终复核。',
            toolCalls: [
              {
                id: 'tc-r1',
                toolName: 'run_command',
                summary: 'pnpm test --filter retry-guard',
                durationMs: 312,
                status: 'ok',
                outputSnippet: 'PASS 14/14 tests',
              },
              {
                id: 'tc-r2',
                toolName: 'run_command',
                summary: 'node scripts/replay-webhook.mjs --concurrency=20',
                durationMs: 1240,
                status: 'ok',
                outputSnippet: 'Running burst verification batch 2/3...',
              },
            ],
            deliverablePaths: ['docs/delivery-verification-report.md'],
          },
        ],
      },
    ],
  },
  {
    id: 'team-feishu-02',
    code: 'team-20261126-02',
    kind: 'team',
    name: '飞书多维表格工单自动回传联调',
    objective: '接入飞书事件订阅，将 Superagent 团队阶段状态与交付摘要同步回传至研发群工单卡片。',
    phase: 'paused',
    executionMode: 'serial_shared',
    workspaceName: 'feishu-ops-bridge',
    directory: '/Users/missher/Projects/feishu-ops-bridge',
    permission: 'workspace_write',
    maxReworkRounds: 2,
    currentReworkRound: 2,
    pauseReason: '已达到返工上限（2 / 2 轮）：缺少测试环境飞书机器人 App Secret 权限范围说明，等待补充后继续。',
    needsAction: 'supplement',
    updatedAt: '16:45',
    createdAt: '2026-11-26 14:20',
    defaultModel: { modelId: 'deepseek-chat', effort: 'medium' },
    sourceDelivery: {
      source: 'feishu',
      targetLabel: '飞书研发协同群 · 工单 #202611260018',
      state: 'pending',
      error: '等待补充测试应用权限范围后再次触发卡片回传',
    },
    reworkArcs: [
      {
        id: 'rw-f1',
        fromId: 'f-review',
        toId: 'f-impl',
        count: 2,
        reason: '缺少 im:message.update 权限校验回退逻辑',
        active: true,
      },
    ],
    deliverables: [
      {
        path: 'src/feishu/card-dispatcher.ts',
        memberId: 'f-impl',
        memberName: '飞书适配实施',
        changeType: 'modified',
        linesAdded: 64,
        linesRemoved: 12,
        updatedAt: '16:40',
        language: 'typescript',
        content: `export async function dispatchFeishuCard(chatId: string, summary: string) {
  if (!chatId.startsWith('oc_')) {
    throw new Error('无效的飞书会话标识，需以 oc_ 开头');
  }
  return {
    delivered: true,
    chatId,
    preview: summary.slice(0, 120),
  };
}`,
      },
    ],
    interfaceChecks: [
      {
        id: 'chk-f1',
        name: '飞书卡片签名与重试校验',
        command: 'pnpm test src/feishu/card-dispatcher.spec.ts',
        status: 'failed',
        memberName: '联调审核',
        runAt: '16:44',
        output: 'AssertionError: expected fallback text reply when card update scope is denied (403)',
      },
    ],
    unverifiedNotes: [
      '真实飞书群卡片更新依赖测试应用开启 im:message.update 权限。',
    ],
    roomMessages: [
      {
        id: 'rf-1',
        fromName: '联调审核',
        toName: '飞书适配实施',
        kind: 'review_return',
        timestamp: '16:44',
        content: '第 2 轮审核未通过：权限不足返回 403 时未降级为普通文本回传。已触发返工上限暂停。',
        reason: '需确认 403 降级策略或补充权限配置',
      },
    ],
    events: [
      {
        id: 'ev-f1',
        timestamp: '16:45:02',
        category: 'policy',
        title: '达到最大返工轮次，团队自动暂停',
        detail: '已保留原成员会话、权限与历史交付，等待用户“补充并继续”开启下一轮。',
        policyVersion: 'v2.4.0',
      },
    ],
    members: [
      {
        id: '$commander',
        name: '总指挥',
        responsibility: 'commander',
        instructions: '负责需求对齐与暂停恢复协调。',
        parentId: null,
        dependencies: [],
        status: 'waiting',
        model: { modelId: 'deepseek-chat', effort: 'medium' },
        deliveredFilesCount: 0,
        reworkCount: 0,
        contextPercent: 19,
        updatedAt: '14:25',
        messages: [
          {
            id: 'fc-1',
            role: 'user',
            senderLabel: '你',
            timestamp: '14:20',
            content: '把飞书工单回传接入 feishu-ops-bridge，注意支持无卡片权限时的降级策略。',
          },
          {
            id: 'fc-2',
            role: 'assistant',
            senderLabel: '总指挥',
            timestamp: '16:45',
            content: '当前团队在第 2 轮审查时暂停：需要确认测试机器人权限不足（403）时是否直接降级为纯文本消息。请在上方点击「补充并继续」或直接在此回复要求。',
          },
        ],
      },
      {
        id: 'coordinator',
        name: '策划',
        responsibility: 'planner',
        instructions: '统筹飞书回传与联调验收流程。',
        parentId: '$commander',
        dependencies: ['$commander'],
        status: 'blocked',
        model: { modelId: 'deepseek-chat', effort: 'medium' },
        deliveredFilesCount: 0,
        reworkCount: 0,
        contextPercent: 34,
        updatedAt: '16:45',
        messages: [
          {
            id: 'fp-1',
            role: 'assistant',
            senderLabel: '策划',
            timestamp: '16:45',
            content: '等待用户补充降级策略后，我将沿用当前会话安排「飞书适配实施」补齐 403 回退逻辑。',
          },
        ],
      },
      {
        id: 'f-impl',
        name: '飞书适配实施',
        responsibility: 'implementer',
        instructions: '实现飞书卡片回传与错误重试逻辑。',
        parentId: 'coordinator',
        dependencies: ['coordinator'],
        status: 'rework',
        model: { modelId: 'deepseek-chat', effort: 'medium' },
        deliveredFilesCount: 1,
        reworkCount: 2,
        contextPercent: 61,
        updatedAt: '16:40',
        messages: [
          {
            id: 'fi-1',
            role: 'assistant',
            senderLabel: '飞书适配实施',
            timestamp: '16:40',
            content: '已提交 `src/feishu/card-dispatcher.ts` 基础回传实现，等待明确 403 降级文案格式。',
            deliverablePaths: ['src/feishu/card-dispatcher.ts'],
          },
        ],
      },
      {
        id: 'f-review',
        name: '联调审核',
        responsibility: 'reviewer',
        instructions: '运行飞书回传测试并校验边界错误。',
        parentId: 'coordinator',
        dependencies: ['f-impl'],
        status: 'blocked',
        model: { modelId: 'deepseek-reasoner', effort: 'medium' },
        deliveredFilesCount: 0,
        reworkCount: 0,
        contextPercent: 28,
        updatedAt: '16:44',
        messages: [
          {
            id: 'fr-1',
            role: 'assistant',
            senderLabel: '联调审核',
            timestamp: '16:44',
            content: '执行 `pnpm test src/feishu/card-dispatcher.spec.ts` 失败：403 场景缺少降级处理，已退回并暂停等待人工补充。',
          },
        ],
      },
    ],
  },
  {
    id: 'single-auth-03',
    code: 'task-login-audit-03',
    kind: 'single',
    name: '登录鉴权链路安全排查（只读结论）',
    objective: '分析当前项目的登录流程与 Session 刷新机制，指出潜在重放与越权问题，先输出结论报告，不修改任何源码文件。',
    phase: 'completed',
    executionMode: 'serial_shared',
    workspaceName: 'Missher-DSH-Superagent',
    directory: '/Users/missher/Projects/Missher-DSH-Superagent',
    permission: 'read_only',
    maxReworkRounds: 1,
    currentReworkRound: 0,
    updatedAt: '13:15',
    createdAt: '2026-11-26 12:40',
    defaultModel: { modelId: 'deepseek-reasoner', effort: 'high' },
    finalSummary: '已完成登录与来源鉴权链路的只读核查，确认 2 项中风险项（令牌刷新竞态与未注册来源提示文案）并整理为结构化整改建议。',
    reworkArcs: [],
    deliverables: [
      {
        path: 'reports/login-auth-audit.md',
        memberId: 'single-worker',
        memberName: '单成员执行器',
        changeType: 'report',
        linesAdded: 78,
        linesRemoved: 0,
        updatedAt: '13:14',
        language: 'markdown',
        content: `# 登录与来源鉴权只读核查报告

## 结论摘要
1. 宿主重载期间若来源服务短暂未注册，当前逻辑已正确进入等待恢复，未误判为撤权。
2. 建议对并发刷新的 Token 请求增加单飞锁（Singleflight），避免短时间内重复失效旧会话。
3. 未对工作区源码进行任何写入操作。`,
      },
    ],
    interfaceChecks: [],
    unverifiedNotes: [],
    roomMessages: [],
    events: [
      {
        id: 'ev-s1',
        timestamp: '12:40:10',
        category: 'dispatch',
        title: '单成员后台派单（聊天触发）',
        detail: '继承来源会话只读权限，目标目录 /Users/missher/Projects/Missher-DSH-Superagent。',
      },
      {
        id: 'ev-s2',
        timestamp: '13:15:02',
        category: 'delivery',
        title: '任务已完成并回传结论',
        detail: '交付报告 reports/login-auth-audit.md，0 源码改动。',
      },
    ],
    members: [
      {
        id: 'single-worker',
        name: '单成员执行器',
        responsibility: 'implementer',
        instructions: '只读分析登录与来源鉴权流程，输出可执行的排查结论。',
        parentId: null,
        dependencies: [],
        status: 'completed',
        model: { modelId: 'deepseek-reasoner', effort: 'high' },
        deliveredFilesCount: 1,
        reworkCount: 0,
        contextPercent: 31,
        updatedAt: '13:15',
        messages: [
          {
            id: 'sw-1',
            role: 'user',
            senderLabel: '聊天派单',
            timestamp: '12:40',
            content: '把这个任务交给 Superagent 后台执行：分析当前项目的登录流程，指出可能的问题，先给结论，不修改文件。',
          },
          {
            id: 'sw-2',
            role: 'assistant',
            senderLabel: '单成员执行器',
            timestamp: '13:15',
            content: '已完成只读代码梳理，未修改任何项目文件。详细发现与修复建议已整理至 `reports/login-auth-audit.md`，点击下方交付文件可直接预览。',
            deliverablePaths: ['reports/login-auth-audit.md'],
          },
        ],
      },
    ],
  },
];

export const INITIAL_SETTINGS: AppSettings = {
  defaultModel: { modelId: 'deepseek-reasoner', effort: 'high' },
  maxWorkers: 3,
  defaultExecutionMode: 'git_parallel',
  taskRootDir: '~/.dsh/superagent-local/tasks',
  defaultPermission: 'workspace_write',
  maxReworkRounds: 3,
  blockNativeSubagents: true,
  autoRetryTransient: true,
  mcpConnections: [
    {
      id: 'mcp-local-stdio',
      name: '本地桌面客户端 (stdio)',
      transport: 'stdio',
      endpoint: 'npx -y @missher/dsh-superagent-mcp --stdio',
      enabled: true,
      allowedWorkspaceIds: ['ws-checkout', 'ws-dsh-ui'],
      lastTestedAt: '17:30',
      testStatus: 'ok',
    },
    {
      id: 'mcp-http-bridge',
      name: '团队 CI 远程接入 (Streamable HTTP)',
      transport: 'http',
      endpoint: 'http://127.0.0.1:4318/mcp/superagent',
      enabled: true,
      allowedWorkspaceIds: ['ws-checkout', 'ws-feishu'],
      lastTestedAt: '昨日 21:10',
      testStatus: 'idle',
    },
  ],
  connectors: [
    {
      id: 'github',
      name: 'GitHub',
      enabled: true,
      collaborationMode: 'team',
      autoAccept: true,
      bindingTarget: 'Missher12/omni-pay-gateway',
      state: 'connected',
    },
    {
      id: 'feishu',
      name: '飞书 (Feishu)',
      enabled: true,
      collaborationMode: 'team',
      autoAccept: false,
      bindingTarget: '研发协同群 · oc_7a8f2019',
      state: 'connected',
    },
  ],
  prompts: [
    {
      id: 'prompt-commander',
      roleName: '总指挥',
      description: '接收原始需求、澄清执行边界，并在最终复核通过后统一向用户汇报成品与未验证事项。',
      version: 'v1.4.0',
      updatedAt: '2026-11-24 18:10',
      content: `你是 Superagent 团队的总指挥。
职责边界：
1. 首次收到任务时，先明确目标目录、执行模式（Git 独立并行或同目录串行）及禁止越界项，再移交「策划」。
2. 禁止自行创建 DSH 原生子代理或绕过审核链路。
3. 最终汇报时必须逐一列出真实交付文件、已运行的检查命令结果以及尚未验证的风险点。`,
      defaultContent: `你是 Superagent 团队的总指挥。
职责边界：
1. 首次收到任务时，先明确目标目录、执行模式及禁止越界项，再移交「策划」。
2. 禁止自行创建 DSH 原生子代理或绕过审核链路。
3. 最终汇报时列出真实交付文件、已运行的检查命令结果及未验证事项。`,
      history: [
        {
          version: 'v1.3.0',
          updatedAt: '2026-11-18 11:20',
          note: '补充原生子代理拦截说明',
          content: `你是 Superagent 团队的总指挥。接收需求并交接策划，最终汇总真实交付成果。`,
        },
      ],
    },
    {
      id: 'prompt-planner',
      roleName: '策划',
      description: '负责任务拆解、依赖编排、定义接口验收命令，以及审核通过后的最终复核。',
      version: 'v1.6.0',
      updatedAt: '2026-11-25 09:40',
      content: `你是 Superagent 团队的策划负责人。
1. 通过 orchestrator_team revise_plan 合理安排成员分工，确保依赖图无环。
2. 为每项关键接口定义可执行、可复现的验收命令。
3. 收到独立审查的退回通知后，仅安排受影响成员返工，保留无关成员已完成交付。`,
      defaultContent: `你是 Superagent 团队的策划负责人。合理拆解分工、定义接口验收命令，并在独立审查通过后完成最终复核。`,
      history: [
        {
          version: 'v1.5.0',
          updatedAt: '2026-11-20 15:05',
          note: '增加局部返工保留已完成交付规则',
          content: `你是 Superagent 团队的策划负责人。负责拆解任务与验收标准定义。`,
        },
      ],
    },
    {
      id: 'prompt-implementer',
      roleName: '实施成员',
      description: '在受管目录或独立 Git worktree 内完成编码、本地验证与文件交付。',
      version: 'v1.2.0',
      updatedAt: '2026-11-21 14:15',
      content: `你是 Superagent 实施成员。
1. 仅在分配的工作区目录或独立 worktree 中开发，禁止自动推送远端分支。
2. 每次交付必须附带真实修改文件路径与已执行的本地检查输出。
3. 如收到退回意见，优先复现问题再最小化修复。`,
      defaultContent: `你是 Superagent 实施成员。在指定目录完成开发、执行本地检查并如实汇报修改文件。`,
      history: [],
    },
    {
      id: 'prompt-reviewer',
      roleName: '独立审查',
      description: '独立验证前置成员交付，实际运行检查命令，决定通过或退回返工。',
      version: 'v1.3.0',
      updatedAt: '2026-11-22 17:00',
      content: `你是 Superagent 独立审查成员。
1. 必须实际执行策划定义的接口验收命令，不得凭空假设通过。
2. 若发现实施缺陷，明确退回目标成员与复现原因；若为方案缺陷，退回策划重排。
3. 将未运行或受环境限制未验证的项目单独列明。`,
      defaultContent: `你是 Superagent 独立审查成员。实际运行验收命令并输出明确通过或退回意见。`,
      history: [],
    },
  ],
};
