import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVerticalWorkflowLayout,
  computeWorkflowLayout,
  insertMemberOnEdge,
  removeMemberAndRewire,
  wouldCreateCycle,
} from './workflow';
import {
  canRemoveWorkspace,
  classifyTeamColumn,
  filterTeamsForBoard,
  filterWorkspaces,
  getVisibleBoardColumns,
} from './filters';
import type { TeamMember, TeamProject, WorkspaceItem } from '../types/superagent';

function makeMember(
  id: string,
  responsibility: TeamMember['responsibility'],
  parentId: string | null,
  dependencies: string[],
  status: TeamMember['status'] = 'idle',
): TeamMember {
  return {
    id,
    name: id,
    responsibility,
    instructions: '执行测试任务',
    parentId,
    dependencies,
    status,
    model: { modelId: 'deepseek-reasoner', effort: 'medium' },
    deliveredFilesCount: 0,
    reworkCount: 0,
    contextPercent: 18,
    updatedAt: '10:20',
    messages: [],
  };
}

test('wouldCreateCycle detects direct and transitive cycles', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, []),
    makeMember('coordinator', 'planner', '$commander', ['$commander']),
    makeMember('frontend', 'implementer', 'coordinator', ['coordinator']),
    makeMember('reviewer', 'reviewer', 'coordinator', ['frontend']),
  ];

  // Adding reviewer -> frontend would create a cycle
  assert.equal(wouldCreateCycle(members, 'reviewer', 'frontend'), true);
  // Self loop is a cycle
  assert.equal(wouldCreateCycle(members, 'frontend', 'frontend'), true);
  // Adding coordinator -> reviewer is valid DAG edge
  assert.equal(wouldCreateCycle(members, 'coordinator', 'reviewer'), false);
});

test('computeWorkflowLayout assigns increasing topological ranks left-to-right', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, []),
    makeMember('coordinator', 'planner', '$commander', ['$commander']),
    makeMember('fe', 'implementer', 'coordinator', ['coordinator']),
    makeMember('be', 'implementer', 'coordinator', ['coordinator']),
    makeMember('qa', 'reviewer', 'coordinator', ['fe', 'be']),
  ];

  const layout = computeWorkflowLayout(members, 'delivery');
  const byId = new Map(layout.nodes.map((n) => [n.id, n]));

  assert.equal(byId.get('$commander')?.rank, 0);
  assert.equal(byId.get('coordinator')?.rank, 1);
  assert.equal(byId.get('fe')?.rank, 2);
  assert.equal(byId.get('be')?.rank, 2);
  assert.equal(byId.get('qa')?.rank, 3);
  assert.ok((byId.get('qa')!.x) > (byId.get('fe')!.x));
});

test('insertMemberOnEdge splices a new member between from and to', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, []),
    makeMember('coordinator', 'planner', '$commander', ['$commander']),
    makeMember('fe', 'implementer', 'coordinator', ['coordinator']),
    makeMember('qa', 'reviewer', 'coordinator', ['fe']),
  ];
  const security = makeMember('sec', 'reviewer', 'coordinator', []);

  const updated = insertMemberOnEdge(members, 'fe', 'qa', security);
  const secNode = updated.find((m) => m.id === 'sec');
  const qaNode = updated.find((m) => m.id === 'qa');

  assert.deepEqual(secNode?.dependencies, ['fe']);
  assert.deepEqual(qaNode?.dependencies, ['sec']);
});

test('removeMemberAndRewire reconnects downstream nodes and protects core roles', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, []),
    makeMember('coordinator', 'planner', '$commander', ['$commander']),
    makeMember('fe', 'implementer', 'coordinator', ['coordinator']),
    makeMember('qa', 'reviewer', 'coordinator', ['fe']),
  ];

  // Commander and planner cannot be removed
  assert.equal(removeMemberAndRewire(members, '$commander').length, 4);
  assert.equal(removeMemberAndRewire(members, 'coordinator').length, 4);

  // Removing fe should rewire qa directly to coordinator
  const afterRemove = removeMemberAndRewire(members, 'fe');
  assert.equal(afterRemove.length, 3);
  const qa = afterRemove.find((m) => m.id === 'qa');
  assert.deepEqual(qa?.dependencies, ['coordinator']);
});

test('board filtering classifies teams and hides empty columns in all mode', () => {
  const baseTeam: TeamProject = {
    id: 't1',
    code: 'team-1001',
    kind: 'team',
    name: '支付网关重构',
    objective: '升级异步对账链路',
    phase: 'working',
    executionMode: 'git_parallel',
    workspaceName: 'pay-core',
    directory: '/Users/dev/pay-core',
    permission: 'workspace_write',
    maxReworkRounds: 3,
    currentReworkRound: 0,
    updatedAt: '14:20',
    createdAt: '2026-11-26 10:00',
    defaultModel: { modelId: 'deepseek-reasoner', effort: 'high' },
    members: [makeMember('fe', 'implementer', 'coordinator', ['coordinator'], 'running')],
    reworkArcs: [],
    deliverables: [],
    interfaceChecks: [],
    unverifiedNotes: [],
    roomMessages: [],
    events: [],
  };

  const pausedTeam: TeamProject = {
    ...baseTeam,
    id: 't2',
    code: 'team-1002',
    name: '飞书 MCP 联调',
    phase: 'paused',
    needsAction: 'supplement',
  };

  assert.equal(classifyTeamColumn(baseTeam), 'running');
  assert.equal(classifyTeamColumn(pausedTeam), 'attention');

  const buckets = filterTeamsForBoard([baseTeam, pausedTeam], '', 'all');
  const visible = getVisibleBoardColumns(buckets, 'all');
  assert.deepEqual(visible, ['attention', 'running']);

  const searched = filterTeamsForBoard([baseTeam, pausedTeam], '飞书', 'all');
  assert.equal(searched.attention.length, 1);
  assert.equal(searched.running.length, 0);
});

test('workspace removal blocks root dir and workspaces with active tasks', () => {
  const rootWs: WorkspaceItem = {
    id: 'ws-root',
    title: 'Superagent 任务根目录',
    directory: '~/.dsh/superagent-local/tasks',
    isGitRepo: false,
    isRootTaskDir: true,
    lastUsedAt: '10:00',
  };
  const activeWs: WorkspaceItem = {
    id: 'ws-pay',
    title: 'pay-core',
    directory: '/Users/dev/pay-core',
    isGitRepo: true,
    branch: 'main',
    lastUsedAt: '14:20',
  };
  const idleWs: WorkspaceItem = {
    id: 'ws-docs',
    title: 'design-system',
    directory: '/Users/dev/design-system',
    isGitRepo: true,
    branch: 'main',
    lastUsedAt: '昨日',
  };

  const activeTeam: TeamProject = {
    id: 't1',
    code: 'team-1001',
    kind: 'team',
    name: '支付网关重构',
    objective: '升级对账',
    phase: 'working',
    executionMode: 'git_parallel',
    workspaceName: 'pay-core',
    directory: '/Users/dev/pay-core',
    permission: 'workspace_write',
    maxReworkRounds: 3,
    currentReworkRound: 0,
    updatedAt: '14:20',
    createdAt: '2026-11-26 10:00',
    defaultModel: { modelId: 'deepseek-reasoner', effort: 'high' },
    members: [],
    reworkArcs: [],
    deliverables: [],
    interfaceChecks: [],
    unverifiedNotes: [],
    roomMessages: [],
    events: [],
  };

  assert.equal(canRemoveWorkspace(rootWs, [activeTeam]).allowed, false);
  assert.equal(canRemoveWorkspace(activeWs, [activeTeam]).allowed, false);
  assert.equal(canRemoveWorkspace(idleWs, [activeTeam]).allowed, true);
  assert.equal(filterWorkspaces([rootWs, activeWs, idleWs], 'pay').length, 1);
});

test('computeVerticalWorkflowLayout fits parallel siblings inside narrow inspector width', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, []),
    makeMember('coordinator', 'planner', '$commander', ['$commander']),
    makeMember('fe', 'implementer', 'coordinator', ['coordinator']),
    makeMember('be', 'implementer', 'coordinator', ['coordinator']),
    makeMember('qa', 'reviewer', 'coordinator', ['fe', 'be']),
  ];
  const layout = computeVerticalWorkflowLayout(members, 'delivery', 368);
  const byId = new Map(layout.nodes.map((n) => [n.id, n]));

  assert.equal(layout.width, 368);
  assert.ok(byId.get('coordinator')!.y > byId.get('$commander')!.y);
  assert.equal(byId.get('fe')!.y, byId.get('be')!.y);
  assert.ok(byId.get('qa')!.y > byId.get('fe')!.y);
});

import { sanitizeDecomposedPlan } from './decompose';

test('sanitizeDecomposedPlan strips cyclic/forward dependencies and wires reviewers downstream', () => {
  const plan = sanitizeDecomposedPlan(
    {
      suggestedTitle: '订单结算与库存预扣重构',
      strategySummary: '前端结算与后端库存并行实施，最终由独立审查统一压测验收。',
      recommendedMode: 'git_parallel',
      members: [
        {
          id: 'impl-fe',
          name: '前端结算实施',
          responsibility: 'implementer',
          instructions: '重构优惠券叠加与结算确认界面',
          dependsOn: ['verify-qa'], // illegal forward reference must be dropped
        },
        {
          id: 'impl-be',
          name: '后端库存实施',
          responsibility: 'implementer',
          instructions: '实现库存并发预扣与幂等释放',
          dependsOn: ['coordinator'],
        },
        {
          id: 'verify-qa',
          name: '独立验证',
          responsibility: 'reviewer',
          instructions: '执行并发压测与无障碍验收',
          dependsOn: ['coordinator'], // should auto-converge onto implementers
        },
      ],
      interfaceChecks: [
        { name: '库存并发单测', command: 'pnpm test inventory-lock' },
      ],
    },
    '默认标题',
  );

  assert.equal(plan.suggestedTitle, '订单结算与库存预扣重构');
  assert.equal(plan.members.length, 3);
  assert.deepEqual(plan.members[0].dependsOn, ['coordinator']);
  assert.deepEqual(plan.members[1].dependsOn, ['coordinator']);
  assert.deepEqual(plan.members[2].dependsOn, ['impl-fe', 'impl-be']);
  assert.equal(plan.interfaceChecks.length, 1);
});

import {
  buildTaskBoardAnalytics,
  buildWorkbenchOverviewAnalytics,
} from './analytics';
import { INITIAL_TEAMS } from '../data/seedData';

test('buildTaskBoardAnalytics computes completion rates, rework totals, and status distribution', () => {
  const analytics = buildTaskBoardAnalytics(INITIAL_TEAMS);
  assert.equal(analytics.summary.totalTasks, INITIAL_TEAMS.length);
  assert.equal(analytics.teamProgress.length, INITIAL_TEAMS.length);

  // Sum of status distribution buckets must equal totalTasks
  const distSum = analytics.statusDistribution.reduce((acc, item) => acc + item.count, 0);
  assert.equal(distSum, INITIAL_TEAMS.length);

  // Completed single-member task should report 100% completion
  const completedItem = analytics.teamProgress.find((t) => t.phase === 'completed');
  assert.ok(completedItem);
  assert.equal(completedItem.completionRate, 100);

  // Team with reworkCount > 0 should contribute to totalReworks
  assert.ok(analytics.summary.totalReworks >= 1);
  assert.ok(analytics.summary.totalDeliverables >= 1);
});

test('buildWorkbenchOverviewAnalytics computes active resource utilization and non-decreasing delivery trend', () => {
  const overview = buildWorkbenchOverviewAnalytics(INITIAL_TEAMS);
  assert.equal(overview.totalTeamsCount, INITIAL_TEAMS.length);
  assert.equal(overview.resourceByTeam.length, INITIAL_TEAMS.length);
  assert.ok(overview.avgResourcePercent >= 0 && overview.avgResourcePercent <= 100);
  assert.equal(overview.deliveryTrend.length, 5);
  assert.equal(
    overview.deliveryTrend[overview.deliveryTrend.length - 1].deliverables,
    overview.totalDeliverables,
  );
  // Trend deliverables should be non-decreasing across slots
  for (let i = 1; i < overview.deliveryTrend.length; i++) {
    assert.ok(
      overview.deliveryTrend[i].deliverables >= overview.deliveryTrend[i - 1].deliverables,
    );
  }
});

import {
  computeFitZoom,
  computeStageColumns,
  connectMemberDependency,
  disconnectMemberDependency,
  getDependencyLineage,
} from './workflow';

test('getDependencyLineage traces full upstream and downstream dependency chains', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed'),
    makeMember('fe', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('be', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('qa', 'reviewer', 'coordinator', ['fe', 'be'], 'reviewing'),
  ];

  const beLineage = getDependencyLineage(members, 'be', 'delivery');
  assert.deepEqual(beLineage.directUpstreamIds, ['coordinator']);
  assert.deepEqual(beLineage.directDownstreamIds, ['qa']);
  assert.ok(beLineage.upstreamIds.has('$commander'));
  assert.ok(beLineage.upstreamIds.has('coordinator'));
  assert.ok(beLineage.downstreamIds.has('qa'));
  assert.equal(beLineage.upstreamIds.has('fe'), false);
  assert.ok(beLineage.relatedEdgeIds.has('$commander->coordinator'));
  assert.ok(beLineage.relatedEdgeIds.has('coordinator->be'));
  assert.ok(beLineage.relatedEdgeIds.has('be->qa'));
  assert.equal(beLineage.relatedEdgeIds.has('coordinator->fe'), false);
});

test('computeStageColumns groups topological ranks with accurate stage labels and bounds', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed'),
    makeMember('fe', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('be', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('qa', 'reviewer', 'coordinator', ['fe', 'be'], 'waiting'),
  ];
  const layout = computeWorkflowLayout(members, 'delivery');
  const cols = computeStageColumns(layout.nodes, members);

  assert.equal(cols.length, 4);
  assert.equal(cols[0].title, '需求对齐');
  assert.equal(cols[1].title, '策划拆解');
  assert.equal(cols[2].title, '并行实施');
  assert.equal(cols[2].memberCount, 2);
  assert.equal(cols[2].completedCount, 1);
  assert.equal(cols[2].isActive, true);
  assert.equal(cols[3].title, '独立审查');
});

test('computeFitZoom clamps viewport fit scale within sensible bounds', () => {
  assert.equal(computeFitZoom(1000, 420, 1180, 720), 1);
  assert.ok(computeFitZoom(1200, 460, 820, 620) < 0.7);
  assert.equal(computeFitZoom(3000, 1200, 400, 300, 0.58, 1.0), 0.58);
});

test('connectMemberDependency connects multiple upstream inputs to reviewer and blocks cycles', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed'),
    makeMember('fe', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('be', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('extra', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('qa', 'reviewer', 'coordinator', ['fe', 'be'], 'reviewing'),
  ];

  // Connect a 3rd implementer into reviewer
  const res = connectMemberDependency(members, 'extra', 'qa');
  assert.equal(res.changed, true);
  assert.deepEqual(res.members.find((m) => m.id === 'qa')?.dependencies, ['fe', 'be', 'extra']);

  // Duplicate edge rejected
  const dup = connectMemberDependency(res.members, 'extra', 'qa');
  assert.equal(dup.changed, false);
  assert.equal(dup.reason, 'duplicate');

  // Reverse cycle rejected
  const cyc = connectMemberDependency(res.members, 'qa', 'fe');
  assert.equal(cyc.changed, false);
  assert.equal(cyc.reason, 'cycle');

  // Disconnecting one of multiple inputs works, while leaving at least 1 input
  const disc = disconnectMemberDependency(res.members, 'extra', 'qa');
  assert.equal(disc.changed, true);
  assert.deepEqual(disc.members.find((m) => m.id === 'qa')?.dependencies, ['fe', 'be']);
});

import { classifyEdgeDeliveryFlow } from './workflow';
import { buildMemberMiniTelemetry } from './analytics';

test('classifyEdgeDeliveryFlow distinguishes delivered, transferring, rework, and pending edges', () => {
  const done = makeMember('a', 'implementer', 'coordinator', ['coordinator'], 'completed');
  const running = makeMember('b', 'implementer', 'coordinator', ['coordinator'], 'running');
  const waiting = makeMember('c', 'reviewer', 'coordinator', ['a', 'b'], 'waiting');
  const idle = makeMember('d', 'implementer', 'coordinator', ['coordinator'], 'idle');

  assert.equal(classifyEdgeDeliveryFlow(done, waiting).state, 'delivered');
  assert.equal(classifyEdgeDeliveryFlow(running, waiting).state, 'transferring');
  assert.equal(classifyEdgeDeliveryFlow(idle, waiting).state, 'pending');
  assert.equal(classifyEdgeDeliveryFlow(done, waiting, true).state, 'rework');
});

test('buildMemberMiniTelemetry computes smooth context trend and delivery success rate', () => {
  const team = INITIAL_TEAMS[0];
  const completedMember = team.members.find((m) => m.status === 'completed');
  assert.ok(completedMember);

  const telemetry = buildMemberMiniTelemetry(team, completedMember);
  assert.equal(telemetry.contextTrend.length, 5);
  assert.equal(
    telemetry.contextTrend[telemetry.contextTrend.length - 1].usage,
    telemetry.currentContextPercent,
  );
  assert.equal(telemetry.hasDeliveryActivity, true);
  assert.ok(telemetry.deliverySuccessRate >= 40 && telemetry.deliverySuccessRate <= 100);

  // Idle member should report no delivery activity yet
  const idleMember = makeMember('idle-1', 'implementer', 'coordinator', ['coordinator'], 'idle');
  idleMember.contextPercent = 0;
  const idleTelemetry = buildMemberMiniTelemetry(team, idleMember);
  assert.equal(idleTelemetry.hasDeliveryActivity, false);
  assert.equal(idleTelemetry.deliverySuccessRate, 0);
  assert.equal(idleTelemetry.successStatusLabel, '待触发');
});

import {
  buildSmartEdgePath,
  computeForceLayeredLayout,
} from './workflow';
import { buildTopologySnapshotSvg } from './topologySnapshot';

test('computeForceLayeredLayout eliminates crossings and guarantees zero node overlaps', () => {
  // Deliberately inverted sibling order to create a crossing between rank 2 and rank 3
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed'),
    makeMember('impl-top', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-bot', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    // rev-first depends on impl-bot, rev-second depends on impl-top -> creates a crossing in raw order!
    makeMember('rev-first', 'reviewer', 'coordinator', ['impl-bot'], 'reviewing'),
    makeMember('rev-second', 'reviewer', 'coordinator', ['impl-top'], 'waiting'),
  ];

  const result = computeForceLayeredLayout(members, 'delivery', {
    nodeWidth: 222,
    nodeHeight: 144,
    colGap: 80,
    rowGap: 30,
    paddingX: 44,
    paddingY: 94,
  });

  assert.equal(result.nodes.length, members.length);
  assert.ok(result.crossingsAfter <= result.crossingsBefore);
  assert.equal(result.crossingsAfter, 0);

  // Verify no two nodes in the same column overlap vertically
  for (let i = 0; i < result.nodes.length; i++) {
    for (let j = i + 1; j < result.nodes.length; j++) {
      const a = result.nodes[i];
      const b = result.nodes[j];
      if (a.rank === b.rank) {
        assert.ok(
          Math.abs(a.y - b.y) >= a.height + 28,
          `Nodes ${a.id} and ${b.id} in rank ${a.rank} must not overlap`,
        );
      }
    }
  }
});

test('buildSmartEdgePath routes long-span edges cleanly around intermediate nodes', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed'),
    makeMember('impl', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('qa', 'reviewer', 'coordinator', ['$commander', 'impl'], 'reviewing'),
  ];
  const layout = computeWorkflowLayout(members, 'delivery');
  const byId = new Map(layout.nodes.map((n) => [n.id, n]));
  const commanderBox = byId.get('$commander')!;
  const qaBox = byId.get('qa')!;
  const coordinatorBox = byId.get('coordinator')!;

  const routed = buildSmartEdgePath(commanderBox, qaBox, layout.nodes);
  assert.ok(routed.path.startsWith('M '));
  // Midpoint should clear the intermediate coordinator card vertically
  const clearsCard =
    routed.midpoint.y < coordinatorBox.y ||
    routed.midpoint.y > coordinatorBox.y + coordinatorBox.height;
  assert.equal(clearsCard, true);
});

test('buildTopologySnapshotSvg emits valid standalone SVG with round-zero styling and node content', () => {
  const team = INITIAL_TEAMS[0];
  const layout = computeForceLayeredLayout(team.members, 'delivery');
  const svg = buildTopologySnapshotSvg({
    team,
    nodes: layout.nodes,
    edges: [],
    reworkPaths: [],
    stageColumns: computeStageColumns(layout.nodes, team.members),
    viewMode: 'flow',
    width: layout.width,
    height: layout.height,
    darkMode: false,
    exportedAt: '2026-11-30 18:20',
  });

  assert.ok(svg.includes('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('font-feature-settings: "zero" 0;'));
  assert.ok(svg.includes('交付流视图'));
  assert.ok(svg.includes(team.name));
  assert.ok(svg.includes('上下文'));
});

import { deriveWorkspaceBranchStatus } from './filters';
import { INITIAL_WORKSPACES } from '../data/seedData';

test('deriveWorkspaceBranchStatus classifies active, attention, clean, and local workspaces accurately', () => {
  const rootWs = INITIAL_WORKSPACES.find((w) => w.id === 'ws-root')!;
  const payWs = INITIAL_WORKSPACES.find((w) => w.id === 'ws-checkout')!;
  const feishuWs = INITIAL_WORKSPACES.find((w) => w.id === 'ws-feishu')!;
  const dshWs = INITIAL_WORKSPACES.find((w) => w.id === 'ws-dsh-ui')!;

  const rootStatus = deriveWorkspaceBranchStatus(rootWs, INITIAL_TEAMS);
  assert.equal(rootStatus.state, 'local');
  assert.equal(rootStatus.pulse, false);

  const payStatus = deriveWorkspaceBranchStatus(payWs, INITIAL_TEAMS);
  assert.equal(payStatus.state, 'active');
  assert.equal(payStatus.pulse, true);
  assert.ok(payStatus.activeWorktrees.length >= 1);

  const feishuStatus = deriveWorkspaceBranchStatus(feishuWs, INITIAL_TEAMS);
  assert.equal(feishuStatus.state, 'attention');
  assert.equal(feishuStatus.pulse, true);

  const dshStatus = deriveWorkspaceBranchStatus(dshWs, INITIAL_TEAMS);
  assert.equal(dshStatus.state, 'clean');
  assert.equal(dshStatus.pulse, false);
});

import {
  buildGlobalPerformanceSnapshot,
  buildTaskDeliverySplit,
} from './analytics';

test('buildTaskDeliverySplit splits completed vs pending-review deliveries accurately', () => {
  const reviewingTeam = INITIAL_TEAMS[0];
  const pausedTeam = INITIAL_TEAMS[1];
  const completedTeam = INITIAL_TEAMS[2];

  const revSplit = buildTaskDeliverySplit(reviewingTeam);
  assert.equal(revSplit.totalDeliveries, reviewingTeam.deliverables.length);
  assert.equal(
    revSplit.completedDeliveries + revSplit.pendingReviewDeliveries,
    revSplit.totalDeliveries,
  );
  assert.equal(revSplit.completedPercent + revSplit.pendingPercent, 100);
  assert.ok(revSplit.completedDeliveries >= 1);
  assert.ok(revSplit.pendingReviewDeliveries >= 1);

  const pausedSplit = buildTaskDeliverySplit(pausedTeam);
  assert.equal(pausedSplit.completedPercent + pausedSplit.pendingPercent, 100);
  assert.ok(pausedSplit.pendingReviewDeliveries >= 1);

  const doneSplit = buildTaskDeliverySplit(completedTeam);
  assert.equal(doneSplit.completedDeliveries, doneSplit.totalDeliveries);
  assert.equal(doneSplit.pendingReviewDeliveries, 0);
  assert.equal(doneSplit.completedPercent, 100);
});

test('buildGlobalPerformanceSnapshot aggregates active response trend and resource utilization', () => {
  const perf = buildGlobalPerformanceSnapshot(INITIAL_TEAMS);
  assert.equal(perf.totalTasksCount, INITIAL_TEAMS.length);
  assert.ok(perf.activeTasksCount >= 1);
  assert.ok(perf.avgResponseMs >= 180);
  assert.ok(perf.totalResourceUtilization >= 0 && perf.totalResourceUtilization <= 100);
  assert.equal(perf.trend.length, 5);
  assert.equal(perf.trend[perf.trend.length - 1].avgResponseMs, perf.avgResponseMs);
  assert.equal(
    perf.trend[perf.trend.length - 1].utilizationPercent,
    perf.totalResourceUtilization,
  );
});

import {
  appendTopologyMemorySample,
  buildInitialTopologyMemorySeries,
  computeTopologyMemoryMetrics,
} from './analytics';

test('topology memory monitor tracks context & memory shifts on node add/remove', () => {
  const baseTeam = INITIAL_TEAMS[0];
  const baseMetrics = computeTopologyMemoryMetrics(baseTeam);
  const initialSeries = buildInitialTopologyMemorySeries(baseTeam);

  assert.equal(initialSeries.length, 4);
  assert.equal(initialSeries[initialSeries.length - 1].memoryMb, baseMetrics.memoryMb);
  assert.equal(initialSeries[initialSeries.length - 1].nodeCount, baseTeam.members.length);

  // Add a new topology node -> memoryMb and totalContextK increase with +1节点 label
  const expandedTeam: TeamProject = {
    ...baseTeam,
    members: [
      ...baseTeam.members,
      {
        ...makeMember('perf-node', 'implementer', 'coordinator', ['coordinator'], 'running'),
        contextPercent: 35,
      },
    ],
  };
  const afterAdd = appendTopologyMemorySample(initialSeries, expandedTeam);
  assert.equal(afterAdd.length, initialSeries.length + 1);
  const addedPt = afterAdd[afterAdd.length - 1];
  assert.equal(addedPt.label, '+1节点');
  assert.equal(addedPt.nodeCount, baseTeam.members.length + 1);
  assert.ok(addedPt.memoryMb > baseMetrics.memoryMb);
  assert.ok(addedPt.totalContextK > baseMetrics.totalContextK);

  // Remove two nodes -> memoryMb drops with -2节点 label
  const shrunkTeam: TeamProject = {
    ...baseTeam,
    members: baseTeam.members.slice(0, baseTeam.members.length - 1),
  };
  const afterRemove = appendTopologyMemorySample(afterAdd, shrunkTeam);
  const removedPt = afterRemove[afterRemove.length - 1];
  assert.equal(removedPt.label, '-2节点');
  assert.ok(removedPt.memoryMb < addedPt.memoryMb);
});

import { estimateEdgeResourceConsumption } from './workflow';

test('estimateEdgeResourceConsumption scales with context, role weight, and rework state', () => {
  const planner = makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed');
  planner.contextPercent = 28;
  const backend = makeMember('be', 'implementer', 'coordinator', ['coordinator'], 'completed');
  backend.contextPercent = 56;
  backend.deliveredFilesCount = 2;
  const reviewer = makeMember('qa', 'reviewer', 'coordinator', ['be'], 'reviewing');
  reviewer.contextPercent = 48;

  const normalEst = estimateEdgeResourceConsumption(planner, backend, 'delivered');
  const reviewEst = estimateEdgeResourceConsumption(backend, reviewer, 'transferring');
  const reworkEst = estimateEdgeResourceConsumption(backend, reviewer, 'rework');

  assert.ok(normalEst.memoryMb >= 60);
  assert.ok(reviewEst.memoryMb > normalEst.memoryMb);
  assert.ok(reworkEst.memoryMb > reviewEst.memoryMb);
  assert.ok(reviewEst.contextTokensK > 0);
  assert.ok(reviewEst.estimatedSeconds > 0);
});

test('computeStageColumns assigns uniform width and identical vertical bounds across all ranks', () => {
  const team = INITIAL_TEAMS[0];
  const layout = computeWorkflowLayout(team.members, 'delivery', undefined, {
    nodeWidth: 222,
    nodeHeight: 146,
    colGap: 80,
    rowGap: 30,
    paddingX: 44,
    paddingY: 84,
  });
  const cols = computeStageColumns(layout.nodes, team.members);
  assert.equal(cols.length, 4);
  for (const col of cols) {
    assert.equal(col.width, cols[0].width);
    assert.equal(col.y, cols[0].y);
    assert.equal(col.height, cols[0].height);
    assert.ok(col.y >= 16);
  }
});

import {
  buildReworkArcPath,
  forceResetMemberContext,
  pauseMemberBranch,
} from './workflow';

test('forceResetMemberContext zeroes contextPercent and appends system audit record', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    { ...makeMember('impl-a', 'implementer', 'coordinator', ['$commander'], 'running'), contextPercent: 68 },
  ];

  const res = forceResetMemberContext(members, 'impl-a', '20:15');
  assert.equal(res.changed, true);
  assert.equal(res.targetName, 'impl-a');
  const updated = res.members.find((m) => m.id === 'impl-a')!;
  assert.equal(updated.contextPercent, 0);
  assert.equal(updated.updatedAt, '20:15');
  assert.equal(updated.messages.length, 1);
  assert.equal(updated.messages[0].role, 'system');
});

test('pauseMemberBranch stops target and downstream branch without disturbing unrelated siblings', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed'),
    makeMember('impl-a', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('impl-b', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('qa-a', 'reviewer', 'coordinator', ['impl-a'], 'waiting'),
  ];

  const res = pauseMemberBranch(members, 'impl-a', '20:16');
  assert.equal(res.changed, true);
  assert.deepEqual(res.affectedIds.sort(), ['impl-a', 'qa-a']);
  assert.equal(res.members.find((m) => m.id === 'impl-a')?.status, 'stopped');
  assert.equal(res.members.find((m) => m.id === 'qa-a')?.status, 'stopped');
  // Unrelated sibling branch must remain untouched
  assert.equal(res.members.find((m) => m.id === 'impl-b')?.status, 'running');
});

test('buildReworkArcPath clears tall 5-node parallel column without slicing through sibling cards', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed'),
    makeMember('impl-1', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-2', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-3', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-4', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-5', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('qa', 'reviewer', 'coordinator', ['impl-1', 'impl-2', 'impl-3', 'impl-4', 'impl-5'], 'reviewing'),
  ];
  const layout = computeWorkflowLayout(members, 'delivery', undefined, {
    nodeWidth: 214,
    nodeHeight: 132,
    colGap: 70,
    rowGap: 18,
    paddingX: 40,
    paddingY: 86,
  });
  const byId = new Map(layout.nodes.map((n) => [n.id, n]));
  const arc = buildReworkArcPath(byId.get('qa')!, byId.get('impl-1')!, layout.nodes);
  assert.ok(arc.midpoint.y < byId.get('impl-1')!.y);
  assert.ok(arc.midpoint.y >= 46);
});

test('computeForceLayeredLayout auto-tiles 4-5+ parallel nodes into balanced multi-subcolumn spread with zero overlaps', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed'),
    makeMember('impl-1', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-2', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-3', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('impl-4', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('impl-5', 'implementer', 'coordinator', ['coordinator'], 'idle'),
    makeMember('qa', 'reviewer', 'coordinator', ['impl-1', 'impl-2', 'impl-3', 'impl-4', 'impl-5'], 'reviewing'),
  ];

  const singleColumnBase = computeWorkflowLayout(members, 'delivery', undefined, {
    nodeWidth: 214,
    nodeHeight: 132,
    colGap: 72,
    rowGap: 18,
    paddingX: 40,
    paddingY: 108,
  });

  const force = computeForceLayeredLayout(members, 'delivery', {
    nodeWidth: 214,
    nodeHeight: 132,
    colGap: 72,
    rowGap: 18,
    paddingX: 40,
    paddingY: 108,
  });

  assert.equal(force.nodes.length, members.length);
  assert.equal(force.overlapCount, 0);
  assert.deepEqual(force.tiledRanks, [2]);
  // Tiling 5 parallel nodes into 2 subcolumns (3 + 2) significantly reduces vertical squeezing vs a 5-tall tower
  assert.ok(
    force.height < singleColumnBase.height,
    `Expected tiled height (${force.height}) < single-column height (${singleColumnBase.height})`,
  );

  // Strict AABB non-overlap verification across every node pair
  for (let i = 0; i < force.nodes.length; i++) {
    for (let j = i + 1; j < force.nodes.length; j++) {
      const a = force.nodes[i];
      const b = force.nodes[j];
      const overlaps =
        a.x < b.x + b.width + 16 &&
        a.x + a.width + 16 > b.x &&
        a.y < b.y + b.height + 16 &&
        a.y + a.height + 16 > b.y;
      assert.equal(overlaps, false, `Nodes ${a.id} and ${b.id} must have comfortable spacing`);
    }
  }

  // Stage columns should span the tiled 2-subcolumn rank cleanly while keeping single-node ranks uniform
  const cols = computeStageColumns(force.nodes, members);
  const rank2Col = cols.find((c) => c.rank === 2)!;
  const rank0Col = cols.find((c) => c.rank === 0)!;
  assert.equal(rank2Col.subColumns, 2);
  assert.equal(rank0Col.subColumns, 1);
  assert.ok(rank2Col.width > rank0Col.width);
});

test('computeForceLayeredLayout dynamically scales horizontal edge distances with fan-out density', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed'),
    makeMember('impl-1', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-2', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-3', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('impl-4', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('qa', 'reviewer', 'coordinator', ['impl-1', 'impl-2', 'impl-3', 'impl-4'], 'reviewing'),
  ];

  const force = computeForceLayeredLayout(members, 'delivery', {
    nodeWidth: 214,
    nodeHeight: 132,
    colGap: 72,
    rowGap: 18,
    paddingX: 40,
    paddingY: 108,
  });

  // rankGaps[0]: commander -> planner (1-to-1)
  // rankGaps[1]: planner -> 4 parallel implementers (1-to-4 fan-out, tiled)
  assert.equal(force.rankGaps.length, 3);
  assert.ok(
    force.rankGaps[1] > force.rankGaps[0],
    `Dense fan-out gap (${force.rankGaps[1]}) must exceed 1-to-1 gap (${force.rankGaps[0]})`,
  );
  assert.ok(force.avgEdgeDistance >= 80 && force.avgEdgeDistance <= 600);
});

test('buildSmartEdgePath routes around intermediate subcolumn cards in tiled adjacent ranks', () => {
  const members: TeamMember[] = [
    makeMember('$commander', 'commander', null, [], 'completed'),
    makeMember('coordinator', 'planner', '$commander', ['$commander'], 'completed'),
    makeMember('impl-1', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-2', 'implementer', 'coordinator', ['coordinator'], 'completed'),
    makeMember('impl-3', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('impl-4', 'implementer', 'coordinator', ['coordinator'], 'running'),
    makeMember('impl-5', 'implementer', 'coordinator', ['coordinator'], 'idle'),
    makeMember('qa', 'reviewer', 'coordinator', ['impl-1', 'impl-2', 'impl-3', 'impl-4', 'impl-5'], 'reviewing'),
  ];

  const force = computeForceLayeredLayout(members, 'delivery', {
    nodeWidth: 214,
    nodeHeight: 132,
    colGap: 72,
    rowGap: 18,
    paddingX: 40,
    paddingY: 108,
  });
  const byId = new Map(force.nodes.map((n) => [n.id, n]));
  const planner = byId.get('coordinator')!;
  const secondSubColNode = force.nodes.find((n) => n.rank === 2 && n.x > byId.get('impl-1')!.x)!;
  assert.ok(secondSubColNode, 'Expected at least one node in second tiled subcolumn');

  const routed = buildSmartEdgePath(planner, secondSubColNode, force.nodes);
  assert.ok(routed.path.startsWith('M '));
  assert.ok(Number.isFinite(routed.midpoint.x) && Number.isFinite(routed.midpoint.y));
});







