import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  Activity,
  AlertCircle,
  Camera,
  Cpu,
  CheckCircle2,
  ChevronDown,
  Clock,
  Code2,
  Download,
  FileCode2,
  Folder,
  FolderGit2,
  GitBranch,
  History,
  Layers,
  List,
  Maximize2,
  Menu,
  MessageSquare,
  Minus,
  Network,
  PauseCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MODEL_OPTIONS } from '../data/seedData';
import type { EventLogItem, TeamMember, TeamProject } from '../types/superagent';
import {
  buildReworkArcPath,
  buildSmartEdgePath,
  classifyEdgeDeliveryFlow,
  computeFitZoom,
  computeForceLayeredLayout,
  computeStageColumns,
  computeWorkflowLayout,
  estimateEdgeResourceConsumption,
  getDependencyLineage,
  getMemberInputs,
  wouldCreateCycle,
  type EdgeFlowInfo,
  type EdgeResourceEstimate,
  type Point,
  type TopologyViewMode,
  type WorkflowRelation,
} from '../utils/workflow';
import {
  buildTopologySnapshotSvg,
  renderSvgToCanvas,
  type SnapshotEdgeInput,
} from '../utils/topologySnapshot';
import {
  appendTopologyMemorySample,
  buildGlobalPerformanceSnapshot,
  buildInitialTopologyMemorySeries,
  computeTopologyMemoryMetrics,
  type GlobalPerformancePoint,
  type TopologyMemoryPoint,
} from '../utils/analytics';
import { getTeamCompletionCounts } from '../utils/filters';
import { MemberStatusText } from './StatusLabel';

type BottomDrawerMode = null | 'room' | 'context' | 'delivery' | 'events';

interface DragWireState {
  fromId: string;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  hoverTargetId: string | null;
}

interface TeamCollaborationStageProps {
  team: TeamProject;
  teams: TeamProject[];
  selectedMember: TeamMember;
  memberModalOpen: boolean;
  activeDrawer: BottomDrawerMode;
  settingsMenuSlot?: ReactNode;
  onChangeDrawer: (mode: BottomDrawerMode) => void;
  onSelectMemberNode: (memberId: string) => void;
  onQuickAddAfter: (sourceMember: TeamMember) => void;
  onConnectDependency: (fromId: string, toId: string) => void;
  onDisconnectDependency: (fromId: string, toId: string) => void;
  onForceResetMemberContext: (teamId: string, memberId: string) => void;
  onPauseMemberBranch: (teamId: string, memberId: string) => void;
  onOpenWorkflowEditor: () => void;
  onOpenMobileSidebar: () => void;
  onNewTask: () => void;
  onPreviewFile: (path: string) => void;
  onRetrySourceDelivery: (teamId: string) => void;
}

interface GlobalPerfTooltipProps {
  active?: boolean;
  payload?: { payload?: GlobalPerformancePoint }[];
}

function GlobalPerfTooltip({ active, payload }: GlobalPerfTooltipProps) {
  const pt = payload?.[0]?.payload;
  if (!active || !pt) return null;
  return (
    <div className="rounded-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-md px-2.5 py-1.5 text-[11px] space-y-0.5 whitespace-nowrap">
      <div className="font-semibold text-slate-900 dark:text-slate-100">{pt.slot}</div>
      <div className="text-blue-600 dark:text-blue-400 numeric-text">
        平均响应：{pt.avgResponseMs}ms
      </div>
      <div className="text-emerald-600 dark:text-emerald-400 numeric-text">
        资源利用率：{pt.utilizationPercent}%
      </div>
    </div>
  );
}

interface MemoryMonitorTooltipProps {
  active?: boolean;
  payload?: { payload?: TopologyMemoryPoint }[];
}

function MemoryMonitorTooltip({ active, payload }: MemoryMonitorTooltipProps) {
  const pt = payload?.[0]?.payload;
  if (!active || !pt) return null;
  return (
    <div className="rounded-lg bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 shadow-md px-2.5 py-1.5 text-[11px] space-y-0.5 whitespace-nowrap">
      <div className="font-semibold text-slate-900 dark:text-slate-100">{pt.eventNote}</div>
      <div className="text-emerald-600 dark:text-emerald-400 numeric-text">
        内存占用：{pt.memoryMb} MB
      </div>
      <div className="text-slate-600 dark:text-slate-300 numeric-text">
        上下文：{pt.totalContextK}K · {pt.nodeCount} 个节点
      </div>
    </div>
  );
}

function getNodeStatusVisuals(status: TeamMember['status']): {
  glowClass: string;
  frameClass: string;
} {
  switch (status) {
    case 'running':
    case 'reviewing':
      return {
        glowClass: 'node-glow-working',
        frameClass: 'p-[2px] studio-rainbow-border',
      };
    case 'completed':
      return {
        glowClass: 'node-glow-completed',
        frameClass:
          'p-[1px] bg-emerald-200/85 dark:bg-emerald-800/70 hover:bg-emerald-300/90 dark:hover:bg-emerald-700/80',
      };
    case 'rework':
      return {
        glowClass: 'node-glow-rework',
        frameClass:
          'p-[1px] bg-amber-300/85 dark:bg-amber-700/75 hover:bg-amber-400/90 dark:hover:bg-amber-600/85',
      };
    case 'blocked':
      return {
        glowClass: 'node-glow-blocked',
        frameClass:
          'p-[1px] bg-red-300/85 dark:bg-red-800/80 hover:bg-red-400/90 dark:hover:bg-red-700/85',
      };
    case 'waiting':
      return {
        glowClass: 'node-glow-waiting',
        frameClass:
          'p-[1px] bg-slate-200/95 dark:bg-slate-700/85 hover:bg-indigo-300/80 dark:hover:bg-indigo-600/70',
      };
    default:
      return {
        glowClass: 'node-glow-idle',
        frameClass:
          'p-[1px] bg-slate-200/90 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700',
      };
  }
}

function MemberRoleIcon({ role }: { role: TeamMember['responsibility'] }) {
  if (role === 'commander') {
    return (
      <span className="w-6 h-6 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 inline-flex items-center justify-center shrink-0">
        <List className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    );
  }
  if (role === 'planner') {
    return (
      <span className="w-6 h-6 rounded-lg bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-900 inline-flex items-center justify-center shrink-0">
        <Network className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    );
  }
  if (role === 'reviewer') {
    return (
      <span className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-400 border border-blue-200/70 dark:border-blue-900 inline-flex items-center justify-center shrink-0">
        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-slate-700 inline-flex items-center justify-center shrink-0">
      <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
    </span>
  );
}

function eventDotColor(category: EventLogItem['category']): string {
  switch (category) {
    case 'review':
      return 'bg-amber-500';
    case 'delivery':
      return 'bg-emerald-500';
    case 'handoff':
    case 'dispatch':
      return 'bg-blue-500';
    case 'recovery':
      return 'bg-violet-500';
    default:
      return 'bg-slate-400 dark:bg-slate-500';
  }
}

export function TeamCollaborationStage({
  team,
  teams,
  selectedMember,
  memberModalOpen,
  activeDrawer,
  settingsMenuSlot,
  onChangeDrawer,
  onSelectMemberNode,
  onQuickAddAfter,
  onConnectDependency,
  onDisconnectDependency,
  onForceResetMemberContext,
  onPauseMemberBranch,
  onOpenWorkflowEditor,
  onOpenMobileSidebar,
  onNewTask,
  onPreviewFile,
  onRetrySourceDelivery,
}: TeamCollaborationStageProps) {
  const [viewMode, setViewMode] = useState<TopologyViewMode>('logic');
  const [relation, setRelation] = useState<WorkflowRelation>('delivery');
  const [zoom, setZoom] = useState(0.92);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    memberId: string;
    x: number;
    y: number;
  } | null>(null);
  const [dragWire, setDragWire] = useState<DragWireState | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [showAllEvents, setShowAllEvents] = useState(false);
  const [expandedEventIds, setExpandedEventIds] = useState<Record<string, boolean>>({});
  const [perfPopoverOpen, setPerfPopoverOpen] = useState(false);
  const [memoryHistory, setMemoryHistory] = useState<TopologyMemoryPoint[]>(() =>
    buildInitialTopologyMemorySeries(team),
  );
  const [arrangedPositions, setArrangedPositions] = useState<Record<string, Point> | undefined>(
    undefined,
  );
  const [arrangeNotice, setArrangeNotice] = useState<string | null>(null);
  const [snapshotModal, setSnapshotModal] = useState<{
    svgMarkup: string;
    width: number;
    height: number;
    pngDataUrl: string | null;
    rendering: boolean;
    error: string | null;
  } | null>(null);

  const viewportRef = useRef<HTMLDivElement>(null);
  const canvasInnerRef = useRef<HTMLDivElement>(null);
  const snapshotCanvasRef = useRef<HTMLCanvasElement>(null);
  const perfMenuRef = useRef<HTMLDivElement>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const lastTeamIdRef = useRef<string>(team.id);
  const panOriginRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number } | null>(
    null,
  );
  const dragWireRef = useRef<DragWireState | null>(null);
  dragWireRef.current = dragWire;

  const completion = getTeamCompletionCounts(team);

  const avgContextPercent = useMemo(() => {
    if (team.members.length === 0) return 0;
    const sum = team.members.reduce((acc, m) => acc + Math.max(0, m.contextPercent), 0);
    return Math.round(sum / team.members.length);
  }, [team.members]);

  const currentMemory = useMemo(() => computeTopologyMemoryMetrics(team), [team]);

  // Live memory & context tracking across team switches and node additions/removals
  useEffect(() => {
    if (lastTeamIdRef.current !== team.id) {
      lastTeamIdRef.current = team.id;
      setMemoryHistory(buildInitialTopologyMemorySeries(team));
      return;
    }
    setMemoryHistory((prev) => appendTopologyMemorySample(prev, team));
  }, [team]);

  // Dismiss Global Performance popover on outside click or Escape
  useEffect(() => {
    if (!perfPopoverOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (perfMenuRef.current && !perfMenuRef.current.contains(event.target as Node)) {
        setPerfPopoverOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPerfPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [perfPopoverOpen]);

  // Dismiss executing-node right-click context menu on outside click, Escape, scroll, or resize
  useEffect(() => {
    if (!contextMenu) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(event.target as Node)) {
        setContextMenu(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setContextMenu(null);
      }
    };
    const handleDismiss = () => setContextMenu(null);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleDismiss);
    const vp = viewportRef.current;
    vp?.addEventListener('scroll', handleDismiss, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleDismiss);
      vp?.removeEventListener('scroll', handleDismiss);
    };
  }, [contextMenu]);

  useEffect(() => {
    setContextMenu(null);
  }, [team.id]);

  const globalPerf = useMemo(() => buildGlobalPerformanceSnapshot(teams), [teams]);
  const utilRingData = useMemo(
    () => [
      { name: '已占用', value: Math.max(1, globalPerf.totalResourceUtilization) },
      { name: '余量', value: Math.max(0, 100 - globalPerf.totalResourceUtilization) },
    ],
    [globalPerf.totalResourceUtilization],
  );
  const utilAccentColor =
    globalPerf.totalResourceUtilization >= 80
      ? '#f59e0b'
      : globalPerf.totalResourceUtilization >= 50
        ? '#2563eb'
        : '#10b981';

  useEffect(() => {
    setShowAllEvents(false);
    setExpandedEventIds({});
  }, [team.id, activeDrawer]);

  useEffect(() => {
    if (!activeDrawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onChangeDrawer(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [activeDrawer, onChangeDrawer]);

  const membersById = useMemo(
    () => new Map(team.members.map((m) => [m.id, m])),
    [team.members],
  );

  const effectiveRelation: WorkflowRelation = viewMode === 'flow' ? 'delivery' : relation;

  const topologySignature = useMemo(
    () =>
      team.members
        .map((m) => `${m.id}:${m.dependencies.join(',')}:${m.parentId ?? ''}`)
        .join('|'),
    [team.members],
  );

  // Reset custom arranged coordinates whenever the team or dependency structure changes
  useEffect(() => {
    setArrangedPositions(undefined);
  }, [team.id, effectiveRelation, topologySignature]);

  useEffect(() => {
    if (!arrangeNotice) return;
    const timer = window.setTimeout(() => setArrangeNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [arrangeNotice]);

  useEffect(() => {
    if (!snapshotModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSnapshotModal(null);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [snapshotModal]);

  // Adaptive density so 4-5+ parallel nodes or 5+ stages remain crisp, compact, and legible
  const isDenseLayout = useMemo(() => {
    if (team.members.length >= 7) return true;
    const probe = computeWorkflowLayout(team.members, effectiveRelation);
    const rankCounts = new Map<number, number>();
    for (const n of probe.nodes) {
      rankCounts.set(n.rank, (rankCounts.get(n.rank) ?? 0) + 1);
    }
    const maxPerRank = Math.max(0, ...rankCounts.values());
    return maxPerRank >= 3 || rankCounts.size >= 5;
  }, [team.members, effectiveRelation]);

  const [modelRowHeight, setModelRowHeight] = useState(14);
  const memberIds = JSON.stringify(team.members.map(member => member.id));
  useLayoutEffect(() => {
    const rows = Array.from(canvasInnerRef.current?.querySelectorAll<HTMLElement>('[data-testid="node-model-row"]') ?? []);
    const measure = () => setModelRowHeight(Math.max(14, ...rows.map(row => row.offsetHeight)));
    measure();
    const observer = new ResizeObserver(measure);
    rows.forEach(row => observer.observe(row));
    return () => observer.disconnect();
  }, [team.id, memberIds]);

  const TOPOLOGY_LAYOUT_OPTS = useMemo(
    () =>
      isDenseLayout
        ? {
            nodeWidth: 214,
            nodeHeight: 132 + 6 + modelRowHeight,
            colGap: 72,
            rowGap: 18,
            paddingX: 40,
            paddingY: 108,
          }
        : {
            nodeWidth: 222,
            nodeHeight: 146 + 6 + modelRowHeight,
            colGap: 80,
            rowGap: 28,
            paddingX: 44,
            paddingY: 112,
          },
    [isDenseLayout, modelRowHeight],
  );

  // Automatically engage Force-Directed Graph layout optimization when team grows to 4-5+ members
  const autoForceEnabled = team.members.length >= 4;

  const {
    nodes,
    nodeById,
    edges,
    reworkPaths,
    stageColumns,
    incomingCount,
    outgoingCount,
    deliveredEdgesCount,
    width,
    height,
    forceMetrics,
  } = useMemo(() => {
    const forceResult =
      autoForceEnabled || Boolean(arrangedPositions)
        ? computeForceLayeredLayout(
            team.members,
            effectiveRelation,
            TOPOLOGY_LAYOUT_OPTS,
          )
        : null;

    const layout = arrangedPositions
      ? computeWorkflowLayout(
          team.members,
          effectiveRelation,
          arrangedPositions,
          TOPOLOGY_LAYOUT_OPTS,
        )
      : forceResult
        ? {
            nodes: forceResult.nodes,
            width: forceResult.width,
            height: forceResult.height,
          }
        : computeWorkflowLayout(
            team.members,
            effectiveRelation,
            undefined,
            TOPOLOGY_LAYOUT_OPTS,
          );

    const byId = new Map(layout.nodes.map((n) => [n.id, n]));
    const reworkTargets = new Set(team.reworkArcs.map((arc) => arc.toId));
    const computedEdges: {
      id: string;
      from: string;
      to: string;
      fromRank: number;
      toRank: number;
      startX: number;
      startY: number;
      endX: number;
      endY: number;
      path: string;
      midpoint: { x: number; y: number };
      isRunning: boolean;
      isCompleted: boolean;
      flow: EdgeFlowInfo;
      resource: EdgeResourceEstimate;
    }[] = [];

    const inCount = new Map<string, number>();
    const outCount = new Map<string, number>();

    for (const member of team.members) {
      const inputs = getMemberInputs(member, effectiveRelation);
      for (const fromId of inputs) {
        const fromBox = byId.get(fromId);
        const toBox = byId.get(member.id);
        if (!fromBox || !toBox) continue;
        const { path, midpoint } = buildSmartEdgePath(fromBox, toBox, layout.nodes);
        const fromMember = membersById.get(fromId);
        const isRunning =
          member.status === 'running' ||
          member.status === 'reviewing' ||
          fromMember?.status === 'running';
        const isCompleted =
          fromMember?.status === 'completed' && member.status === 'completed';
        const hasReworkOnEdge =
          reworkTargets.has(fromId) && fromMember?.status === 'rework';
        const flow = classifyEdgeDeliveryFlow(fromMember, member, hasReworkOnEdge);
        const resource = estimateEdgeResourceConsumption(fromMember, member, flow.state);

        computedEdges.push({
          id: `${fromId}->${member.id}`,
          from: fromId,
          to: member.id,
          fromRank: fromBox.rank,
          toRank: toBox.rank,
          startX: fromBox.x + fromBox.width,
          startY: fromBox.y + fromBox.height / 2,
          endX: toBox.x,
          endY: toBox.y + toBox.height / 2,
          path,
          midpoint,
          isRunning,
          isCompleted,
          flow,
          resource,
        });
        inCount.set(member.id, (inCount.get(member.id) ?? 0) + 1);
        outCount.set(fromId, (outCount.get(fromId) ?? 0) + 1);
      }
    }

    const computedRework =
      effectiveRelation === 'delivery'
        ? team.reworkArcs
            .map((arc) => {
              const fromBox = byId.get(arc.fromId);
              const toBox = byId.get(arc.toId);
              if (!fromBox || !toBox) return null;
              const { path, midpoint } = buildReworkArcPath(fromBox, toBox, layout.nodes);
              return { ...arc, path, midpoint };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null)
        : [];

    const columns = computeStageColumns(layout.nodes, team.members);
    const deliveredCount = computedEdges.filter((e) => e.flow.state === 'delivered').length;

    return {
      nodes: layout.nodes,
      nodeById: byId,
      edges: computedEdges,
      reworkPaths: computedRework,
      stageColumns: columns,
      incomingCount: inCount,
      outgoingCount: outCount,
      deliveredEdgesCount: deliveredCount,
      width: layout.width,
      height: Math.max(layout.height, 340),
      forceMetrics: {
        active: Boolean(forceResult),
        avgEdgeDistance: forceResult?.avgEdgeDistance ?? 0,
        overlapCount: forceResult?.overlapCount ?? 0,
        tiledRanks: forceResult?.tiledRanks ?? [],
      },
    };
  }, [
    team.members,
    team.reworkArcs,
    effectiveRelation,
    arrangedPositions,
    autoForceEnabled,
    TOPOLOGY_LAYOUT_OPTS,
    membersById,
  ]);

  const canConnectTarget = useCallback(
    (fromId: string, toId: string): boolean => {
      if (fromId === toId) return false;
      const target = membersById.get(toId);
      if (!target || target.responsibility === 'commander') return false;
      const existing = getMemberInputs(target, 'delivery');
      if (existing.includes(fromId)) return false;
      return !wouldCreateCycle(team.members, fromId, toId);
    },
    [membersById, team.members],
  );

  // Convert client pointer coordinates to unscaled topology SVG space
  const clientToCanvasPoint = useCallback(
    (clientX: number, clientY: number) => {
      const inner = canvasInnerRef.current;
      if (!inner) return { x: 0, y: 0 };
      const rect = inner.getBoundingClientRect();
      return {
        x: (clientX - rect.left) / zoom,
        y: (clientY - rect.top) / zoom,
      };
    },
    [zoom],
  );

  // Start dragging a new dependency wire from a node's output port
  const handleStartWireDrag = (
    e: ReactPointerEvent<HTMLButtonElement>,
    fromId: string,
  ) => {
    if (e.button !== 0 || team.kind !== 'team') return;
    e.stopPropagation();
    e.preventDefault();
    if (relation !== 'delivery') {
      setRelation('delivery');
    }
    const fromBox = nodeById.get(fromId);
    if (!fromBox) return;
    const startX = fromBox.x + fromBox.width;
    const startY = fromBox.y + fromBox.height / 2;
    const pt = clientToCanvasPoint(e.clientX, e.clientY);
    setDragWire({
      fromId,
      startX,
      startY,
      currentX: pt.x,
      currentY: pt.y,
      hoverTargetId: null,
    });
  };

  // Global pointer tracking for drag-to-connect wire
  useEffect(() => {
    if (!dragWire) return;

    const findTargetNodeAt = (cx: number, cy: number, fromId: string): string | null => {
      for (const box of nodes) {
        if (box.id === fromId) continue;
        // Generous hit area covering the entire target node card + left input port
        if (
          cx >= box.x - 16 &&
          cx <= box.x + box.width + 6 &&
          cy >= box.y - 8 &&
          cy <= box.y + box.height + 8
        ) {
          if (canConnectTarget(fromId, box.id)) {
            return box.id;
          }
        }
      }
      return null;
    };

    const handlePointerMove = (e: PointerEvent) => {
      const curr = dragWireRef.current;
      if (!curr) return;
      const pt = clientToCanvasPoint(e.clientX, e.clientY);
      const hitId = findTargetNodeAt(pt.x, pt.y, curr.fromId);
      setDragWire({
        ...curr,
        currentX: pt.x,
        currentY: pt.y,
        hoverTargetId: hitId,
      });
    };

    const handlePointerUp = (e: PointerEvent) => {
      const curr = dragWireRef.current;
      if (curr) {
        const pt = clientToCanvasPoint(e.clientX, e.clientY);
        const hitId = curr.hoverTargetId ?? findTargetNodeAt(pt.x, pt.y, curr.fromId);
        if (hitId) {
          onConnectDependency(curr.fromId, hitId);
        }
      }
      setDragWire(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDragWire(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [dragWire !== null, nodes, canConnectTarget, clientToCanvasPoint, onConnectDependency]);

  // Fit topology cleanly into viewport while preserving comfortable card legibility (floor 0.72)
  const handleFitCanvas = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const nextZoom = computeFitZoom(width, height, vp.clientWidth, vp.clientHeight, 0.72, 1.0);
    setZoom(nextZoom);
    vp.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
  }, [width, height]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const fitNow = () => {
      const nextZoom = computeFitZoom(width, height, vp.clientWidth, vp.clientHeight, 0.72, 1.0);
      setZoom(nextZoom);
    };
    fitNow();
    const observer = new ResizeObserver(() => {
      fitNow();
    });
    observer.observe(vp);
    return () => observer.disconnect();
  }, [team.id, relation, width, height]);

  // Focus lineage: hovering a node or having a node open in the right modal highlights its full dependency chain
  const focusNodeId = dragWire
    ? dragWire.fromId
    : hoveredNodeId ?? (memberModalOpen ? selectedMember.id : null);
  const lineage = useMemo(
    () => getDependencyLineage(team.members, focusNodeId, effectiveRelation),
    [team.members, focusNodeId, effectiveRelation],
  );

  // Drag-to-pan on empty canvas space
  const handleCanvasMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || dragWire) return;
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('[data-node-card="true"]')) return;
    const vp = viewportRef.current;
    if (!vp) return;
    setIsPanning(true);
    panOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      scrollLeft: vp.scrollLeft,
      scrollTop: vp.scrollTop,
    };
  };

  useEffect(() => {
    if (!isPanning) return;
    const handleMouseMove = (e: MouseEvent) => {
      const origin = panOriginRef.current;
      const vp = viewportRef.current;
      if (!origin || !vp) return;
      vp.scrollLeft = origin.scrollLeft - (e.clientX - origin.x);
      vp.scrollTop = origin.scrollTop - (e.clientY - origin.y);
    };
    const handleMouseUp = () => {
      setIsPanning(false);
      panOriginRef.current = null;
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isPanning]);

  const toggleDrawer = (mode: Exclude<BottomDrawerMode, null>) => {
    onChangeDrawer(activeDrawer === mode ? null : mode);
  };

  // Force-directed hierarchical auto-arrange ("智能整理")
  const handleSmartArrange = () => {
    const result = computeForceLayeredLayout(
      team.members,
      effectiveRelation,
      TOPOLOGY_LAYOUT_OPTS,
    );
    setArrangedPositions(result.positions);
    const vp = viewportRef.current;
    if (vp) {
      const nextZoom = computeFitZoom(
        result.width,
        Math.max(result.height, 340),
        vp.clientWidth,
        vp.clientHeight,
        0.72,
        1.0,
      );
      setZoom(nextZoom);
      vp.scrollTo({ left: 0, top: 0, behavior: 'smooth' });
    }
    const tileSummary =
      result.tiledRanks.length > 0 ? '自动平铺 · ' : '';
    setArrangeNotice(
      `已完成力导向布局（${tileSummary}${result.nodes.length} 节点 · 均距 ${result.avgEdgeDistance}px · ${result.overlapCount} 重叠）`,
    );
  };

  // Export current SVG vector topology snapshot and rasterize onto HTML5 Canvas ("画布快照")
  const handleOpenSnapshot = () => {
    const isDark = document.documentElement.classList.contains('dark');
    const snapshotEdges: SnapshotEdgeInput[] = edges.map((edge) => {
      let stopStart = '#cbd5e1';
      let stopMid: string | null = null;
      let stopEnd = '#94a3b8';
      let arrowColor = '#94a3b8';
      let dashed = true;
      let strokeWidth = 1.6;

      if (viewMode === 'flow') {
        if (edge.flow.state === 'delivered') {
          stopStart = '#10b981';
          stopMid = '#14b8a6';
          stopEnd = '#0d9488';
          arrowColor = '#0d9488';
          dashed = false;
          strokeWidth = 2.25;
        } else if (edge.flow.state === 'transferring') {
          stopStart = '#2563eb';
          stopMid = '#06b6d4';
          stopEnd = '#6366f1';
          arrowColor = '#6366f1';
          dashed = false;
          strokeWidth = 2.4;
        } else if (edge.flow.state === 'rework') {
          stopStart = '#f59e0b';
          stopEnd = '#ea580c';
          arrowColor = '#ea580c';
          dashed = true;
          strokeWidth = 1.85;
        }
      } else if (edge.isRunning) {
        stopStart = '#2563eb';
        stopMid = '#0ea5e9';
        stopEnd = '#06b6d4';
        arrowColor = '#06b6d4';
        dashed = false;
        strokeWidth = 2.3;
      } else if (edge.isCompleted) {
        if (edge.fromRank === 0) {
          stopStart = '#475569';
          stopEnd = '#0ea5e9';
        } else if (edge.fromRank === 1) {
          stopStart = '#0ea5e9';
          stopEnd = '#6366f1';
        } else {
          stopStart = '#6366f1';
          stopEnd = '#0d9488';
        }
        arrowColor = '#0d9488';
        dashed = false;
        strokeWidth = 1.9;
      }

      return {
        id: edge.id,
        startX: edge.startX,
        startY: edge.startY,
        endX: edge.endX,
        endY: edge.endY,
        path: edge.path,
        midpoint: edge.midpoint,
        stopStart,
        stopMid,
        stopEnd,
        arrowColor,
        strokeWidth,
        dashed,
        flowLabel: viewMode === 'flow' ? edge.flow.label : undefined,
        flowState: viewMode === 'flow' ? edge.flow.state : undefined,
      };
    });

    const snapWidth = Math.max(760, Math.round(width));
    const snapHeight = Math.max(440, Math.round(height + 56));
    const svgMarkup = buildTopologySnapshotSvg({
      team,
      nodes,
      edges: snapshotEdges,
      reworkPaths: reworkPaths.map((arc) => ({
        id: arc.id,
        path: arc.path,
        midpoint: arc.midpoint,
        count: arc.count,
      })),
      stageColumns,
      viewMode,
      width,
      height,
      darkMode: isDark,
    });

    setSnapshotModal({
      svgMarkup,
      width: snapWidth,
      height: snapHeight,
      pngDataUrl: null,
      rendering: true,
      error: null,
    });
  };

  // Rasterize SVG vector snapshot onto HTML5 Canvas whenever the snapshot modal opens
  useEffect(() => {
    if (!snapshotModal || !snapshotModal.rendering) return;
    const canvas = snapshotCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;

    renderSvgToCanvas(
      snapshotModal.svgMarkup,
      canvas,
      snapshotModal.width,
      snapshotModal.height,
      2,
    )
      .then((pngDataUrl) => {
        if (cancelled) return;
        setSnapshotModal((curr) =>
          curr ? { ...curr, pngDataUrl, rendering: false, error: null } : null,
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setSnapshotModal((curr) =>
          curr
            ? {
                ...curr,
                rendering: false,
                error: err instanceof Error ? err.message : '快照渲染失败',
              }
            : null,
        );
      });

    return () => {
      cancelled = true;
    };
  }, [snapshotModal]);

  const handleDownloadSnapshotPng = () => {
    if (!snapshotModal?.pngDataUrl) return;
    const link = document.createElement('a');
    link.href = snapshotModal.pngDataUrl;
    link.download = `topology-${team.code}-${viewMode}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleDownloadSnapshotSvg = () => {
    if (!snapshotModal?.svgMarkup) return;
    const blob = new Blob([snapshotModal.svgMarkup], {
      type: 'image/svg+xml;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `topology-${team.code}-${viewMode}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const passedChecks = team.interfaceChecks.filter((c) => c.status === 'passed').length;
  const visibleEvents = showAllEvents ? team.events : team.events.slice(0, 3);
  const hiddenEventsCount = Math.max(0, team.events.length - 3);

  // Compute live drag preview SVG path (snapping to target input port when hovering a valid node)
  const dragPreviewPath = useMemo(() => {
    if (!dragWire) return null;
    let endX = dragWire.currentX;
    let endY = dragWire.currentY;
    if (dragWire.hoverTargetId) {
      const targetBox = nodeById.get(dragWire.hoverTargetId);
      if (targetBox) {
        endX = targetBox.x;
        endY = targetBox.y + targetBox.height / 2;
      }
    }
    const dx = Math.max(40, Math.abs(endX - dragWire.startX) * 0.45);
    return `M ${dragWire.startX} ${dragWire.startY} C ${dragWire.startX + dx} ${dragWire.startY}, ${endX - dx} ${endY}, ${endX} ${endY}`;
  }, [dragWire, nodeById]);

  return (
    <section
      aria-label="团队协作节点式拓扑网络"
      className="flex-1 min-w-0 h-full bg-white dark:bg-slate-950 flex flex-col relative"
    >
      {/* Clean Single-Row Header */}
      <div className="h-12 px-3.5 sm:px-5 border-b border-slate-200/90 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            aria-label="打开项目侧栏"
            className="lg:hidden p-1.5 -ml-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <Menu className="w-4 h-4" />
          </button>

          <h1 className="text-sm font-semibold text-slate-950 dark:text-white whitespace-nowrap shrink-0">
            团队协作
          </h1>

          {/* Primary Topology View Mode Switch: 依赖逻辑视图 vs 交付流视图 */}
          <div
            role="tablist"
            aria-label="切换拓扑网络视图"
            data-testid="topology-view-switch"
            className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200/70 dark:border-slate-700/70 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'logic'}
              onClick={() => setViewMode('logic')}
              className={`h-6 px-2.5 rounded-md text-[11px] font-medium transition-all whitespace-nowrap ${
                viewMode === 'logic'
                  ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              依赖逻辑视图
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'flow'}
              onClick={() => setViewMode('flow')}
              className={`h-6 px-2.5 rounded-md text-[11px] font-medium transition-all whitespace-nowrap ${
                viewMode === 'flow'
                  ? 'bg-white dark:bg-slate-950 text-emerald-700 dark:text-emerald-400 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              交付流视图
            </button>
          </div>

          <span aria-hidden="true" className="hidden xl:inline text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span className="hidden xl:inline text-xs leading-none text-slate-500 dark:text-slate-400 numeric-text whitespace-nowrap shrink-0">
            第 {team.currentReworkRound + 1} 轮 · {completion.done}/{completion.total} 已交付
          </span>

          {team.reworkArcs.length > 0 && (
            <>
              <span aria-hidden="true" className="hidden 2xl:inline text-slate-300 dark:text-slate-700">
                ·
              </span>
              <button
                type="button"
                onClick={() => onSelectMemberNode(team.reworkArcs[0].toId)}
                className="hidden 2xl:inline-flex items-center gap-1.5 text-xs leading-none font-medium text-amber-700 dark:text-amber-400 hover:underline whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="numeric-text">
                  退回 {team.reworkArcs[0].count} 次
                </span>
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Force-Directed Auto-Arrange Button ("智能整理") */}
          <button
            type="button"
            data-testid="smart-arrange-btn"
            onClick={handleSmartArrange}
            title="使用力导向层级算法自动重排节点，消除连线交叉"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs leading-none font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">智能整理</span>
          </button>

          {/* Canvas Snapshot Export Button ("画布快照") */}
          <button
            type="button"
            data-testid="canvas-snapshot-btn"
            onClick={handleOpenSnapshot}
            title="导出当前拓扑 SVG 矢量快照并一键保存为 PNG 图片"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs leading-none font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">画布快照</span>
          </button>

          {/* Quick Open Current Node Session Modal */}
          <button
            type="button"
            onClick={() => onSelectMemberNode(selectedMember.id)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs leading-none font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">成员会话</span>
          </button>

          {team.kind === 'team' && (
            <button
              type="button"
              onClick={onOpenWorkflowEditor}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs leading-none font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Network className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">编排</span>
            </button>
          )}

          {/* Global Performance & Live Memory Monitor Toolbar Button + Anchored Frosted Popover */}
          <div ref={perfMenuRef} className="relative shrink-0">
            <button
              type="button"
              data-testid="global-perf-trigger"
              onClick={() => setPerfPopoverOpen((v) => !v)}
              aria-expanded={perfPopoverOpen}
              aria-label="打开全局性能与内存监控面板"
              title="全局性能与内存占用实时监控"
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs leading-none font-medium border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                perfPopoverOpen
                  ? 'bg-blue-50/90 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400'
              }`}
            >
              <Activity
                className={`w-3.5 h-3.5 shrink-0 ${
                  perfPopoverOpen
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span className="hidden xl:inline">性能</span>
              <span className="text-[11px] leading-none text-slate-500 dark:text-slate-400 numeric-text hidden sm:inline">
                {currentMemory.memoryMb}MB
              </span>
              <ChevronDown
                className={`w-3 h-3 shrink-0 text-slate-400 transition-transform ${
                  perfPopoverOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            {perfPopoverOpen && (
              <aside
                aria-label="全局性能看板"
                data-testid="global-performance-panel"
                className="absolute right-0 mt-2 w-[348px] max-w-[calc(100vw-24px)] rounded-2xl bg-white/94 dark:bg-slate-900/94 backdrop-blur-xl border border-slate-200/85 dark:border-slate-700/85 shadow-[0_20px_48px_-14px_rgba(15,23,42,0.24)] dark:shadow-[0_20px_48px_-14px_rgba(0,0,0,0.72)] z-50 studio-pop-in origin-top-right overflow-hidden"
              >
                <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1.5 min-w-0">
                    <Activity
                      className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-xs leading-none font-semibold text-slate-950 dark:text-white whitespace-nowrap">
                      全局性能看板
                    </span>
                    <span
                      className={`text-[11px] leading-none font-medium whitespace-nowrap ${
                        globalPerf.efficiencyLabel === '需关注'
                          ? 'text-amber-700 dark:text-amber-400'
                          : globalPerf.efficiencyLabel === '负载适中'
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      · {globalPerf.efficiencyLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPerfPopoverOpen(false)}
                    aria-label="关闭全局性能看板"
                    className="h-6 w-6 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="p-3.5 space-y-3">
                  {/* Row 1: Average Response Trend + Total Resource Utilization */}
                  <div className="grid grid-cols-12 gap-3 items-center">
                    <div className="col-span-8 min-w-0 space-y-1">
                      <div className="flex items-baseline justify-between gap-1.5">
                        <span className="text-[11px] leading-none text-slate-500 dark:text-slate-400">
                          平均响应趋势
                        </span>
                        <span className="text-xs leading-none font-semibold text-blue-600 dark:text-blue-400 numeric-text">
                          {globalPerf.avgResponseMs}ms
                        </span>
                      </div>
                      <div className="h-[54px] w-full numeric-text" data-testid="global-perf-latency-chart">
                        <ResponsiveContainer width="100%" height={54}>
                          <AreaChart
                            data={globalPerf.trend}
                            margin={{ top: 4, right: 6, left: 6, bottom: 0 }}
                          >
                            <defs>
                              <linearGradient id="globalPerfLatencyFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#2563eb" stopOpacity={0.3} />
                                <stop offset="100%" stopColor="#06b6d4" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <XAxis
                              dataKey="slot"
                              ticks={['T-4', 'T-2', '当前']}
                              tickLine={false}
                              axisLine={false}
                              tick={{ fontSize: 10, fill: '#94a3b8', fontFamily: 'var(--font-ui)' }}
                              height={14}
                            />
                            <YAxis hide domain={['dataMin - 80', 'dataMax + 80']} />
                            <RechartsTooltip content={<GlobalPerfTooltip />} />
                            <Area
                              type="monotone"
                              dataKey="avgResponseMs"
                              stroke="#2563eb"
                              strokeWidth={1.8}
                              fill="url(#globalPerfLatencyFill)"
                              isAnimationActive={false}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="col-span-4 flex flex-col items-center justify-center pl-2 border-l border-slate-100 dark:border-slate-800">
                      <div
                        className="relative w-[54px] h-[54px] numeric-text"
                        data-testid="global-perf-util-chart"
                      >
                        <ResponsiveContainer width={54} height={54}>
                          <PieChart>
                            <Pie
                              data={utilRingData}
                              dataKey="value"
                              cx="50%"
                              cy="50%"
                              startAngle={90}
                              endAngle={-270}
                              innerRadius={18}
                              outerRadius={25}
                              strokeWidth={0}
                              isAnimationActive={false}
                            >
                              <Cell fill={utilAccentColor} />
                              <Cell fill="rgba(148, 163, 184, 0.22)" />
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                          <span className="text-[11px] leading-none font-semibold text-slate-900 dark:text-white numeric-text">
                            {globalPerf.totalResourceUtilization}%
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] leading-none text-slate-500 dark:text-slate-400 mt-1 whitespace-nowrap">
                        总资源利用
                      </span>
                    </div>
                  </div>

                  {/* Row 2: Live Memory Consumption Monitor (Reacts to Topology Node Add/Remove) */}
                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex items-center gap-1.5 min-w-0">
                        <Layers
                          className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="text-xs leading-none font-semibold text-slate-900 dark:text-slate-100">
                          内存占用实时监控
                        </span>
                      </div>
                      <span className="text-xs leading-none font-semibold text-emerald-700 dark:text-emerald-400 numeric-text shrink-0">
                        {currentMemory.memoryMb} MB · {currentMemory.totalContextK}K
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-none numeric-text">
                      当前拓扑 {currentMemory.nodeCount} 个节点 · 增删节点时实时追踪上下文消耗变化
                    </p>

                    <div
                      className="h-[76px] w-full pt-1 numeric-text"
                      data-testid="memory-monitor-chart"
                    >
                      <ResponsiveContainer width="100%" height={72}>
                        <AreaChart
                          data={memoryHistory}
                          margin={{ top: 4, right: 8, left: 8, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="topoMemoryAreaFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="0%" stopColor="#10b981" stopOpacity={0.34} />
                              <stop offset="100%" stopColor="#14b8a6" stopOpacity={0.03} />
                            </linearGradient>
                          </defs>
                          <XAxis
                            dataKey="label"
                            tickLine={false}
                            axisLine={false}
                            interval="preserveStartEnd"
                            tick={{ fontSize: 10, fill: '#94a3b8', fontFamily: 'var(--font-ui)' }}
                            height={15}
                          />
                          <YAxis hide domain={['dataMin - 30', 'dataMax + 30']} />
                          <RechartsTooltip content={<MemoryMonitorTooltip />} />
                          <Area
                            type="monotone"
                            dataKey="memoryMb"
                            stroke="#10b981"
                            strokeWidth={2}
                            fill="url(#topoMemoryAreaFill)"
                            isAnimationActive={false}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Compact Footer Telemetry Strip */}
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] leading-none text-slate-500 dark:text-slate-400 numeric-text">
                    <span>活跃任务 {globalPerf.activeTasksCount}/{globalPerf.totalTasksCount}</span>
                    <span>并发成员 {globalPerf.activeMembersCount}/{globalPerf.totalMembersCount}</span>
                  </div>
                </div>
              </aside>
            )}
          </div>

          {settingsMenuSlot}
        </div>
      </div>

      {/* Main Dedicated Node-Based SVG Topology Network Viewport */}
      <div className="flex-1 min-h-0 relative flex flex-col">
        {/* Live Wire-Dragging or Smart-Arrange Feedback Banner */}
        {(dragWire || arrangeNotice) && (
          <div
            data-testid={arrangeNotice && !dragWire ? 'smart-arrange-notice' : undefined}
            className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-xl bg-slate-900/90 dark:bg-slate-100/95 text-white dark:text-slate-900 backdrop-blur-md text-xs leading-none font-medium shadow-lg studio-pop-in whitespace-nowrap inline-flex items-center gap-1.5 numeric-text"
          >
            {dragWire ? (
              dragWire.hoverTargetId
                ? `松开鼠标建立依赖：${membersById.get(dragWire.fromId)?.name ?? ''} → ${membersById.get(dragWire.hoverTargetId)?.name ?? ''}`
                : `拖拽至目标节点（如独立审查）以接入「${membersById.get(dragWire.fromId)?.name ?? ''}」的交付依赖`
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600 shrink-0" aria-hidden="true" />
                <span>{arrangeNotice}</span>
              </>
            )}
          </div>
        )}

        <div
          ref={viewportRef}
          onMouseDown={handleCanvasMouseDown}
          data-testid="topology-network-canvas"
          className={`flex-1 min-h-0 overflow-auto studio-scroll relative studio-canvas-bg select-none ${
            dragWire ? 'cursor-crosshair' : isPanning ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {/* Safe-Centered Topology Stage Wrapper with bottom HUD clearance */}
          <div className="min-w-full min-h-full flex px-5 pt-5 pb-20 sm:px-7 sm:pt-6 sm:pb-20">
            <div
              className="relative shrink-0 m-auto"
              style={{
                width: `${Math.round(width * zoom)}px`,
                height: `${Math.round(height * zoom)}px`,
              }}
            >
              <div
                ref={canvasInnerRef}
                data-testid="topology-canvas-inner"
                data-force-layout={forceMetrics.active ? 'active' : 'standard'}
                data-avg-edge-distance={forceMetrics.avgEdgeDistance}
                data-overlap-count={forceMetrics.overlapCount}
                data-tiled-ranks={forceMetrics.tiledRanks.join(',')}
                className="relative origin-top-left transition-transform duration-150"
                style={{
                  width: `${width}px`,
                  height: `${height}px`,
                  transform: `scale(${zoom})`,
                }}
              >
                {/* Architectural Stage Rail Headers + Soft Open-Bottom Column Washes (scales cleanly to 4-5+ nodes) */}
                {stageColumns.map((col) => {
                  const isDoneCol = col.completedCount === col.memberCount && col.memberCount > 0;
                  return (
                    <div
                      key={`stage-col-${col.rank}`}
                      data-testid="topology-stage-column"
                      data-stage-rank={col.rank}
                      data-sub-columns={col.subColumns}
                      aria-hidden="true"
                      style={{
                        left: `${col.x - 10}px`,
                        top: `${col.y}px`,
                        width: `${col.width + 20}px`,
                        height: `${col.height}px`,
                      }}
                      className="absolute pointer-events-none flex flex-col"
                    >
                      {/* Crisp Uniform Top Stage Header Pill */}
                      <div
                        className={`shrink-0 rounded-xl border backdrop-blur-md overflow-hidden shadow-[0_4px_14px_-8px_rgba(15,23,42,0.12)] ${
                          col.isActive
                            ? 'bg-white/92 dark:bg-slate-900/88 border-blue-200/85 dark:border-blue-800/70'
                            : isDoneCol
                              ? 'bg-white/86 dark:bg-slate-900/80 border-emerald-200/75 dark:border-emerald-900/55'
                              : 'bg-white/82 dark:bg-slate-900/75 border-slate-200/80 dark:border-slate-800/80'
                        }`}
                      >
                        <div
                          className={`h-[2px] w-full ${
                            col.isActive
                              ? 'bg-gradient-to-r from-blue-500/85 via-cyan-400/85 to-indigo-500/85'
                              : isDoneCol
                                ? 'bg-gradient-to-r from-emerald-400/65 to-teal-400/45'
                                : 'bg-transparent'
                          }`}
                        />
                        <div className="px-3 h-8 flex items-center justify-between gap-2 text-[11px] leading-none">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`font-semibold numeric-text ${
                                col.isActive
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : isDoneCol
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {col.indexLabel}
                            </span>
                            <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                              {col.title}
                            </span>
                            {col.subColumns > 1 && (
                              <span className="text-[10px] leading-none font-medium text-slate-400 dark:text-slate-500 numeric-text shrink-0">
                                · {col.subColumns} 列平铺
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[11px] leading-none font-medium numeric-text shrink-0 ${
                              col.isActive
                                ? 'text-blue-600 dark:text-blue-400'
                                : isDoneCol
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {col.completedCount}/{col.memberCount}
                          </span>
                        </div>
                      </div>

                      {/* Open-Bottom Fading Vertical Column Guide (zero empty box cage on sparse columns) */}
                      <div
                        className={`flex-1 mt-1.5 rounded-2xl ${
                          col.isActive
                            ? 'bg-gradient-to-b from-blue-50/48 via-blue-50/16 to-transparent dark:from-blue-950/24 dark:via-blue-950/8 dark:to-transparent'
                            : isDoneCol
                              ? 'bg-gradient-to-b from-emerald-50/32 via-white/18 to-transparent dark:from-emerald-950/16 dark:via-slate-900/10 dark:to-transparent'
                              : 'bg-gradient-to-b from-white/46 via-white/16 to-transparent dark:from-slate-900/30 dark:via-slate-900/10 dark:to-transparent'
                        }`}
                      />
                    </div>
                  );
                })}

                {/* Precision SVG Dependency & Rework Layer */}
                <svg
                  width={width}
                  height={height}
                  className="absolute inset-0 pointer-events-none"
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id="topo-arrow-default"
                      viewBox="0 0 10 10"
                      refX="8.5"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
                    </marker>
                    <marker
                      id="topo-arrow-done"
                      viewBox="0 0 10 10"
                      refX="8.5"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#0d9488" />
                    </marker>
                    <marker
                      id="topo-arrow-active"
                      viewBox="0 0 10 10"
                      refX="8.5"
                      refY="5"
                      markerWidth="6.5"
                      markerHeight="6.5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#06b6d4" />
                    </marker>
                    <marker
                      id="topo-arrow-flow-transfer"
                      viewBox="0 0 10 10"
                      refX="8.5"
                      refY="5"
                      markerWidth="6.5"
                      markerHeight="6.5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#6366f1" />
                    </marker>
                    <marker
                      id="topo-arrow-rework"
                      viewBox="0 0 10 10"
                      refX="8.5"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#ea580c" />
                    </marker>

                    {/* Soft Luminous Glow Filter for Interactive Hover Stream Animation */}
                    <filter
                      id="topo-edge-stream-glow"
                      x="-25%"
                      y="-25%"
                      width="150%"
                      height="150%"
                    >
                      <feGaussianBlur stdDeviation="2.4" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>

                    {/* Per-edge userSpaceOnUse directional linear gradients so even strictly horizontal curves render smoothly */}
                    {edges.map((edge, idx) => {
                      const gradId = `topo-edge-grad-${idx}`;
                      let stopStart = '#cbd5e1';
                      let stopMid: string | null = null;
                      let stopEnd = '#94a3b8';

                      if (viewMode === 'flow') {
                        if (edge.flow.state === 'delivered') {
                          stopStart = '#10b981';
                          stopMid = '#14b8a6';
                          stopEnd = '#0d9488';
                        } else if (edge.flow.state === 'transferring') {
                          stopStart = '#2563eb';
                          stopMid = '#06b6d4';
                          stopEnd = '#6366f1';
                        } else if (edge.flow.state === 'rework') {
                          stopStart = '#f59e0b';
                          stopEnd = '#ea580c';
                        }
                      } else {
                        // Stage-progressive directional gradient for Dependency Logic view
                        const hasFocus = Boolean(focusNodeId);
                        const inLineage = lineage.relatedEdgeIds.has(edge.id);
                        const isHoveredEdge = hoveredEdgeId === edge.id;
                        const isHighlighted =
                          isHoveredEdge || (hasFocus ? inLineage : edge.isRunning);

                        if (isHighlighted) {
                          stopStart = '#2563eb';
                          stopMid = '#0ea5e9';
                          stopEnd = '#06b6d4';
                        } else if (edge.isCompleted) {
                          if (edge.fromRank === 0) {
                            stopStart = '#475569';
                            stopEnd = '#0ea5e9';
                          } else if (edge.fromRank === 1) {
                            stopStart = '#0ea5e9';
                            stopEnd = '#6366f1';
                          } else {
                            stopStart = '#6366f1';
                            stopEnd = '#0d9488';
                          }
                        }
                      }

                      return (
                        <linearGradient
                          key={gradId}
                          id={gradId}
                          gradientUnits="userSpaceOnUse"
                          x1={edge.startX}
                          y1={edge.startY}
                          x2={edge.endX}
                          y2={edge.endY}
                        >
                          <stop offset="0%" stopColor={stopStart} />
                          {stopMid && <stop offset="52%" stopColor={stopMid} />}
                          <stop offset="100%" stopColor={stopEnd} />
                        </linearGradient>
                      );
                    })}
                  </defs>

                  {edges.map((edge, idx) => {
                    const gradUrl = `url(#topo-edge-grad-${idx})`;
                    const hasFocus = Boolean(focusNodeId);
                    const inLineage = lineage.relatedEdgeIds.has(edge.id);
                    const isHoveredEdge = hoveredEdgeId === edge.id;
                    const isHighlighted = isHoveredEdge || (hasFocus ? inLineage : edge.isRunning);
                    const isDimmed = hasFocus && !inLineage && !isHoveredEdge;

                    const isFlowMode = viewMode === 'flow';
                    const isDashed = isFlowMode
                      ? edge.flow.state === 'pending' || edge.flow.state === 'rework'
                      : !(isHighlighted || edge.isCompleted);

                    const strokeWidth = isFlowMode
                      ? edge.flow.state === 'transferring'
                        ? 2.5
                        : edge.flow.state === 'delivered'
                          ? 2.25
                          : 1.75
                      : isHighlighted
                        ? 2.35
                        : edge.isCompleted
                          ? 1.9
                          : 1.5;

                    const markerEnd = isFlowMode
                      ? edge.flow.state === 'delivered'
                        ? 'url(#topo-arrow-done)'
                        : edge.flow.state === 'transferring'
                          ? 'url(#topo-arrow-flow-transfer)'
                          : edge.flow.state === 'rework'
                            ? 'url(#topo-arrow-rework)'
                            : 'url(#topo-arrow-default)'
                      : isHighlighted
                        ? 'url(#topo-arrow-active)'
                        : edge.isCompleted
                          ? 'url(#topo-arrow-done)'
                          : 'url(#topo-arrow-default)';

                    const showAnimatedPulse =
                      !isHoveredEdge &&
                      (isFlowMode
                        ? edge.flow.state === 'transferring' && !isDimmed
                        : edge.isRunning && !isDimmed);

                    const hoverStreamGlowColor =
                      isFlowMode && edge.flow.state === 'delivered'
                        ? '#10b981'
                        : isFlowMode && edge.flow.state === 'rework'
                          ? '#f59e0b'
                          : '#38bdf8';

                    const hoverStreamBeamColor =
                      isFlowMode && edge.flow.state === 'delivered'
                        ? '#a7f3d0'
                        : isFlowMode && edge.flow.state === 'rework'
                          ? '#fef3c7'
                          : '#e0f2fe';

                    return (
                      <g
                        key={edge.id}
                        data-testid="topology-edge-group"
                        data-edge-id={edge.id}
                        className="transition-opacity duration-150"
                        onMouseEnter={() => setHoveredEdgeId(edge.id)}
                        onMouseLeave={() =>
                          setHoveredEdgeId((curr) => (curr === edge.id ? null : curr))
                        }
                      >
                        {/* Generous invisible hit-area so hovering any dependency edge is smooth and effortless */}
                        <path
                          d={edge.path}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={18}
                          className="pointer-events-auto cursor-pointer"
                        />

                        {/* Soft Ambient Halo Under Hovered Edge */}
                        {isHoveredEdge && (
                          <path
                            d={edge.path}
                            fill="none"
                            stroke={hoverStreamGlowColor}
                            strokeWidth={7}
                            strokeLinecap="round"
                            className="opacity-22"
                          />
                        )}

                        <path
                          d={edge.path}
                          fill="none"
                          stroke={gradUrl}
                          strokeWidth={isHoveredEdge ? Math.max(2.75, strokeWidth + 0.6) : strokeWidth}
                          strokeLinecap="round"
                          strokeDasharray={isHoveredEdge ? undefined : isDashed ? '5 4' : undefined}
                          markerEnd={markerEnd}
                          className={
                            isDimmed
                              ? 'opacity-20'
                              : isHighlighted || (isFlowMode && edge.flow.state !== 'pending')
                                ? 'opacity-95'
                                : edge.isCompleted
                                  ? 'opacity-80'
                                  : 'opacity-70'
                          }
                        />

                        {/* Interactive Hover SVG Luminous Stream Animation (shows exact data-flow direction) */}
                        {isHoveredEdge && (
                          <>
                            <path
                              data-testid="edge-hover-stream"
                              d={edge.path}
                              fill="none"
                              stroke={hoverStreamBeamColor}
                              strokeWidth={2.4}
                              strokeLinecap="round"
                              strokeDasharray="14 30"
                              filter="url(#topo-edge-stream-glow)"
                              className="studio-edge-stream opacity-95"
                            />
                            <path
                              d={edge.path}
                              fill="none"
                              stroke="#ffffff"
                              strokeWidth={2.2}
                              strokeLinecap="round"
                              strokeDasharray="4 60"
                              className="studio-edge-stream-spark opacity-95"
                            />
                          </>
                        )}

                        {/* Ambient directional data-flow pulse along active/transferring edges */}
                        {showAnimatedPulse && (
                          <path
                            d={edge.path}
                            fill="none"
                            stroke="#e0f2fe"
                            strokeWidth={1.8}
                            strokeLinecap="round"
                            strokeDasharray="6 10"
                            className="studio-edge-flow opacity-90"
                          />
                        )}
                      </g>
                    );
                  })}

                  {/* Live Drag-to-Connect Preview Wire */}
                  {dragPreviewPath && (
                    <path
                      d={dragPreviewPath}
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      strokeDasharray={dragWire?.hoverTargetId ? undefined : '6 4'}
                      markerEnd="url(#topo-arrow-active)"
                    />
                  )}

                  {reworkPaths.map((arc) => (
                    <path
                      key={arc.id}
                      d={arc.path}
                      fill="none"
                      stroke="#ea580c"
                      strokeWidth={1.8}
                      strokeDasharray="5 4"
                      markerEnd="url(#topo-arrow-rework)"
                      className={
                        focusNodeId &&
                        arc.fromId !== focusNodeId &&
                        arc.toId !== focusNodeId
                          ? 'opacity-30 transition-opacity'
                          : 'opacity-95 transition-opacity'
                      }
                    />
                  ))}
                </svg>

                {/* Delivery Flow Midpoint Status Tags (Visible in 交付流视图 when edge is not hovered) */}
                {viewMode === 'flow' &&
                  edges.map((edge) => {
                    if (hoveredEdgeId === edge.id) return null;

                    const styleByState =
                      edge.flow.state === 'delivered'
                        ? 'bg-white/92 dark:bg-slate-900/92 text-emerald-700 dark:text-emerald-400 border-emerald-200/90 dark:border-emerald-800/80'
                        : edge.flow.state === 'transferring'
                          ? 'bg-white/92 dark:bg-slate-900/92 text-blue-700 dark:text-blue-400 border-blue-200/90 dark:border-blue-800/80'
                          : edge.flow.state === 'rework'
                            ? 'bg-amber-50/95 dark:bg-amber-950/95 text-amber-800 dark:text-amber-300 border-amber-300/90 dark:border-amber-800/80'
                            : 'bg-white/85 dark:bg-slate-900/85 text-slate-400 dark:text-slate-500 border-slate-200/80 dark:border-slate-800';

                    return (
                      <div
                        key={`flow-tag-${edge.id}`}
                        data-testid={`flow-edge-tag-${edge.flow.state}`}
                        style={{
                          left: `${edge.midpoint.x}px`,
                          top: `${edge.midpoint.y}px`,
                        }}
                        className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md border backdrop-blur-sm text-[11px] leading-none font-medium whitespace-nowrap shadow-2xs z-20 transition-opacity ${styleByState} ${
                          focusNodeId && !lineage.relatedEdgeIds.has(edge.id)
                            ? 'opacity-30'
                            : 'opacity-100'
                        }`}
                      >
                        {edge.flow.label}
                      </div>
                    );
                  })}

                {/* Interactive Midpoint Estimated Resource Consumption Floating Badge on Edge Hover */}
                {edges.map((edge) => {
                  if (hoveredEdgeId !== edge.id || dragWire) return null;
                  const fromMember = membersById.get(edge.from);
                  const toMember = membersById.get(edge.to);
                  const targetInputs = incomingCount.get(edge.to) ?? 0;
                  const canDisconnect =
                    effectiveRelation === 'delivery' &&
                    team.kind === 'team' &&
                    targetInputs > 1 &&
                    !(toMember?.responsibility === 'planner' && edge.from === '$commander');

                  const loadTone =
                    edge.resource.loadLevel === 'high'
                      ? 'text-amber-600 dark:text-amber-400'
                      : edge.resource.loadLevel === 'medium'
                        ? 'text-blue-600 dark:text-blue-400'
                        : 'text-emerald-600 dark:text-emerald-400';

                  return (
                    <div
                      key={`edge-res-${edge.id}`}
                      data-testid="edge-resource-tooltip"
                      data-edge-id={edge.id}
                      onMouseEnter={() => setHoveredEdgeId(edge.id)}
                      onMouseLeave={() =>
                        setHoveredEdgeId((curr) => (curr === edge.id ? null : curr))
                      }
                      style={{
                        left: `${edge.midpoint.x}px`,
                        top: `${edge.midpoint.y}px`,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-40 rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-blue-200/90 dark:border-blue-700/75 shadow-[0_14px_34px_-10px_rgba(37,99,235,0.28)] dark:shadow-[0_14px_34px_-10px_rgba(0,0,0,0.75)] px-2.5 py-2 space-y-1 whitespace-nowrap studio-pop-in numeric-text"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                          <Zap
                            className={`w-3 h-3 shrink-0 ${loadTone}`}
                            aria-hidden="true"
                          />
                          <span>预计资源消耗</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className={`text-[10px] font-medium ${loadTone}`}>
                            {edge.resource.loadLabel}
                          </span>
                          {canDisconnect && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDisconnectDependency(edge.from, edge.to);
                                setHoveredEdgeId(null);
                              }}
                              aria-label={`断开${fromMember?.name ?? edge.from}到${toMember?.name ?? edge.to}的连线`}
                              title="断开此依赖连线"
                              className="w-4 h-4 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 inline-flex items-center justify-center transition-colors"
                            >
                              <X className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] leading-none text-slate-600 dark:text-slate-300 numeric-text">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {edge.resource.memoryMb} MB
                        </span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span>{edge.resource.contextTokensK}K 上下文</span>
                        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span>{edge.resource.estimatedSeconds}s</span>
                      </div>
                    </div>
                  );
                })}

                {/* Interactive Rework Feedback Arc Callouts */}
                {reworkPaths.map((arc) => (
                  <button
                    key={`rw-label-${arc.id}`}
                    type="button"
                    onClick={() => onSelectMemberNode(arc.toId)}
                    style={{ left: `${arc.midpoint.x}px`, top: `${arc.midpoint.y}px` }}
                    title={`${arc.reason}（点击查看退回节点）`}
                    className="absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-0.5 rounded-lg bg-amber-50/95 dark:bg-amber-950/95 border border-amber-300 dark:border-amber-800 text-[11px] font-medium text-amber-800 dark:text-amber-300 hover:border-amber-500 hover:bg-amber-100/90 dark:hover:bg-amber-900/90 inline-flex items-center gap-1 whitespace-nowrap shadow-xs transition-colors z-10"
                  >
                    <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="numeric-text">退回 {arc.count} 次</span>
                  </button>
                ))}

                {/* Interactive Member Topology Nodes */}
                {nodes.map((box) => {
                  const member = membersById.get(box.id);
                  if (!member) return null;

                  const isWorking =
                    member.status === 'running' || member.status === 'reviewing';
                  const isSelected = member.id === selectedMember.id && memberModalOpen;
                  const isFocused = focusNodeId === member.id;
                  const isValidDropTarget =
                    Boolean(dragWire) && canConnectTarget(dragWire!.fromId, member.id);
                  const isHoverDropTarget = dragWire?.hoverTargetId === member.id;
                  const isInLineage =
                    !focusNodeId ||
                    isFocused ||
                    isValidDropTarget ||
                    lineage.upstreamIds.has(member.id) ||
                    lineage.downstreamIds.has(member.id);

                  const hasInputPort =
                    member.responsibility !== 'commander' &&
                    ((incomingCount.get(member.id) ?? 0) > 0 || Boolean(dragWire));
                  const canWireOut = team.kind === 'team';
                  const barPct = Math.max(0, Math.min(100, member.contextPercent));
                  const modelName = member.displayModel?.name ??
                    MODEL_OPTIONS.find(option => option.id === member.model.modelId)?.label ?? member.model.modelId;
                  const statusVisuals = getNodeStatusVisuals(member.status);

                  return (
                    <div
                      key={member.id}
                      data-node-card="true"
                      data-member-id={member.id}
                      data-node-status={member.status}
                      data-working={isWorking ? 'true' : 'false'}
                      onMouseEnter={() => setHoveredNodeId(member.id)}
                      onMouseLeave={() =>
                        setHoveredNodeId((curr) => (curr === member.id ? null : curr))
                      }
                      onContextMenu={(e) => {
                        if (!isWorking) return;
                        e.preventDefault();
                        e.stopPropagation();
                        const menuW = 220;
                        const menuH = 128;
                        const clampedX = Math.max(
                          12,
                          Math.min(e.clientX, window.innerWidth - menuW - 12),
                        );
                        const clampedY = Math.max(
                          12,
                          Math.min(e.clientY, window.innerHeight - menuH - 12),
                        );
                        setContextMenu({ memberId: member.id, x: clampedX, y: clampedY });
                      }}
                      style={{
                        left: `${box.x}px`,
                        top: `${box.y}px`,
                        width: `${box.width}px`,
                        height: `${box.height}px`,
                      }}
                      className={`group absolute rounded-2xl transition-[left,top,opacity,transform,box-shadow] duration-300 ease-out ${
                        isHoverDropTarget
                          ? 'ring-4 ring-blue-500/30 scale-[1.02] z-30'
                          : isSelected
                            ? 'ring-4 ring-blue-600/15 dark:ring-blue-400/20 z-20'
                            : isFocused || isWorking
                              ? 'z-20'
                              : 'z-10'
                      } ${!isInLineage ? 'opacity-45' : 'opacity-100'}`}
                    >
                      {/* Soft Rainbow Ambient Halo on Actively Working Nodes */}
                      {isWorking && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -inset-[3px] rounded-[18px] studio-rainbow-glow blur-[6px] opacity-60"
                        />
                      )}

                      {/* Unified Node Frame with Status-Based Soft Outer Glow */}
                      <div
                        className={`relative w-full h-full rounded-2xl transition-all duration-200 ${
                          isWorking
                            ? `${statusVisuals.frameClass} ${statusVisuals.glowClass}`
                            : isHoverDropTarget || isValidDropTarget
                              ? 'p-[1.5px] bg-blue-500/80 shadow-[0_8px_22px_-8px_rgba(37,99,235,0.28)]'
                              : isSelected
                                ? 'p-[1.5px] bg-blue-600 dark:bg-blue-400 shadow-[0_12px_28px_-10px_rgba(37,99,235,0.28)]'
                                : isFocused
                                  ? `p-[1px] bg-blue-500/80 dark:bg-blue-400/80 ${statusVisuals.glowClass}`
                                  : `${statusVisuals.frameClass} ${statusVisuals.glowClass}`
                        }`}
                      >
                        <div className="w-full h-full rounded-[14px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm overflow-hidden">
                          {/* Main Node Click Surface → Opens Right-Side Detail & Session Modal */}
                          <button
                            type="button"
                            onClick={() => {
                              if (!dragWire) onSelectMemberNode(member.id);
                            }}
                            aria-pressed={isSelected}
                            aria-label={`查看成员节点「${member.name}」详情与会话`}
                            aria-description={`模型 ${modelName}`}
                            title={isWorking ? '左键查看详情与会话 · 右键打开执行控制菜单' : undefined}
                            className={`w-full h-full text-left flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-blue-600 rounded-[14px] numeric-text ${
                              isDenseLayout ? 'p-2.5 gap-1.5' : 'p-3 gap-2'
                            }`}
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center justify-between gap-2 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <MemberRoleIcon role={member.responsibility} />
                                  <span className="text-[13px] font-semibold leading-none text-slate-950 dark:text-white truncate numeric-text">
                                    {member.name}
                                  </span>
                                </div>
                                <MemberStatusText status={member.status} />
                              </div>

                              <p
                                className={`text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 numeric-text ${
                                  isDenseLayout ? 'leading-snug' : 'leading-relaxed'
                                }`}
                              >
                                {member.instructions}
                              </p>
                            </div>

                            {/* Session, context usage and model */}
                            <div className="pt-2 border-t border-slate-100/90 dark:border-slate-800/80 space-y-1.5 text-[11px] leading-none numeric-text">
                              {/* Row 1: 会话 + quiet secondary status */}
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 numeric-text">
                                  <MessageSquare className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
                                  <span className="numeric-text">会话 {member.messages.length}</span>
                                </span>
                                <span className="text-[11px] leading-none text-slate-400 dark:text-slate-500 numeric-text truncate">
                                  {member.reworkCount > 0 ? (
                                    <span className="text-amber-700 dark:text-amber-400 font-medium numeric-text">
                                      返工 {member.reworkCount} 次
                                    </span>
                                  ) : member.deliveredFilesCount > 0 ? (
                                    <span className="text-emerald-700 dark:text-emerald-400 numeric-text">
                                      交付 {member.deliveredFilesCount} 份
                                    </span>
                                  ) : (
                                    '待产出'
                                  )}
                                </span>
                              </div>

                              {/* Row 2: 上下文 bar directly underneath 会话 */}
                              <div
                                data-testid="node-context-row"
                                className="flex items-center gap-1.5"
                              >
                                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 shrink-0">
                                  <Layers className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
                                  <span>上下文</span>
                                </span>
                                <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      isWorking
                                        ? 'studio-rainbow-bar'
                                        : barPct > 75
                                          ? 'bg-amber-500'
                                          : barPct > 0
                                            ? isSelected || isFocused
                                              ? 'bg-blue-500'
                                              : 'bg-slate-400 dark:bg-slate-500'
                                            : 'bg-transparent'
                                    }`}
                                    style={{ width: `${barPct}%` }}
                                  />
                                </div>
                                <span className="text-[11px] leading-none text-slate-500 dark:text-slate-400 numeric-text w-8 text-right shrink-0">
                                  {barPct > 0 ? `${barPct}%` : '0%'}
                                </span>
                              </div>
                              <div
                                data-testid="node-model-row"
                                title={member.displayModel?.title ?? modelName}
                                className="flex min-w-0 items-baseline justify-between gap-2 leading-[14px]"
                              >
                                <span className="inline-flex shrink-0 items-center gap-1.5 text-slate-500 dark:text-slate-400">
                                  <Cpu className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                                  <span>模型</span>
                                </span>
                                <span className="min-w-0 text-right font-medium text-slate-700 [overflow-wrap:anywhere] dark:text-slate-300">
                                  {modelName}
                                </span>
                              </div>
                            </div>
                          </button>
                        </div>
                      </div>

                      {/* Drop-Target Hint Label when Dragging a Wire over a Valid Target */}
                      {isHoverDropTarget && (
                        <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-1 rounded-md bg-blue-600 text-white text-[11px] leading-none font-medium whitespace-nowrap shadow-sm z-40">
                          释放接入依赖
                        </div>
                      )}

                      {/* Input Connection Port (Left) */}
                      {hasInputPort && (
                        <span
                          aria-hidden="true"
                          data-port-type="input"
                          data-member-id={member.id}
                          className={`pointer-events-none absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-all z-30 ${
                            isHoverDropTarget
                              ? 'w-4 h-4 bg-blue-600 border-white dark:border-slate-950 ring-4 ring-blue-500/30'
                              : isValidDropTarget
                                ? 'w-3.5 h-3.5 bg-blue-500 border-white dark:border-slate-950'
                                : isFocused || lineage.downstreamIds.has(member.id)
                                  ? 'w-2.5 h-2.5 bg-blue-600 border-white dark:border-slate-950'
                                  : 'w-2.5 h-2.5 bg-slate-300 dark:bg-slate-600 border-white dark:border-slate-950'
                          }`}
                        />
                      )}

                      {/* Interactive Output Connection Port (Right) — Drag to Connect to Any Valid Downstream Node */}
                      {canWireOut && (
                        <button
                          type="button"
                          data-port-type="output"
                          data-member-id={member.id}
                          onPointerDown={(e) => handleStartWireDrag(e, member.id)}
                          aria-label={`从${member.name}拖拽连线至下游节点`}
                          title="按住并拖拽至任意下游节点建立依赖连线"
                          className={`absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-all z-30 cursor-crosshair ${
                            dragWire?.fromId === member.id
                              ? 'w-4 h-4 bg-blue-600 border-white dark:border-slate-950 ring-4 ring-blue-500/30'
                              : (outgoingCount.get(member.id) ?? 0) > 0 || isFocused
                                ? 'w-3 h-3 bg-blue-600 border-white dark:border-slate-950 hover:scale-125 hover:ring-4 hover:ring-blue-500/25'
                                : 'w-3 h-3 bg-slate-300 dark:bg-slate-600 border-white dark:border-slate-950 opacity-75 group-hover:opacity-100 group-hover:bg-blue-600 hover:scale-125'
                          }`}
                        />
                      )}

                      {/* Quick Append Downstream Member Button */}
                      {team.kind === 'team' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickAddAfter(member);
                          }}
                          aria-label={`在${member.name}后追加成员`}
                          title="追加下游成员"
                          className="absolute -top-2.5 -right-2.5 w-6 h-6 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-blue-600 hover:border-blue-500 flex items-center justify-center shadow-sm opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity z-30"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right-Click Context Menu for Actively Executing Member Nodes */}
        {contextMenu &&
          (() => {
            const ctxMember = membersById.get(contextMenu.memberId);
            if (
              !ctxMember ||
              (ctxMember.status !== 'running' && ctxMember.status !== 'reviewing')
            ) {
              return null;
            }
            const branchLineage = getDependencyLineage(team.members, ctxMember.id, 'delivery');
            const downstreamCount = branchLineage.downstreamIds.size;

            return (
              <div
                ref={contextMenuRef}
                role="menu"
                data-testid="node-context-menu"
                aria-label={`执行中节点「${ctxMember.name}」快捷控制菜单`}
                style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
                className="fixed z-50 w-[220px] rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/85 dark:border-slate-700/85 shadow-[0_20px_48px_-14px_rgba(15,23,42,0.28)] dark:shadow-[0_20px_48px_-14px_rgba(0,0,0,0.75)] p-1.5 studio-pop-in numeric-text"
              >
                <div className="px-2.5 py-1.5 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {ctxMember.name}
                    </span>
                  </span>
                  <span className="text-[11px] leading-none text-blue-600 dark:text-blue-400 font-medium shrink-0">
                    {ctxMember.status === 'reviewing' ? '复审中' : '执行中'}
                  </span>
                </div>

                <div className="space-y-0.5">
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="ctx-force-reset-btn"
                    onClick={() => {
                      onForceResetMemberContext(team.id, ctxMember.id);
                      setContextMenu(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs leading-none font-medium text-slate-700 dark:text-slate-200 hover:bg-blue-50/85 dark:hover:bg-blue-950/55 hover:text-blue-700 dark:hover:text-blue-300 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <RotateCcw className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                      <span>强制重置上下文</span>
                    </span>
                    <span className="text-[11px] leading-none text-slate-400 dark:text-slate-500 numeric-text shrink-0">
                      {ctxMember.contextPercent}%→0%
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    data-testid="ctx-pause-branch-btn"
                    onClick={() => {
                      onPauseMemberBranch(team.id, ctxMember.id);
                      setContextMenu(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs leading-none font-medium text-slate-700 dark:text-slate-200 hover:bg-amber-50/90 dark:hover:bg-amber-950/50 hover:text-amber-700 dark:hover:text-amber-300 flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <PauseCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      <span>暂停当前分支</span>
                    </span>
                    <span className="text-[11px] leading-none text-slate-400 dark:text-slate-500 numeric-text shrink-0">
                      {downstreamCount > 0 ? `含下游 ${downstreamCount}` : '当前节点'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })()}

        {/* Floating Bottom-Left Frosted HUD: Relation Switch + Gradient Data-Flow Legend */}
        <div
          aria-label="拓扑关系切换与图例"
          className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl bg-white/92 dark:bg-slate-900/92 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 shadow-sm text-[11px] text-slate-600 dark:text-slate-300"
        >
          {viewMode === 'logic' ? (
            <>
              <div
                role="tablist"
                aria-label="切换拓扑连线关系"
                className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={relation === 'delivery'}
                  onClick={() => setRelation('delivery')}
                  className={`h-6 px-2 rounded-md text-[11px] font-medium transition-all whitespace-nowrap ${
                    relation === 'delivery'
                      ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  交付依赖
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={relation === 'parent'}
                  onClick={() => setRelation('parent')}
                  className={`h-6 px-2 rounded-md text-[11px] font-medium transition-all whitespace-nowrap ${
                    relation === 'parent'
                      ? 'bg-white dark:bg-slate-950 text-slate-950 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  组织层级
                </button>
              </div>

              <span
                aria-hidden="true"
                className="hidden md:inline h-3.5 w-px bg-slate-200 dark:bg-slate-700"
              />

              <div className="hidden md:flex items-center gap-3 pr-0.5 text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="w-4 h-0.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500"
                    aria-hidden="true"
                  />
                  <span>阶段流向</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="w-3.5 h-0.5 border-t-2 border-dashed border-orange-600"
                    aria-hidden="true"
                  />
                  <span>返工回路</span>
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200 numeric-text whitespace-nowrap">
                交付流 · {deliveredEdgesCount}/{edges.length} 已传递
              </span>
              <span aria-hidden="true" className="hidden sm:inline h-3.5 w-px bg-slate-200 dark:bg-slate-700" />
              <span className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="w-4 h-0.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600"
                  aria-hidden="true"
                />
                <span>已传递</span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="w-4 h-0.5 rounded-full bg-gradient-to-r from-blue-600 via-cyan-500 to-indigo-500"
                  aria-hidden="true"
                />
                <span>传递中</span>
              </span>
              <span className="hidden md:inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="w-4 h-0.5 border-t-2 border-dashed border-slate-400"
                  aria-hidden="true"
                />
                <span>待传递</span>
              </span>
            </div>
          )}
        </div>

        {/* Floating Bottom-Right Frosted HUD: Zoom & Fit Controls */}
        <div
          aria-label="画布缩放控制"
          className="absolute bottom-3 right-3 z-20 inline-flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 shadow-sm text-xs text-slate-600 dark:text-slate-300"
        >
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.52, +(z - 0.08).toFixed(2)))}
            aria-label="缩小拓扑画布"
            title="缩小画布"
            className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            title="重置为 100%"
            className="px-1.5 py-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-xs leading-none font-medium numeric-text text-slate-700 dark:text-slate-200 transition-colors"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.2, +(z + 0.08).toFixed(2)))}
            aria-label="放大拓扑画布"
            title="放大画布"
            className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <span aria-hidden="true" className="mx-0.5 h-3.5 w-px bg-slate-200 dark:bg-slate-700" />
          <button
            type="button"
            onClick={handleFitCanvas}
            aria-label="自适应画布比例"
            title="自适应居中"
            className="px-1.5 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-xs leading-none font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">自适应</span>
          </button>
        </div>
      </div>

      {/* Expandable Frosted Bottom Drawer Panel (Unified studio-pop-in + backdrop-blur-md) */}
      {activeDrawer && (
        <div
          role="region"
          aria-label="协作详情面板"
          className="h-[264px] border-t border-slate-200/90 dark:border-slate-800 bg-white/92 dark:bg-slate-900/92 backdrop-blur-md flex flex-col shrink-0 studio-pop-in"
        >
          <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs shrink-0">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {activeDrawer === 'room'
                ? '项目群聊与交接动态'
                : activeDrawer === 'context'
                  ? `团队共享上下文与窗口占用（均值 ${avgContextPercent}%）`
                  : activeDrawer === 'delivery'
                    ? `交付结果与接口验收（${team.deliverables.length} 份文件 · 检查 ${passedChecks}/${team.interfaceChecks.length}）`
                    : `事件记录（${showAllEvents ? `全部 ${team.events.length}` : `最近 ${Math.min(3, team.events.length)} / ${team.events.length}`} 条）`}
            </span>
            <button
              type="button"
              onClick={() => onChangeDrawer(null)}
              aria-label="收起底部面板"
              className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4">
            {activeDrawer === 'room' && (
              <div className="space-y-3">
                {team.roomMessages.length === 0 ? (
                  <p className="text-xs text-slate-400">暂无跨成员群聊交接动态。</p>
                ) : (
                  team.roomMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0 space-y-1 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {msg.fromName}
                          {msg.toName && (
                            <span className="font-normal text-slate-500"> → {msg.toName}</span>
                          )}
                        </span>
                        <span className="text-slate-400 numeric-text">{msg.timestamp}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {msg.content}
                      </p>
                      {msg.reason && (
                        <p className="text-amber-800 dark:text-amber-300">
                          退回原因：{msg.reason}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Shared Team Context & Per-Member Context Window Drawer */}
            {activeDrawer === 'context' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
                <div className="lg:col-span-5 space-y-2.5">
                  <div className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                        <FolderGit2 className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                        <span>{team.workspaceName}</span>
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {team.executionMode === 'git_parallel' ? 'Git 并行' : '同目录串行'}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      {team.objective}
                    </p>
                    <div className="text-[11px] text-slate-400 truncate">
                      目录：{team.directory}
                    </div>
                  </div>

                  {team.unverifiedNotes.length > 0 && (
                    <div className="space-y-1">
                      <div className="font-semibold text-slate-700 dark:text-slate-300">
                        待核验上下文备忘
                      </div>
                      <ul className="space-y-1 text-slate-500 dark:text-slate-400">
                        {team.unverifiedNotes.map((note, idx) => (
                          <li key={idx} className="leading-relaxed">
                            · {note}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 space-y-2">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    各成员上下文窗口（点击打开详情）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {team.members.map((m) => {
                      const pct = Math.max(0, Math.min(100, m.contextPercent));
                      const working = m.status === 'running' || m.status === 'reviewing';
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onSelectMemberNode(m.id)}
                          className="p-2.5 rounded-xl border border-slate-200/85 dark:border-slate-800 hover:border-blue-500 bg-white dark:bg-slate-950/70 text-left space-y-1.5 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {m.name}
                            </span>
                            <MemberStatusText status={m.status} />
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  working
                                    ? 'studio-rainbow-bar'
                                    : pct > 75
                                      ? 'bg-amber-500'
                                      : 'bg-blue-500'
                                }`}
                                style={{ width: `${Math.max(pct, 2)}%` }}
                              />
                            </div>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 numeric-text shrink-0">
                              {pct}% · {m.messages.length} 条
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {activeDrawer === 'delivery' && (
              <div className="space-y-4 text-xs">
                {team.sourceDelivery && (
                  <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                    <div>
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        来源回传：{team.sourceDelivery.targetLabel}
                      </div>
                      {team.sourceDelivery.error && (
                        <div className="text-amber-700 dark:text-amber-400 mt-0.5">
                          {team.sourceDelivery.error}
                        </div>
                      )}
                    </div>
                    {team.sourceDelivery.state !== 'sent' ? (
                      <button
                        type="button"
                        onClick={() => onRetrySourceDelivery(team.id)}
                        className="inline-flex items-center gap-1.5 text-xs leading-none text-blue-600 dark:text-blue-400 font-medium hover:underline shrink-0"
                      >
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                        <span>重试回传</span>
                      </button>
                    ) : (
                      <span className="text-emerald-700 dark:text-emerald-400 font-medium shrink-0">
                        已同步
                      </span>
                    )}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      交付文件（点击预览）
                    </div>
                    {team.deliverables.length === 0 ? (
                      <p className="text-slate-400">尚无交付文件。</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {team.deliverables.map((file) => (
                          <li key={file.path}>
                            <button
                              type="button"
                              onClick={() => onPreviewFile(file.path)}
                              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 text-left flex items-center justify-between gap-2 transition-colors"
                            >
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                <FileCode2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                  {file.path}
                                </span>
                              </span>
                              <span className="numeric-text text-emerald-700 dark:text-emerald-400 shrink-0">
                                +{file.linesAdded}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      接口验收命令
                    </div>
                    {team.interfaceChecks.length === 0 ? (
                      <p className="text-slate-400">暂无登记验收命令。</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {team.interfaceChecks.map((check) => (
                          <li
                            key={check.id}
                            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200 truncate">
                                {check.status === 'passed' ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                ) : check.status === 'failed' ? (
                                  <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                )}
                                <span className="truncate">{check.name}</span>
                              </span>
                              <span className="text-[11px] text-slate-500 shrink-0">
                                {check.status === 'passed'
                                  ? '已通过'
                                  : check.status === 'failed'
                                    ? '未通过'
                                    : '验证中'}
                              </span>
                            </div>
                            <div className="text-[11px] code-block text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                              <Terminal className="w-3 h-3 shrink-0" />
                              <span className="truncate">{check.command}</span>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Enhanced Event Records Drawer: Latest 3 by default + CSS Gradient Truncation + View More */}
            {activeDrawer === 'events' && (
              <div className="relative">
                {team.events.length === 0 ? (
                  <p className="text-xs text-slate-400">暂无事件记录。</p>
                ) : (
                  <>
                    <ol className="space-y-2.5 text-xs">
                      {visibleEvents.map((ev) => {
                        const isDetailExpanded = !!expandedEventIds[ev.id];
                        const isLongDetail = ev.detail.length > 42;
                        return (
                          <li
                            key={ev.id}
                            className="pb-2.5 border-b border-slate-100 dark:border-slate-800/90 last:border-b-0 flex items-start justify-between gap-3"
                          >
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              <span
                                aria-hidden="true"
                                className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${eventDotColor(ev.category)}`}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-medium text-slate-800 dark:text-slate-200">
                                  {ev.title}
                                </div>
                                <div className="relative mt-0.5">
                                  <p
                                    onClick={() => {
                                      if (isLongDetail) {
                                        setExpandedEventIds((prev) => ({
                                          ...prev,
                                          [ev.id]: !prev[ev.id],
                                        }));
                                      }
                                    }}
                                    className={`text-slate-500 dark:text-slate-400 leading-relaxed ${
                                      isLongDetail && !isDetailExpanded
                                        ? 'max-h-5 overflow-hidden whitespace-nowrap cursor-pointer pr-10'
                                        : ''
                                    }`}
                                  >
                                    {ev.detail}
                                  </p>
                                  {isLongDetail && !isDetailExpanded && (
                                    <span
                                      aria-hidden="true"
                                      className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-white via-white/90 to-transparent dark:from-slate-900 dark:via-slate-900/90"
                                    />
                                  )}
                                </div>
                              </div>
                            </div>
                            <span className="numeric-text text-slate-400 shrink-0">
                              {ev.timestamp}
                            </span>
                          </li>
                        );
                      })}
                    </ol>

                    {team.events.length > 3 && (
                      <div
                        className={
                          !showAllEvents
                            ? 'relative -mt-6 pt-8 pb-1 flex justify-center bg-gradient-to-t from-white via-white/95 to-transparent dark:from-slate-900 dark:via-slate-900/95'
                            : 'pt-3 flex justify-center'
                        }
                      >
                        <button
                          type="button"
                          onClick={() => setShowAllEvents((v) => !v)}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50/80 dark:hover:bg-blue-950/50 transition-colors"
                        >
                          <span>
                            {showAllEvents
                              ? '收起部分记录'
                              : `查看更多（其余 ${hiddenEventsCount} 条）`}
                          </span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform ${
                              showAllEvents ? 'rotate-180' : ''
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Unified Compact Single-Row Bottom Dock (项目群聊 · 上下文 · 交付结果 · 事件) */}
      <div className="h-11 px-3.5 border-t border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0 overflow-x-auto studio-scroll">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => toggleDrawer('room')}
            aria-expanded={activeDrawer === 'room'}
            className={`h-8 px-2.5 rounded-lg text-xs leading-none font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              activeDrawer === 'room'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>项目群聊</span>
            <span className="text-xs leading-none font-normal text-slate-400 dark:text-slate-500 numeric-text">
              {team.roomMessages.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('context')}
            aria-expanded={activeDrawer === 'context'}
            className={`h-8 px-2.5 rounded-lg text-xs leading-none font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              activeDrawer === 'context'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>上下文</span>
            <span className="text-xs leading-none font-normal text-slate-400 dark:text-slate-500 numeric-text">
              {avgContextPercent}%
            </span>
          </button>

          {team.executionMode === 'git_parallel' && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2 text-xs leading-none text-slate-400 dark:text-slate-500 whitespace-nowrap">
              <GitBranch className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Git 工作树并行</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => toggleDrawer('delivery')}
            aria-expanded={activeDrawer === 'delivery'}
            className={`h-8 px-2.5 rounded-lg text-xs leading-none font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              activeDrawer === 'delivery'
                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-blue-600 dark:hover:text-blue-400'
            }`}
          >
            <Folder className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>交付结果</span>
            <span className="text-xs leading-none font-normal text-slate-400 dark:text-slate-500 numeric-text">
              {team.deliverables.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleDrawer('events')}
            aria-expanded={activeDrawer === 'events'}
            className={`h-8 px-2.5 rounded-lg text-xs leading-none font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              activeDrawer === 'events'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-950 dark:text-white'
                : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>事件</span>
            <span className="text-xs leading-none font-normal text-slate-400 dark:text-slate-500 numeric-text">
              {team.events.length}
            </span>
          </button>
        </div>
      </div>

      {/* Frosted Glass Canvas Snapshot Preview & PNG/SVG Export Modal */}
      {snapshotModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="画布快照预览与导出"
          data-testid="canvas-snapshot-modal"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSnapshotModal(null);
          }}
          className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-sm flex items-center justify-center p-4 animate-studio-overlay"
        >
          <div className="w-full max-w-4xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-200/80 dark:border-slate-700/80 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.3)] studio-pop-in overflow-hidden flex flex-col max-h-[88vh]">
            <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-950 dark:text-white truncate">
                  画布拓扑快照 · {team.name}
                </h2>
                <span className="text-xs leading-none text-slate-400 numeric-text shrink-0">
                  {snapshotModal.width} × {snapshotModal.height} px (2x)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSnapshotModal(null)}
                aria-label="关闭画布快照窗口"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-auto studio-scroll p-5 bg-slate-50/75 dark:bg-slate-950/70 flex items-center justify-center">
              {snapshotModal.error ? (
                <div className="text-xs text-red-600 dark:text-red-400">
                  {snapshotModal.error}
                </div>
              ) : (
                <div className="relative rounded-xl overflow-hidden border border-slate-200/90 dark:border-slate-800 shadow-sm bg-white dark:bg-slate-950 max-w-full">
                  <canvas
                    ref={snapshotCanvasRef}
                    data-testid="snapshot-canvas-preview"
                    className="block max-w-full h-auto max-h-[56vh]"
                  />
                  {snapshotModal.rendering && (
                    <div className="absolute inset-0 bg-white/80 dark:bg-slate-950/80 flex items-center justify-center text-xs text-slate-500">
                      正在生成矢量画布快照…
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <span className="text-xs leading-none text-slate-500 dark:text-slate-400">
                已通过 HTML5 Canvas 2x 高清渲染，支持一键保存 PNG 或导出 SVG 矢量图存档分享。
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="snapshot-download-svg"
                  onClick={handleDownloadSnapshotSvg}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs leading-none font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>导出 SVG 矢量</span>
                </button>
                <button
                  type="button"
                  data-testid="snapshot-download-png"
                  disabled={!snapshotModal.pngDataUrl}
                  onClick={handleDownloadSnapshotPng}
                  className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg text-xs leading-none font-medium bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shadow-xs"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>一键保存 PNG</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
