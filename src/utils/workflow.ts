import type { TeamMember } from '../types/superagent';

export interface Point {
  x: number;
  y: number;
}

export interface NodeBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rank: number;
}

export interface RoutedEdge {
  id: string;
  from: string;
  to: string;
  path: string;
  midpoint: Point;
  isRework?: boolean;
  label?: string;
  active?: boolean;
}

export type WorkflowRelation = 'delivery' | 'parent';

export const NODE_WIDTH = 208;
export const NODE_HEIGHT = 104;
const COL_GAP = 68;
const ROW_GAP = 32;
const PADDING_X = 32;
const PADDING_Y = 36;

export function getMemberInputs(member: TeamMember, relation: WorkflowRelation): string[] {
  if (member.responsibility === 'commander') return [];
  if (relation === 'parent') {
    return member.parentId ? [member.parentId] : [];
  }
  if (member.dependencies.length > 0) {
    return member.dependencies;
  }
  return member.parentId ? [member.parentId] : [];
}

/**
 * Checks whether adding a dependency edge (fromId -> toId) would create a cycle in the delivery DAG.
 */
export function wouldCreateCycle(
  members: TeamMember[],
  fromId: string,
  toId: string,
): boolean {
  if (fromId === toId) return true;
  const byId = new Map(members.map((m) => [m.id, m]));
  // If `fromId` can already reach `toId` backwards via dependencies, adding fromId -> toId creates a cycle.
  // In other words, check if `toId` is an ancestor of `fromId`.
  const visited = new Set<string>();
  const stack = [fromId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (current === toId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    const node = byId.get(current);
    if (!node) continue;
    const inputs = getMemberInputs(node, 'delivery');
    for (const parent of inputs) {
      stack.push(parent);
    }
  }
  return false;
}

export interface LayoutOptions {
  nodeWidth?: number;
  nodeHeight?: number;
  colGap?: number;
  rowGap?: number;
  paddingX?: number;
  paddingY?: number;
}

/**
 * Computes deterministic left-to-right topological layout for workflow nodes.
 */
export function computeWorkflowLayout(
  members: TeamMember[],
  relation: WorkflowRelation,
  customPositions?: Record<string, Point>,
  options?: LayoutOptions,
): { nodes: NodeBox[]; width: number; height: number } {
  const nodeWidth = options?.nodeWidth ?? NODE_WIDTH;
  const nodeHeight = options?.nodeHeight ?? NODE_HEIGHT;
  const colGap = options?.colGap ?? COL_GAP;
  const rowGap = options?.rowGap ?? ROW_GAP;
  const paddingX = options?.paddingX ?? PADDING_X;
  const paddingY = options?.paddingY ?? PADDING_Y;

  const ranks: Record<string, number> = {};
  const memberIds = new Set(members.map((m) => m.id));

  for (const m of members) {
    if (m.responsibility === 'commander') {
      ranks[m.id] = 0;
    } else if (m.responsibility === 'planner') {
      ranks[m.id] = 1;
    }
  }

  for (let pass = 0; pass <= members.length + 1; pass++) {
    for (const m of members) {
      if (ranks[m.id] !== undefined && (m.responsibility === 'commander' || m.responsibility === 'planner')) {
        continue;
      }
      const inputs = getMemberInputs(m, relation).filter((id) => memberIds.has(id));
      if (inputs.length === 0) {
        ranks[m.id] = Math.max(ranks[m.id] ?? 0, m.responsibility === 'commander' ? 0 : 1);
      } else if (inputs.every((id) => ranks[id] !== undefined)) {
        ranks[m.id] = Math.max(...inputs.map((id) => ranks[id])) + 1;
      }
    }
  }

  // Fallback for any disconnected nodes
  for (const m of members) {
    if (ranks[m.id] === undefined) {
      ranks[m.id] = 2;
    }
  }

  const columns: Record<number, TeamMember[]> = {};
  for (const m of members) {
    const r = ranks[m.id];
    if (!columns[r]) columns[r] = [];
    columns[r].push(m);
  }

  const maxRows = Math.max(1, ...Object.values(columns).map((col) => col.length));
  const totalHeight = maxRows * nodeHeight + (maxRows - 1) * rowGap;

  const nodes: NodeBox[] = [];
  const sortedRanks = Object.keys(columns)
    .map(Number)
    .sort((a, b) => a - b);

  for (const rank of sortedRanks) {
    const col = columns[rank];
    const colHeight = col.length * nodeHeight + (col.length - 1) * rowGap;
    const startY = paddingY + (totalHeight - colHeight) / 2;

    col.forEach((member, idx) => {
      const override = customPositions?.[member.id];
      const x = override ? override.x : paddingX + rank * (nodeWidth + colGap);
      const y = override ? override.y : startY + idx * (nodeHeight + rowGap);
      nodes.push({
        id: member.id,
        x,
        y,
        width: nodeWidth,
        height: nodeHeight,
        rank,
      });
    });
  }

  const maxX = Math.max(640, ...nodes.map((n) => n.x + n.width + paddingX));
  const maxY = Math.max(260, ...nodes.map((n) => n.y + n.height + paddingY + 28));

  return { nodes, width: maxX, height: maxY };
}

/**
 * Generates clean smooth cubic bezier SVG path between two nodes.
 */
export function buildEdgePath(from: NodeBox, to: NodeBox): { path: string; midpoint: Point } {
  const startX = from.x + from.width;
  const startY = from.y + from.height / 2;
  const endX = to.x;
  const endY = to.y + to.height / 2;
  const spanX = Math.abs(endX - startX);
  const dx = Math.max(38, Math.min(spanX * 0.52, 96));

  const path = `M ${startX} ${startY} C ${startX + dx} ${startY}, ${endX - dx} ${endY}, ${endX} ${endY}`;
  const midpoint: Point = {
    x: (startX + endX) / 2,
    y: (startY + endY) / 2,
  };
  return { path, midpoint };
}

/**
 * Computes a compact top-to-bottom layout tailored for the narrow Right Inspector panel
 * so all ranks and parallel sibling nodes fit without horizontal scrolling.
 */
export function computeVerticalWorkflowLayout(
  members: TeamMember[],
  relation: WorkflowRelation,
  containerWidth = 368,
): { nodes: NodeBox[]; width: number; height: number } {
  const ranks: Record<string, number> = {};
  const memberIds = new Set(members.map((m) => m.id));

  for (const m of members) {
    if (m.responsibility === 'commander') ranks[m.id] = 0;
    else if (m.responsibility === 'planner') ranks[m.id] = 1;
  }

  for (let pass = 0; pass <= members.length + 1; pass++) {
    for (const m of members) {
      if (ranks[m.id] !== undefined && (m.responsibility === 'commander' || m.responsibility === 'planner')) {
        continue;
      }
      const inputs = getMemberInputs(m, relation).filter((id) => memberIds.has(id));
      if (inputs.length === 0) {
        ranks[m.id] = Math.max(ranks[m.id] ?? 0, m.responsibility === 'commander' ? 0 : 1);
      } else if (inputs.every((id) => ranks[id] !== undefined)) {
        ranks[m.id] = Math.max(...inputs.map((id) => ranks[id])) + 1;
      }
    }
  }

  for (const m of members) {
    if (ranks[m.id] === undefined) ranks[m.id] = 2;
  }

  const rows: Record<number, TeamMember[]> = {};
  for (const m of members) {
    const r = ranks[m.id];
    if (!rows[r]) rows[r] = [];
    rows[r].push(m);
  }

  const padX = 12;
  const padY = 16;
  const rowGap = 34;
  const colGap = 12;
  const cardH = 82;
  const usableWidth = Math.max(320, containerWidth - padX * 2);

  const nodes: NodeBox[] = [];
  const sortedRanks = Object.keys(rows)
    .map(Number)
    .sort((a, b) => a - b);

  sortedRanks.forEach((rank, rowIdx) => {
    const row = rows[rank];
    const count = row.length;
    const cardW =
      count === 1
        ? Math.min(248, usableWidth)
        : Math.max(148, Math.floor((usableWidth - colGap * (count - 1)) / count));
    const totalRowW = count * cardW + (count - 1) * colGap;
    const startX = padX + Math.max(0, (usableWidth - totalRowW) / 2);
    const y = padY + rowIdx * (cardH + rowGap);

    row.forEach((member, idx) => {
      nodes.push({
        id: member.id,
        x: startX + idx * (cardW + colGap),
        y,
        width: cardW,
        height: cardH,
        rank,
      });
    });
  });

  const width = Math.max(containerWidth, ...nodes.map((n) => n.x + n.width + padX));
  const height = Math.max(240, ...nodes.map((n) => n.y + n.height + padY + 12));
  return { nodes, width, height };
}

export function buildVerticalEdgePath(from: NodeBox, to: NodeBox): { path: string; midpoint: Point } {
  const startX = from.x + from.width / 2;
  const startY = from.y + from.height;
  const endX = to.x + to.width / 2;
  const endY = to.y;
  const dy = Math.max(18, Math.abs(endY - startY) * 0.5);

  const path = `M ${startX} ${startY} C ${startX} ${startY + dy}, ${endX} ${endY - dy}, ${endX} ${endY}`;
  return {
    path,
    midpoint: { x: (startX + endX) / 2, y: (startY + endY) / 2 },
  };
}

export function buildVerticalReworkArcPath(
  from: NodeBox,
  to: NodeBox,
  canvasWidth: number,
): { path: string; midpoint: Point } {
  // Route rework return cleanly along the left margin outside the cards
  const startX = from.x;
  const startY = from.y + from.height / 2;
  const endX = to.x;
  const endY = to.y + to.height / 2;
  const laneX = Math.max(8, Math.min(startX, endX) - 26);
  const clampedLaneX = Math.min(laneX, canvasWidth - 16);
  const midY = (startY + endY) / 2;

  const path = `M ${startX} ${startY} C ${clampedLaneX} ${startY}, ${clampedLaneX} ${endY}, ${endX} ${endY}`;
  return {
    path,
    midpoint: { x: clampedLaneX + 26, y: midY },
  };
}

/**
 * Generates an arched overhead or underneath return curve for rework feedback edges
 * so it never passes behind sibling cards in parallel columns, even when columns have 4-5+ cards.
 */
export function buildReworkArcPath(
  from: NodeBox,
  to: NodeBox,
  allNodes?: NodeBox[],
): { path: string; midpoint: Point } {
  const startX = from.x + from.width * 0.5;
  const endX = to.x + to.width * 0.5;
  const midX = (startX + endX) / 2;

  const minX = Math.min(from.x, to.x) - 8;
  const maxX = Math.max(from.x + from.width, to.x + to.width) + 8;
  const spanningNodes = allNodes
    ? allNodes.filter((b) => b.x + b.width >= minX && b.x <= maxX)
    : [from, to];

  if (to.y <= from.y) {
    // Route overhead cleanly above the highest card across the spanned columns
    const startY = from.y;
    const endY = to.y;
    const highestCardTop = Math.min(startY, endY, ...spanningNodes.map((b) => b.y));
    const avgEndY = (startY + endY) / 2;
    const targetApexY = Math.max(66, highestCardTop - 24);
    // Solve 0.5 * avgEndY + 0.5 * controlY = targetApexY so apex sits in the airway between stage headers and top cards
    const controlY = Math.round(targetApexY * 2 - avgEndY);
    const path = `M ${startX} ${startY} Q ${midX} ${controlY}, ${endX} ${endY}`;
    const midpoint: Point = {
      x: 0.25 * startX + 0.5 * midX + 0.25 * endX,
      y: 0.25 * startY + 0.5 * controlY + 0.25 * endY,
    };
    return { path, midpoint };
  }

  const startY = from.y + from.height;
  const endY = to.y + to.height;
  const lowestCardBottom = Math.max(
    startY,
    endY,
    ...spanningNodes.map((b) => b.y + b.height),
  );
  const avgEndY = (startY + endY) / 2;
  const targetApexY = lowestCardBottom + 26;
  const controlY = Math.round(targetApexY * 2 - avgEndY);
  const path = `M ${startX} ${startY} Q ${midX} ${controlY}, ${endX} ${endY}`;
  const midpoint: Point = {
    x: 0.25 * startX + 0.5 * midX + 0.25 * endX,
    y: 0.25 * startY + 0.5 * controlY + 0.25 * endY,
  };
  return { path, midpoint };
}

/**
 * Inserts a new member directly onto an existing dependency edge (fromId -> toId),
 * updating `toId`'s dependencies so it depends on `newMember.id` instead of `fromId`.
 */
export function insertMemberOnEdge(
  members: TeamMember[],
  fromId: string,
  toId: string,
  newMember: TeamMember,
): TeamMember[] {
  const preparedNew: TeamMember = {
    ...newMember,
    dependencies: [fromId],
    parentId: newMember.parentId ?? fromId,
  };

  const updated = members.map((m) => {
    if (m.id !== toId) return m;
    const nextDeps = m.dependencies.includes(fromId)
      ? m.dependencies.map((dep) => (dep === fromId ? preparedNew.id : dep))
      : [...m.dependencies, preparedNew.id];
    return {
      ...m,
      dependencies: Array.from(new Set(nextDeps)),
    };
  });

  return [...updated, preparedNew];
}

/**
 * Removes an intermediate member (cannot remove commander or planner) and rewires
 * its downstream dependents to inherit the removed member's upstream dependencies.
 */
export function removeMemberAndRewire(members: TeamMember[], targetId: string): TeamMember[] {
  const target = members.find((m) => m.id === targetId);
  if (!target || target.responsibility === 'commander' || target.responsibility === 'planner') {
    return members;
  }

  const upstream = target.dependencies.length > 0
    ? target.dependencies
    : target.parentId
      ? [target.parentId]
      : [];

  return members
    .filter((m) => m.id !== targetId)
    .map((m) => {
      const hadDep = m.dependencies.includes(targetId);
      const nextDeps = hadDep
        ? Array.from(
            new Set([
              ...m.dependencies.filter((d) => d !== targetId),
              ...upstream.filter((u) => u !== m.id),
            ]),
          )
        : m.dependencies;

      const nextParent = m.parentId === targetId ? (target.parentId ?? 'coordinator') : m.parentId;
      return {
        ...m,
        dependencies: nextDeps,
        parentId: nextParent,
      };
    });
}

export interface DependencyLineage {
  upstreamIds: Set<string>;
  downstreamIds: Set<string>;
  directUpstreamIds: string[];
  directDownstreamIds: string[];
  relatedEdgeIds: Set<string>;
}

/**
 * Computes the complete upstream & downstream dependency chain for a focused node
 * so hovering or selecting a node highlights its orchestration lineage cleanly.
 */
export function getDependencyLineage(
  members: TeamMember[],
  targetId: string | null,
  relation: WorkflowRelation,
): DependencyLineage {
  const upstreamIds = new Set<string>();
  const downstreamIds = new Set<string>();
  const relatedEdgeIds = new Set<string>();

  if (!targetId) {
    return {
      upstreamIds,
      downstreamIds,
      directUpstreamIds: [],
      directDownstreamIds: [],
      relatedEdgeIds,
    };
  }

  const byId = new Map(members.map((m) => [m.id, m]));
  const outgoing = new Map<string, string[]>();

  for (const m of members) {
    const inputs = getMemberInputs(m, relation).filter((id) => byId.has(id));
    for (const fromId of inputs) {
      const list = outgoing.get(fromId) ?? [];
      list.push(m.id);
      outgoing.set(fromId, list);
    }
  }

  const target = byId.get(targetId);
  const directUpstreamIds = target
    ? getMemberInputs(target, relation).filter((id) => byId.has(id))
    : [];
  const directDownstreamIds = outgoing.get(targetId) ?? [];

  // Traverse upstream
  const upStack = [targetId];
  const upVisited = new Set<string>([targetId]);
  while (upStack.length > 0) {
    const curr = upStack.pop()!;
    const node = byId.get(curr);
    if (!node) continue;
    for (const parentId of getMemberInputs(node, relation)) {
      if (!byId.has(parentId)) continue;
      relatedEdgeIds.add(`${parentId}->${curr}`);
      upstreamIds.add(parentId);
      if (!upVisited.has(parentId)) {
        upVisited.add(parentId);
        upStack.push(parentId);
      }
    }
  }

  // Traverse downstream
  const downStack = [targetId];
  const downVisited = new Set<string>([targetId]);
  while (downStack.length > 0) {
    const curr = downStack.pop()!;
    const children = outgoing.get(curr) ?? [];
    for (const childId of children) {
      relatedEdgeIds.add(`${curr}->${childId}`);
      downstreamIds.add(childId);
      if (!downVisited.has(childId)) {
        downVisited.add(childId);
        downStack.push(childId);
      }
    }
  }

  return {
    upstreamIds,
    downstreamIds,
    directUpstreamIds,
    directDownstreamIds,
    relatedEdgeIds,
  };
}

export interface TopologyStageColumn {
  rank: number;
  indexLabel: string;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  memberCount: number;
  completedCount: number;
  isActive: boolean;
  subColumns: number;
}

function deriveStageColumnTitle(members: TeamMember[], rankIndex: number): string {
  if (members.some((m) => m.responsibility === 'commander')) return '需求对齐';
  if (members.some((m) => m.responsibility === 'planner')) return '策划拆解';
  if (members.every((m) => m.responsibility === 'reviewer')) return '独立审查';
  if (members.length > 1) return '并行实施';
  return `执行阶段 ${rankIndex + 1}`;
}

/**
 * Groups laid-out topology nodes by topological rank to render crisp architectural
 * stage-column lanes with uniform single-column proportions and adaptive spans for auto-tiled ranks.
 */
export function computeStageColumns(
  nodes: NodeBox[],
  members: TeamMember[],
): TopologyStageColumn[] {
  const byId = new Map(members.map((m) => [m.id, m]));
  const rankMap = new Map<number, { boxes: NodeBox[]; members: TeamMember[] }>();

  for (const box of nodes) {
    const member = byId.get(box.id);
    if (!member) continue;
    const entry = rankMap.get(box.rank) ?? { boxes: [], members: [] };
    entry.boxes.push(box);
    entry.members.push(member);
    rankMap.set(box.rank, entry);
  }

  if (rankMap.size === 0) return [];

  // Shared vertical rail bounds anchored cleanly around the actual node band
  const allMinY = Math.min(...nodes.map((b) => b.y));
  const allMaxBottom = Math.max(...nodes.map((b) => b.y + b.height));
  const headerTopPad = 82;
  const footerBottomPad = 24;
  const sharedY = Math.max(16, Math.round(allMinY - headerTopPad));
  const sharedHeight = Math.max(216, Math.round(allMaxBottom - sharedY + footerBottomPad));

  // Base uniform width for standard single-column stages; tiled stages span their multi-column width cleanly
  const entries = [...rankMap.entries()].sort((a, b) => a[0] - b[0]);
  const baseSingleWidth = Math.max(...nodes.map((b) => b.width));

  return entries.map(([rank, entry], idx) => {
    const minX = Math.min(...entry.boxes.map((b) => b.x));
    const maxX = Math.max(...entry.boxes.map((b) => b.x + b.width));
    const spanWidth = maxX - minX;
    // Detect distinct horizontal subcolumns within this rank (separated by > 40% card width)
    const distinctCols: number[] = [];
    for (const b of entry.boxes) {
      if (!distinctCols.some((cx) => Math.abs(cx - b.x) < b.width * 0.4)) {
        distinctCols.push(b.x);
      }
    }
    const subColumns = Math.max(1, distinctCols.length);
    const colWidth = subColumns > 1 ? Math.round(spanWidth) : Math.max(baseSingleWidth, Math.round(spanWidth));
    const centerX = (minX + maxX) / 2;
    const alignedX = Math.round(centerX - colWidth / 2);
    const completedCount = entry.members.filter((m) => m.status === 'completed').length;
    const isActive = entry.members.some(
      (m) => m.status === 'running' || m.status === 'reviewing',
    );
    return {
      rank,
      indexLabel: String(idx + 1).padStart(2, '0'),
      title: deriveStageColumnTitle(entry.members, idx),
      x: alignedX,
      y: sharedY,
      width: colWidth,
      height: sharedHeight,
      memberCount: entry.members.length,
      completedCount,
      isActive,
      subColumns,
    };
  });
}

/**
 * Computes a clean clamped zoom factor so the topology graph fits comfortably inside
 * the available canvas viewport without clipping or excessive shrinking.
 */
export function computeFitZoom(
  graphWidth: number,
  graphHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  minZoom = 0.58,
  maxZoom = 1.0,
): number {
  if (graphWidth <= 0 || graphHeight <= 0 || viewportWidth <= 0 || viewportHeight <= 0) {
    return 0.88;
  }
  const padX = 40;
  const padY = 48;
  const scaleX = (viewportWidth - padX) / graphWidth;
  const scaleY = (viewportHeight - padY) / graphHeight;
  const raw = Math.min(scaleX, scaleY);
  const clamped = Math.max(minZoom, Math.min(maxZoom, raw));
  return Math.round(clamped * 100) / 100;
}

export interface ConnectDependencyResult {
  members: TeamMember[];
  changed: boolean;
  reason?: 'invalid' | 'commander_target' | 'duplicate' | 'cycle';
}

/**
 * Adds a directed delivery dependency (fromId -> toId) if valid, non-duplicate,
 * and acyclic. Allows nodes like reviewers to accept multiple upstream inputs.
 */
export function connectMemberDependency(
  members: TeamMember[],
  fromId: string,
  toId: string,
): ConnectDependencyResult {
  const fromMember = members.find((m) => m.id === fromId);
  const toMember = members.find((m) => m.id === toId);
  if (!fromMember || !toMember || fromId === toId) {
    return { members, changed: false, reason: 'invalid' };
  }
  if (toMember.responsibility === 'commander') {
    return { members, changed: false, reason: 'commander_target' };
  }
  const currentInputs = getMemberInputs(toMember, 'delivery');
  if (currentInputs.includes(fromId)) {
    return { members, changed: false, reason: 'duplicate' };
  }
  if (wouldCreateCycle(members, fromId, toId)) {
    return { members, changed: false, reason: 'cycle' };
  }

  const nextMembers = members.map((m) =>
    m.id === toId
      ? {
          ...m,
          dependencies: Array.from(new Set([...currentInputs, fromId])),
        }
      : m,
  );
  return { members: nextMembers, changed: true };
}

/**
 * Removes an existing directed delivery dependency (fromId -> toId) while keeping
 * core commander->planner linkage intact.
 */
export function disconnectMemberDependency(
  members: TeamMember[],
  fromId: string,
  toId: string,
): { members: TeamMember[]; changed: boolean } {
  const toMember = members.find((m) => m.id === toId);
  if (!toMember || toMember.responsibility === 'commander') {
    return { members, changed: false };
  }
  if (toMember.responsibility === 'planner' && fromId === '$commander') {
    return { members, changed: false };
  }
  const currentInputs = getMemberInputs(toMember, 'delivery');
  if (!currentInputs.includes(fromId) || currentInputs.length <= 1) {
    return { members, changed: false };
  }

  const nextDeps = currentInputs.filter((id) => id !== fromId);
  const nextMembers = members.map((m) =>
    m.id === toId
      ? {
          ...m,
          dependencies: nextDeps,
        }
      : m,
  );
  return { members: nextMembers, changed: true };
}

/**
 * Forces a clean context reset (0%) for an actively executing member node while preserving
 * an explicit system audit marker in its session timeline.
 */
export function forceResetMemberContext(
  members: TeamMember[],
  memberId: string,
  timestamp: string,
): { members: TeamMember[]; changed: boolean; targetName: string } {
  const target = members.find((m) => m.id === memberId);
  if (!target) {
    return { members, changed: false, targetName: memberId };
  }

  const nextMembers = members.map((m) => {
    if (m.id !== memberId) return m;
    return {
      ...m,
      contextPercent: 0,
      updatedAt: timestamp,
      messages: [
        ...m.messages,
        {
          id: `sys-reset-${Date.now().toString(36)}`,
          role: 'system' as const,
          senderLabel: '上下文控制',
          timestamp,
          content: '已人工触发强制重置上下文：缓存上下文窗口已清零至 0%，下一轮推理将基于最新交付契约重新装载。',
        },
      ],
    };
  });

  return { members: nextMembers, changed: true, targetName: target.name };
}

/**
 * Pauses an actively executing member node along with all active/waiting downstream nodes
 * in its dependency branch without disrupting unrelated sibling branches.
 */
export function pauseMemberBranch(
  members: TeamMember[],
  memberId: string,
  timestamp: string,
): { members: TeamMember[]; changed: boolean; affectedIds: string[]; targetName: string } {
  const target = members.find((m) => m.id === memberId);
  if (!target) {
    return { members, changed: false, affectedIds: [], targetName: memberId };
  }

  const lineage = getDependencyLineage(members, memberId, 'delivery');
  const branchSet = new Set<string>([memberId, ...lineage.downstreamIds]);
  const pausableStatuses = new Set<TeamMember['status']>([
    'running',
    'reviewing',
    'waiting',
    'rework',
    'idle',
  ]);
  const affectedIds: string[] = [];

  const nextMembers = members.map((m) => {
    if (!branchSet.has(m.id) || !pausableStatuses.has(m.status)) return m;
    affectedIds.push(m.id);
    return {
      ...m,
      status: 'stopped' as const,
      updatedAt: timestamp,
      messages:
        m.id === memberId
          ? [
              ...m.messages,
              {
                id: `sys-pause-${Date.now().toString(36)}`,
                role: 'system' as const,
                senderLabel: '分支控制',
                timestamp,
                content: '已人工暂停当前执行分支，已产出的交付文件与历史上下文已安全保留。',
              },
            ]
          : m.messages,
    };
  });

  return {
    members: nextMembers,
    changed: affectedIds.length > 0,
    affectedIds,
    targetName: target.name,
  };
}

export type TopologyViewMode = 'logic' | 'flow';
export type EdgeDeliveryFlowState = 'delivered' | 'transferring' | 'rework' | 'pending';

export interface EdgeFlowInfo {
  state: EdgeDeliveryFlowState;
  label: string;
}

/**
 * Classifies a directed edge for the Delivery Flow topology view to indicate
 * whether the upstream member has completed handoff to the downstream member.
 */
export function classifyEdgeDeliveryFlow(
  fromMember: TeamMember | undefined,
  toMember: TeamMember | undefined,
  hasReworkOnEdge = false,
): EdgeFlowInfo {
  if (hasReworkOnEdge || fromMember?.status === 'rework') {
    return { state: 'rework', label: '返工回传' };
  }
  if (toMember?.status === 'rework') {
    return { state: 'rework', label: '返工复核' };
  }
  if (
    fromMember?.status === 'completed' ||
    toMember?.status === 'completed' ||
    toMember?.status === 'running' ||
    toMember?.status === 'reviewing'
  ) {
    if (fromMember?.status === 'running' || fromMember?.status === 'reviewing') {
      return { state: 'transferring', label: '传递中' };
    }
    return { state: 'delivered', label: '已传递' };
  }
  if (fromMember?.status === 'running' || fromMember?.status === 'reviewing') {
    return { state: 'transferring', label: '传递中' };
  }
  return { state: 'pending', label: '待传递' };
}

export interface EdgeResourceEstimate {
  memoryMb: number;
  contextTokensK: number;
  estimatedSeconds: number;
  loadLevel: 'low' | 'medium' | 'high';
  loadLabel: string;
}

/**
 * Estimates per-handoff resource consumption (memory MB, context payload K, and transfer
 * latency seconds) between two connected topology nodes for interactive edge inspection.
 */
export function estimateEdgeResourceConsumption(
  fromMember: TeamMember | undefined,
  toMember: TeamMember | undefined,
  flowState: EdgeDeliveryFlowState,
): EdgeResourceEstimate {
  const fromCtx = Math.max(8, fromMember?.contextPercent ?? 20);
  const toCtx = Math.max(8, toMember?.contextPercent ?? 20);
  const avgCtx = (fromCtx + toCtx) / 2;

  const roleWeight =
    toMember?.responsibility === 'reviewer'
      ? 1.22
      : toMember?.responsibility === 'implementer'
        ? 1.1
        : 0.92;
  const filesBoost = (fromMember?.deliveredFilesCount ?? 0) * 14;
  const reworkPenalty =
    flowState === 'rework' ? 28 : (fromMember?.reworkCount ?? 0) * 10;

  const memoryMb = Math.round(52 + avgCtx * 1.45 * roleWeight + filesBoost + reworkPenalty);
  const contextTokensK =
    Math.round(((fromCtx * 0.34 + toCtx * 0.22 + (fromMember?.deliveredFilesCount ?? 0) * 3.6) * roleWeight) * 10) /
    10;
  const estimatedSeconds =
    Math.round(
      (0.8 + (memoryMb / 135) * (flowState === 'transferring' ? 1.15 : flowState === 'rework' ? 1.3 : 0.95)) *
        10,
    ) / 10;

  const loadLevel: EdgeResourceEstimate['loadLevel'] =
    memoryMb >= 165 ? 'high' : memoryMb >= 115 ? 'medium' : 'low';
  const loadLabel =
    loadLevel === 'high' ? '高负载' : loadLevel === 'medium' ? '中负载' : '轻负载';

  return {
    memoryMb,
    contextTokensK,
    estimatedSeconds,
    loadLevel,
    loadLabel,
  };
}

/**
 * Counts pairwise edge crossings between adjacent or multi-rank node boxes.
 */
export function countEdgeCrossings(
  nodes: NodeBox[],
  edges: { from: string; to: string }[],
): number {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let crossings = 0;

  for (let i = 0; i < edges.length; i++) {
    const aFrom = byId.get(edges[i].from);
    const aTo = byId.get(edges[i].to);
    if (!aFrom || !aTo) continue;
    const ay1 = aFrom.y + aFrom.height / 2;
    const ay2 = aTo.y + aTo.height / 2;

    for (let j = i + 1; j < edges.length; j++) {
      const bFrom = byId.get(edges[j].from);
      const bTo = byId.get(edges[j].to);
      if (!bFrom || !bTo) continue;
      // Skip edges that share an endpoint or do not overlap horizontally
      if (
        edges[i].from === edges[j].from ||
        edges[i].to === edges[j].to ||
        aFrom.rank !== bFrom.rank ||
        aTo.rank !== bTo.rank
      ) {
        continue;
      }
      const by1 = bFrom.y + bFrom.height / 2;
      const by2 = bTo.y + bTo.height / 2;
      if ((ay1 - by1) * (ay2 - by2) < 0) {
        crossings += 1;
      }
    }
  }

  return crossings;
}

export interface ForceLayeredLayoutResult {
  nodes: NodeBox[];
  positions: Record<string, Point>;
  width: number;
  height: number;
  crossingsBefore: number;
  crossingsAfter: number;
  /** Average port-to-port Euclidean link distance across all directed edges (px) */
  avgEdgeDistance: number;
  /** Verified AABB overlap count after force-directed collision resolution (always 0) */
  overlapCount: number;
  /** Ranks automatically tiled into balanced multi-subcolumn grids to avoid vertical squeezing */
  tiledRanks: number[];
  /** Computed dynamic horizontal link gaps between consecutive rank stages */
  rankGaps: number[];
}

/**
 * Force-Directed Graph Auto-Layout Engine:
 * Combines:
 * 1) Topological rank layering & Sugiyama barycenter crossing minimization;
 * 2) Automatic multi-subcolumn tiling ("自动平铺") whenever a parallel stage reaches 4+ members,
 *    eliminating tall vertical towers and visual squeezing;
 * 3) Automatic edge-distance calculation ("自动计算连线距离") that dynamically widens horizontal
 *    link spacing for high fan-out / fan-in bundles to maintain shallow, balanced Bezier curves;
 * 4) Iterative 2D Hooke spring attraction + pairwise Coulomb/AABB collision repulsion guaranteeing
 *    zero node overlaps and harmonious visual balance across 4-12+ members.
 */
export function computeForceLayeredLayout(
  members: TeamMember[],
  relation: WorkflowRelation,
  options?: LayoutOptions,
): ForceLayeredLayoutResult {
  const nodeWidth = options?.nodeWidth ?? NODE_WIDTH;
  const nodeHeight = options?.nodeHeight ?? NODE_HEIGHT;
  const baseColGap = options?.colGap ?? COL_GAP;
  const baseRowGap = Math.max(22, options?.rowGap ?? ROW_GAP);
  const paddingX = options?.paddingX ?? PADDING_X;
  const paddingY = options?.paddingY ?? PADDING_Y;

  if (members.length === 0) {
    return {
      nodes: [],
      positions: {},
      width: 640,
      height: 260,
      crossingsBefore: 0,
      crossingsAfter: 0,
      avgEdgeDistance: 0,
      overlapCount: 0,
      tiledRanks: [],
      rankGaps: [],
    };
  }

  const baseLayout = computeWorkflowLayout(members, relation, undefined, options);
  const byId = new Map(members.map((m) => [m.id, m]));
  const ranks = new Map(baseLayout.nodes.map((n) => [n.id, n.rank]));

  // Build adjacency lists for barycenter sweeps and spring-force relaxation
  const edgeList: { from: string; to: string }[] = [];
  const parentsMap = new Map<string, string[]>();
  const childrenMap = new Map<string, string[]>();

  for (const m of members) {
    const inputs = getMemberInputs(m, relation).filter((id) => byId.has(id));
    parentsMap.set(m.id, inputs);
    for (const p of inputs) {
      edgeList.push({ from: p, to: m.id });
      const list = childrenMap.get(p) ?? [];
      list.push(m.id);
      childrenMap.set(p, list);
    }
  }

  const crossingsBefore = countEdgeCrossings(baseLayout.nodes, edgeList);

  // Group member IDs by topological rank
  const columns = new Map<number, string[]>();
  for (const box of baseLayout.nodes) {
    const col = columns.get(box.rank) ?? [];
    col.push(box.id);
    columns.set(box.rank, col);
  }
  const sortedRanks = [...columns.keys()].sort((a, b) => a - b);

  // Track Y centers for barycenter ordering
  const yCenter = new Map<string, number>(
    baseLayout.nodes.map((n) => [n.id, n.y + n.height / 2]),
  );

  // Phase 1: Sugiyama Barycenter Sweeps (4 forward/backward passes) to eliminate crossings
  const pitch = nodeHeight + baseRowGap;
  for (let sweep = 0; sweep < 4; sweep++) {
    for (let rIdx = 1; rIdx < sortedRanks.length; rIdx++) {
      const rank = sortedRanks[rIdx];
      const col = columns.get(rank)!;
      if (col.length <= 1) continue;
      col.sort((a, b) => {
        const pa = parentsMap.get(a) ?? [];
        const pb = parentsMap.get(b) ?? [];
        const avgA =
          pa.length > 0
            ? pa.reduce((s, id) => s + (yCenter.get(id) ?? 0), 0) / pa.length
            : (yCenter.get(a) ?? 0);
        const avgB =
          pb.length > 0
            ? pb.reduce((s, id) => s + (yCenter.get(id) ?? 0), 0) / pb.length
            : (yCenter.get(b) ?? 0);
        if (Math.abs(avgA - avgB) > 0.5) return avgA - avgB;
        return a.localeCompare(b);
      });
      col.forEach((id, idx) => {
        yCenter.set(id, paddingY + nodeHeight / 2 + idx * pitch);
      });
    }

    for (let rIdx = sortedRanks.length - 2; rIdx >= 0; rIdx--) {
      const rank = sortedRanks[rIdx];
      const col = columns.get(rank)!;
      if (col.length <= 1) continue;
      col.sort((a, b) => {
        const ca = childrenMap.get(a) ?? [];
        const cb = childrenMap.get(b) ?? [];
        const avgA =
          ca.length > 0
            ? ca.reduce((s, id) => s + (yCenter.get(id) ?? 0), 0) / ca.length
            : (yCenter.get(a) ?? 0);
        const avgB =
          cb.length > 0
            ? cb.reduce((s, id) => s + (yCenter.get(id) ?? 0), 0) / cb.length
            : (yCenter.get(b) ?? 0);
        if (Math.abs(avgA - avgB) > 0.5) return avgA - avgB;
        return a.localeCompare(b);
      });
      col.forEach((id, idx) => {
        yCenter.set(id, paddingY + nodeHeight / 2 + idx * pitch);
      });
    }
  }

  // Phase 2: Automatic Multi-Subcolumn Tiling ("自动平铺") for dense parallel ranks (>= 4 nodes)
  // Splits tall 4-5+ vertical towers into balanced 2-column (or 3-column for 7+) staggered tiles
  // so cards spread horizontally with zero visual squeezing.
  const subColGap = Math.max(42, Math.round(baseColGap * 0.58));
  const tiledRanks: number[] = [];
  const rankSubCols = new Map<number, string[][]>();
  const nodeSubColIndex = new Map<string, number>();

  for (const rank of sortedRanks) {
    const col = columns.get(rank)!;
    if (col.length >= 4) {
      tiledRanks.push(rank);
      const numSubCols = col.length >= 7 ? 3 : 2;
      const buckets: string[][] = Array.from({ length: numSubCols }, () => []);
      // Distribute evenly while preserving crossing-free top-to-bottom order per subcolumn
      // e.g., 4 -> [2, 2], 5 -> [3, 2], 6 -> [3, 3], 7 -> [3, 2, 2]
      const baseSize = Math.floor(col.length / numSubCols);
      const remainder = col.length % numSubCols;
      let cursor = 0;
      for (let sc = 0; sc < numSubCols; sc++) {
        const size = baseSize + (sc < remainder ? 1 : 0);
        for (let k = 0; k < size; k++) {
          const id = col[cursor++];
          buckets[sc].push(id);
          nodeSubColIndex.set(id, sc);
        }
      }
      rankSubCols.set(rank, buckets);
    } else {
      rankSubCols.set(rank, [col]);
      col.forEach((id) => nodeSubColIndex.set(id, 0));
    }
  }

  // Phase 3: Automatic Dynamic Edge-Distance Calculation ("自动计算连线距离")
  // Scales horizontal inter-rank spacing based on edge bundle density and vertical fan-out spread
  // so high-degree fan-out/fan-in bundles get graceful, shallow Bezier curves while 1-to-1 chains stay crisp.
  const rankStartX = new Map<number, number>();
  const rankWidths = new Map<number, number>();
  const rankGaps: number[] = [];

  for (const rank of sortedRanks) {
    const buckets = rankSubCols.get(rank)!;
    const w = buckets.length * nodeWidth + Math.max(0, buckets.length - 1) * subColGap;
    rankWidths.set(rank, w);
  }

  let runningX = paddingX;
  for (let i = 0; i < sortedRanks.length; i++) {
    const rank = sortedRanks[i];
    if (i > 0) {
      const prevRank = sortedRanks[i - 1];
      const prevBuckets = rankSubCols.get(prevRank)!;
      const currBuckets = rankSubCols.get(rank)!;
      const prevMaxRows = Math.max(1, ...prevBuckets.map((b) => b.length));
      const currMaxRows = Math.max(1, ...currBuckets.map((b) => b.length));
      const maxSpanRows = Math.max(prevMaxRows, currMaxRows);

      // Count edges crossing the boundary between prevRank and rank (or skipping across it)
      let crossingEdges = 0;
      for (const e of edgeList) {
        const fr = ranks.get(e.from) ?? 0;
        const tr = ranks.get(e.to) ?? 0;
        if (fr <= prevRank && tr >= rank) {
          crossingEdges += 1;
        }
      }

      const densityBonus = Math.min(34, Math.max(0, crossingEdges - 1) * 7);
      const fanOutBonus = Math.min(26, Math.max(0, maxSpanRows - 1) * 9);
      const tiledBonus = prevBuckets.length > 1 || currBuckets.length > 1 ? 10 : 0;
      const dynamicGap = Math.round(
        Math.max(baseColGap, Math.min(baseColGap + densityBonus + fanOutBonus + tiledBonus, 146)),
      );
      rankGaps.push(dynamicGap);
      runningX += (rankWidths.get(prevRank) ?? nodeWidth) + dynamicGap;
    }
    rankStartX.set(rank, runningX);
  }

  // Initialize 2D force positions (cx, cy) with balanced vertical centering & staggered tiled rows
  const maxRowsAnySubCol = Math.max(
    1,
    ...[...rankSubCols.values()].flatMap((buckets) => buckets.map((b) => b.length)),
  );
  // Give tiled ranks a slightly airier vertical pitch so cross-subcolumn wires glide through clean corridors
  const effectiveRowGap = tiledRanks.length > 0 ? Math.max(baseRowGap, 28) : baseRowGap;
  const effectivePitch = nodeHeight + effectiveRowGap;
  const totalCanvasH = maxRowsAnySubCol * nodeHeight + (maxRowsAnySubCol - 1) * effectiveRowGap;
  const canvasMidY = paddingY + totalCanvasH / 2;

  const anchorX = new Map<string, number>();
  const xCenter = new Map<string, number>();

  for (const rank of sortedRanks) {
    const startX = rankStartX.get(rank) ?? paddingX;
    const buckets = rankSubCols.get(rank)!;
    buckets.forEach((bucket, scIdx) => {
      const bx = startX + scIdx * (nodeWidth + subColGap) + nodeWidth / 2;
      const colH = bucket.length * nodeHeight + Math.max(0, bucket.length - 1) * effectiveRowGap;
      const colTop = paddingY + (totalCanvasH - colH) / 2;
      // Subtle vertical stagger on secondary subcolumns when equal row count creates horizontal wire corridors
      const staggerY =
        buckets.length > 1 && bucket.length === maxRowsAnySubCol && scIdx % 2 === 1
          ? Math.round(effectiveRowGap * 0.45)
          : 0;
      bucket.forEach((id, rowIdx) => {
        anchorX.set(id, bx);
        xCenter.set(id, bx);
        yCenter.set(id, colTop + nodeHeight / 2 + rowIdx * effectivePitch + staggerY);
      });
    });
  }

  // Phase 4: Iterative 2D Force-Directed Relaxation
  // Combines Hooke's Law edge springs (targeting ideal link distances), gentle global centering,
  // Coulomb-style soft repulsion, and strict AABB separation to guarantee zero overlaps.
  const memberIds = members.map((m) => m.id);
  const idealMinSepX = nodeWidth + 28;
  const idealMinSepY = nodeHeight + effectiveRowGap;

  for (let iter = 0; iter < 42; iter++) {
    const cooling = 0.34 * (1 - iter / 54);
    const forceX = new Map<string, number>();
    const forceY = new Map<string, number>();
    for (const id of memberIds) {
      forceX.set(id, 0);
      forceY.set(id, 0);
    }

    // 4a. Hooke's Law Spring Attraction along every directed edge
    for (const edge of edgeList) {
      const fx = xCenter.get(edge.from) ?? 0;
      const fy = yCenter.get(edge.from) ?? canvasMidY;
      const tx = xCenter.get(edge.to) ?? 0;
      const ty = yCenter.get(edge.to) ?? canvasMidY;

      const dy = ty - fy;
      // Pull connected endpoints smoothly toward vertical harmony
      const springY = dy * 0.38;
      forceY.set(edge.from, (forceY.get(edge.from) ?? 0) + springY);
      forceY.set(edge.to, (forceY.get(edge.to) ?? 0) - springY);

      // Gentle horizontal spring toward ideal link distance (bounded by rank anchor tether below)
      const dx = tx - fx;
      const idealDx = nodeWidth + baseColGap + 12;
      const deltaDx = dx - idealDx;
      const springX = Math.max(-18, Math.min(18, deltaDx * 0.08));
      forceX.set(edge.from, (forceX.get(edge.from) ?? 0) + springX * 0.35);
      forceX.set(edge.to, (forceX.get(edge.to) ?? 0) - springX * 0.35);
    }

    // 4b. Subtle Global Center-of-Gravity & Rank-Lane Anchor Tether
    for (const id of memberIds) {
      const cy = yCenter.get(id) ?? canvasMidY;
      const cx = xCenter.get(id) ?? 0;
      const ax = anchorX.get(id) ?? cx;
      // Gentle vertical balance toward canvas midline
      forceY.set(id, (forceY.get(id) ?? 0) + (canvasMidY - cy) * 0.08);
      // Strong elastic tether keeping each node cleanly aligned in its stage subcolumn (±10px max drift)
      forceX.set(id, (forceX.get(id) ?? 0) + (ax - cx) * 0.62);
    }

    // 4c. Soft Pairwise Coulomb-like Repulsion when cards approach each other
    for (let i = 0; i < memberIds.length; i++) {
      for (let j = i + 1; j < memberIds.length; j++) {
        const idA = memberIds[i];
        const idB = memberIds[j];
        const ax = xCenter.get(idA) ?? 0;
        const ay = yCenter.get(idA) ?? canvasMidY;
        const bx = xCenter.get(idB) ?? 0;
        const by = yCenter.get(idB) ?? canvasMidY;
        const dx = bx - ax;
        const dy = by - ay;
        const overlapX = idealMinSepX - Math.abs(dx);
        const overlapY = idealMinSepY - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          // Push primarily along Y inside the same subcolumn to preserve crisp stage column alignment
          const dirY = dy === 0 ? (i < j ? 1 : -1) : Math.sign(dy);
          const pushY = overlapY * 0.55;
          forceY.set(idA, (forceY.get(idA) ?? 0) - dirY * pushY);
          forceY.set(idB, (forceY.get(idB) ?? 0) + dirY * pushY);
        }
      }
    }

    // Integrate damped displacements
    for (const id of memberIds) {
      const nextYVal = (yCenter.get(id) ?? canvasMidY) + (forceY.get(id) ?? 0) * cooling;
      const ax = anchorX.get(id) ?? 0;
      const rawNextX = (xCenter.get(id) ?? ax) + (forceX.get(id) ?? 0) * cooling;
      // Keep X strictly within ±8px of the stage subcolumn anchor so stage rails remain razor-aligned
      const clampedNextX = Math.max(ax - 8, Math.min(ax + 8, rawNextX));
      yCenter.set(id, nextYVal);
      xCenter.set(id, clampedNextX);
    }

    // 4d. Strict Intra-Subcolumn Ordering & Non-Overlap Enforcement
    for (const rank of sortedRanks) {
      const buckets = rankSubCols.get(rank)!;
      for (const bucket of buckets) {
        for (let i = 1; i < bucket.length; i++) {
          const prevId = bucket[i - 1];
          const currId = bucket[i];
          const prevVal = yCenter.get(prevId) ?? canvasMidY;
          const currVal = yCenter.get(currId) ?? canvasMidY;
          if (currVal - prevVal < effectivePitch) {
            const mid = (prevVal + currVal) / 2;
            yCenter.set(prevId, mid - effectivePitch / 2);
            yCenter.set(currId, mid + effectivePitch / 2);
          }
        }
        for (let i = bucket.length - 2; i >= 0; i--) {
          const currId = bucket[i];
          const nextId = bucket[i + 1];
          const currVal = yCenter.get(currId) ?? canvasMidY;
          const nextVal = yCenter.get(nextId) ?? canvasMidY;
          if (nextVal - currVal < effectivePitch) {
            yCenter.set(currId, nextVal - effectivePitch);
          }
        }
      }
    }
  }

  // Final deterministic subcolumn X snapping so stage columns look architecturally crisp
  for (const id of memberIds) {
    const ax = anchorX.get(id);
    if (ax !== undefined) {
      xCenter.set(id, ax);
    }
  }

  // Normalize canvas margins so top-most node sits at `paddingY` and left-most at `paddingX`
  const minLeftX = Math.min(...memberIds.map((id) => (xCenter.get(id) ?? paddingX) - nodeWidth / 2));
  const minTopY = Math.min(...memberIds.map((id) => (yCenter.get(id) ?? paddingY) - nodeHeight / 2));
  const shiftX = paddingX - minLeftX;
  const shiftY = paddingY - minTopY;

  const nodes: NodeBox[] = [];
  const positions: Record<string, Point> = {};

  for (const rank of sortedRanks) {
    const buckets = rankSubCols.get(rank)!;
    for (const bucket of buckets) {
      for (const id of bucket) {
        const x = Math.round((xCenter.get(id) ?? paddingX) - nodeWidth / 2 + shiftX);
        const y = Math.round((yCenter.get(id) ?? canvasMidY) - nodeHeight / 2 + shiftY);
        positions[id] = { x, y };
        nodes.push({
          id,
          x,
          y,
          width: nodeWidth,
          height: nodeHeight,
          rank: ranks.get(id) ?? rank,
        });
      }
    }
  }

  // Verify AABB overlap count & compute mean Euclidean port-to-port link distance
  let overlapCount = 0;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const hitX = a.x < b.x + b.width && a.x + a.width > b.x;
      const hitY = a.y < b.y + b.height && a.y + a.height > b.y;
      if (hitX && hitY) overlapCount += 1;
    }
  }

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  let totalEdgeDist = 0;
  let countedEdges = 0;
  for (const e of edgeList) {
    const fromBox = nodeMap.get(e.from);
    const toBox = nodeMap.get(e.to);
    if (!fromBox || !toBox) continue;
    const dx = toBox.x - (fromBox.x + fromBox.width);
    const dy = toBox.y + toBox.height / 2 - (fromBox.y + fromBox.height / 2);
    totalEdgeDist += Math.hypot(dx, dy);
    countedEdges += 1;
  }
  const avgEdgeDistance = countedEdges > 0 ? Math.round(totalEdgeDist / countedEdges) : 0;

  const crossingsAfter = countEdgeCrossings(nodes, edgeList);
  const width = Math.max(640, ...nodes.map((n) => n.x + n.width + paddingX));
  const height = Math.max(260, ...nodes.map((n) => n.y + n.height + paddingY + 28));

  return {
    nodes,
    positions,
    width,
    height,
    crossingsBefore,
    crossingsAfter,
    avgEdgeDistance,
    overlapCount,
    tiledRanks,
    rankGaps,
  };
}

/**
 * Generates an obstacle-aware cubic Bezier SVG path. Whenever an edge's horizontal corridor
 * crosses an intermediate node card (either in skipped ranks or in an auto-tiled sibling subcolumn),
 * smoothly bows the curve around the nearest outer boundary so wires never collide with cards.
 */
export function buildSmartEdgePath(
  from: NodeBox,
  to: NodeBox,
  allNodes: NodeBox[],
): { path: string; midpoint: Point } {
  const startX = from.x + from.width;
  const startY = from.y + from.height / 2;
  const endX = to.x;
  const endY = to.y + to.height / 2;

  const minX = Math.min(startX, endX);
  const maxX = Math.max(startX, endX);
  const obstacles = allNodes.filter(
    (box) =>
      box.id !== from.id &&
      box.id !== to.id &&
      box.x + box.width > minX + 10 &&
      box.x < maxX - 10,
  );

  if (obstacles.length === 0) {
    return buildEdgePath(from, to);
  }

  // Check if the straight/cubic corridor between start and end intersects any intermediate node box
  const hitsObstacle = obstacles.some((box) => {
    const t = Math.max(0, Math.min(1, (box.x + box.width / 2 - startX) / Math.max(1, endX - startX)));
    const lineY = startY + (endY - startY) * t;
    return lineY >= box.y - 10 && lineY <= box.y + box.height + 10;
  });

  if (!hitsObstacle) {
    return buildEdgePath(from, to);
  }

  // Check if there is a clean horizontal corridor between stacked obstacles close to avgEndY
  const sortedObs = [...obstacles].sort((a, b) => a.y - b.y);
  const avgEndY = (startY + endY) / 2;
  let bestCorridorY: number | null = null;
  let bestCorridorDist = Infinity;

  for (let i = 0; i < sortedObs.length - 1; i++) {
    const gapTop = sortedObs[i].y + sortedObs[i].height;
    const gapBottom = sortedObs[i + 1].y;
    if (gapBottom - gapTop >= 20) {
      const gapMid = (gapTop + gapBottom) / 2;
      const dist = Math.abs(gapMid - avgEndY);
      if (dist < bestCorridorDist) {
        bestCorridorDist = dist;
        bestCorridorY = gapMid;
      }
    }
  }

  const minObstacleTop = sortedObs[0].y;
  const maxObstacleBottom = Math.max(...sortedObs.map((b) => b.y + b.height));
  const hasTopHeadroom = minObstacleTop >= 76;
  const clearance = 24;
  const outerAboveY = minObstacleTop - clearance;
  const outerBelowY = maxObstacleBottom + clearance;

  let targetMidY: number;
  if (bestCorridorY !== null && bestCorridorDist <= Math.min(
    hasTopHeadroom ? Math.abs(outerAboveY - avgEndY) : Infinity,
    Math.abs(outerBelowY - avgEndY),
  )) {
    targetMidY = bestCorridorY;
  } else {
    const routeAbove =
      hasTopHeadroom &&
      Math.abs(avgEndY - minObstacleTop) <= Math.abs(maxObstacleBottom - avgEndY);
    targetMidY = routeAbove ? outerAboveY : outerBelowY;
  }

  // Solve 0.25 * avgEndY + 0.75 * ctrlY = targetMidY so the curve apex at t=0.5 clears cards cleanly
  const ctrlY = Math.round((targetMidY - 0.25 * avgEndY) / 0.75);

  const ctrlX1 = startX + (endX - startX) * 0.28;
  const ctrlX2 = startX + (endX - startX) * 0.72;
  const path = `M ${startX} ${startY} C ${ctrlX1} ${ctrlY}, ${ctrlX2} ${ctrlY}, ${endX} ${endY}`;

  // Cubic Bezier midpoint at t = 0.5
  const midX = 0.125 * startX + 0.375 * ctrlX1 + 0.375 * ctrlX2 + 0.125 * endX;
  const midY = 0.125 * startY + 0.375 * ctrlY + 0.375 * ctrlY + 0.125 * endY;

  return {
    path,
    midpoint: { x: midX, y: midY },
  };
}

