import type { TeamMember, TeamProject } from '../types/superagent';
import type {
  EdgeDeliveryFlowState,
  NodeBox,
  Point,
  TopologyStageColumn,
  TopologyViewMode,
} from './workflow';

export interface SnapshotEdgeInput {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  path: string;
  midpoint: Point;
  stopStart: string;
  stopMid?: string | null;
  stopEnd: string;
  arrowColor: string;
  strokeWidth: number;
  dashed: boolean;
  flowLabel?: string;
  flowState?: EdgeDeliveryFlowState;
}

export interface SnapshotReworkInput {
  id: string;
  path: string;
  midpoint: Point;
  count: number;
}

export interface TopologySnapshotParams {
  team: TeamProject;
  nodes: NodeBox[];
  edges: SnapshotEdgeInput[];
  reworkPaths: SnapshotReworkInput[];
  stageColumns: TopologyStageColumn[];
  viewMode: TopologyViewMode;
  width: number;
  height: number;
  darkMode: boolean;
  exportedAt?: string;
}

const STATUS_DISPLAY: Record<TeamMember['status'], { label: string; color: string }> = {
  idle: { label: '待开始', color: '#64748b' },
  waiting: { label: '等待前置', color: '#64748b' },
  running: { label: '执行中', color: '#2563eb' },
  reviewing: { label: '复审中', color: '#2563eb' },
  rework: { label: '返工中', color: '#b45309' },
  completed: { label: '已交付', color: '#047857' },
  blocked: { label: '需处理', color: '#dc2626' },
  stopped: { label: '已停止', color: '#64748b' },
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateChars(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(1, maxChars - 1))}…`;
}

function splitTwoLines(text: string, charsPerLine = 16): [string, string] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= charsPerLine) return [clean, ''];
  const line1 = clean.slice(0, charsPerLine);
  const rest = clean.slice(charsPerLine);
  return [line1, truncateChars(rest, charsPerLine)];
}

/**
 * Generates a completely self-contained, high-precision SVG vector snapshot of the
 * current multi-agent topology network, ready for vector download or HTML5 Canvas PNG rasterization.
 */
export function buildTopologySnapshotSvg(params: TopologySnapshotParams): string {
  const {
    team,
    nodes,
    edges,
    reworkPaths,
    stageColumns,
    viewMode,
    width,
    height,
    darkMode,
    exportedAt,
  } = params;

  const headerH = 56;
  const totalW = Math.max(760, Math.round(width));
  const totalH = Math.max(440, Math.round(height + headerH));
  const membersById = new Map(team.members.map((m) => [m.id, m]));

  const palette = darkMode
    ? {
        bgStart: '#0b1120',
        bgEnd: '#070b14',
        glowTop: 'rgba(30, 58, 138, 0.24)',
        glowBottom: 'rgba(14, 116, 144, 0.16)',
        headerBg: '#0f172a',
        headerBorder: '#1e293b',
        title: '#f8fafc',
        subtitle: '#94a3b8',
        colFill: 'rgba(15, 23, 42, 0.45)',
        colBorder: '#1e293b',
        cardBg: '#0f172a',
        cardBorder: '#1e293b',
        cardWorkingBorder: '#3b82f6',
        divider: '#1e293b',
        bodyText: '#94a3b8',
        mutedText: '#64748b',
        trackBg: '#1e293b',
        tagBg: '#0f172a',
      }
    : {
        bgStart: '#f8fafc',
        bgEnd: '#f1f5f9',
        glowTop: 'rgba(191, 219, 254, 0.44)',
        glowBottom: 'rgba(207, 250, 254, 0.42)',
        headerBg: '#ffffff',
        headerBorder: '#e2e8f0',
        title: '#0f172a',
        subtitle: '#64748b',
        colFill: 'rgba(255, 255, 255, 0.62)',
        colBorder: '#e2e8f0',
        cardBg: '#ffffff',
        cardBorder: '#e2e8f0',
        cardWorkingBorder: '#2563eb',
        divider: '#f1f5f9',
        bodyText: '#64748b',
        mutedText: '#94a3b8',
        trackBg: '#f1f5f9',
        tagBg: '#ffffff',
      };

  const now = exportedAt ?? new Date().toLocaleString('zh-CN', { hour12: false });
  const doneCount = team.members.filter((m) => m.status === 'completed').length;
  const modeLabel = viewMode === 'flow' ? '交付流视图' : '依赖逻辑视图';

  const defsParts: string[] = [
    `<linearGradient id="snap-canvas-bg" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${palette.bgStart}" /><stop offset="100%" stop-color="${palette.bgEnd}" /></linearGradient>`,
    `<radialGradient id="snap-ambient-top" cx="10%" cy="0%" r="62%"><stop offset="0%" stop-color="${palette.glowTop}" /><stop offset="100%" stop-color="${palette.glowTop}" stop-opacity="0" /></radialGradient>`,
    `<radialGradient id="snap-ambient-bottom" cx="92%" cy="100%" r="54%"><stop offset="0%" stop-color="${palette.glowBottom}" /><stop offset="100%" stop-color="${palette.glowBottom}" stop-opacity="0" /></radialGradient>`,
    `<linearGradient id="snap-rainbow-bar" x1="0%" y1="0%" x2="100%" y2="0%"><stop offset="0%" stop-color="#3b82f6" /><stop offset="25%" stop-color="#06b6d4" /><stop offset="50%" stop-color="#10b981" /><stop offset="75%" stop-color="#f59e0b" /><stop offset="100%" stop-color="#8b5cf6" /></linearGradient>`,
    `<marker id="snap-arrow-rework" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#ea580c" /></marker>`,
  ];

  edges.forEach((edge, idx) => {
    const midStop = edge.stopMid ? `<stop offset="52%" stop-color="${edge.stopMid}" />` : '';
    defsParts.push(
      `<linearGradient id="snap-grad-${idx}" gradientUnits="userSpaceOnUse" x1="${edge.startX}" y1="${edge.startY}" x2="${edge.endX}" y2="${edge.endY}"><stop offset="0%" stop-color="${edge.stopStart}" />${midStop}<stop offset="100%" stop-color="${edge.stopEnd}" /></linearGradient>`,
      `<marker id="snap-arrow-${idx}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="${edge.arrowColor}" /></marker>`,
    );
  });

  const stageColsSvg = stageColumns
    .map((col) => {
      const idxColor = col.isActive
        ? '#2563eb'
        : col.completedCount === col.memberCount
          ? '#059669'
          : palette.mutedText;
      const laneY = col.y;
      const laneH = col.height;
      const textY = laneY + 21;
      const dividerY = laneY + 34;
      return `<g>
        <rect x="${col.x - 14}" y="${laneY}" width="${col.width + 28}" height="${laneH}" rx="16" fill="${palette.colFill}" stroke="${palette.colBorder}" />
        <line x1="${col.x - 14}" y1="${dividerY}" x2="${col.x + col.width + 14}" y2="${dividerY}" stroke="${palette.divider}" stroke-width="1" />
        <text x="${col.x}" y="${textY}" font-size="11" font-weight="600" fill="${idxColor}" class="num">${escapeXml(col.indexLabel)}</text>
        <text x="${col.x + 20}" y="${textY}" font-size="11" font-weight="600" fill="${palette.title}">${escapeXml(col.title)}</text>
        <text x="${col.x + col.width}" y="${textY}" font-size="11" text-anchor="end" fill="${palette.mutedText}" class="num">${col.completedCount}/${col.memberCount}</text>
      </g>`;
    })
    .join('\n');

  const edgesSvg = edges
    .map((edge, idx) => {
      const dashAttr = edge.dashed ? ' stroke-dasharray="5 4"' : '';
      let flowTagSvg = '';
      if (viewMode === 'flow' && edge.flowLabel) {
        const tagColor =
          edge.flowState === 'delivered'
            ? '#047857'
            : edge.flowState === 'transferring'
              ? '#1d4ed8'
              : edge.flowState === 'rework'
                ? '#b45309'
                : '#64748b';
        const tagBorder =
          edge.flowState === 'delivered'
            ? '#a7f3d0'
            : edge.flowState === 'transferring'
              ? '#bfdbfe'
              : edge.flowState === 'rework'
                ? '#fcd34d'
                : palette.cardBorder;
        const tagW = Math.max(44, edge.flowLabel.length * 11 + 14);
        flowTagSvg = `<g transform="translate(${edge.midpoint.x - tagW / 2}, ${edge.midpoint.y - 10})">
          <rect width="${tagW}" height="20" rx="6" fill="${palette.tagBg}" stroke="${tagBorder}" />
          <text x="${tagW / 2}" y="13.5" font-size="10" font-weight="600" text-anchor="middle" fill="${tagColor}">${escapeXml(edge.flowLabel)}</text>
        </g>`;
      }
      return `<g>
        <path d="${edge.path}" fill="none" stroke="url(#snap-grad-${idx})" stroke-width="${edge.strokeWidth}" stroke-linecap="round"${dashAttr} marker-end="url(#snap-arrow-${idx})" />
        ${flowTagSvg}
      </g>`;
    })
    .join('\n');

  const reworkSvg = reworkPaths
    .map((arc) => {
      const label = `退回 ${arc.count} 次`;
      const tagW = 64;
      return `<g>
        <path d="${arc.path}" fill="none" stroke="#ea580c" stroke-width="1.8" stroke-dasharray="5 4" marker-end="url(#snap-arrow-rework)" />
        <g transform="translate(${arc.midpoint.x - tagW / 2}, ${arc.midpoint.y - 10})">
          <rect width="${tagW}" height="20" rx="6" fill="#fffbeb" stroke="#fcd34d" />
          <text x="${tagW / 2}" y="13.5" font-size="10" font-weight="600" text-anchor="middle" fill="#b45309" class="num">${escapeXml(label)}</text>
        </g>
      </g>`;
    })
    .join('\n');

  const nodesSvg = nodes
    .map((box) => {
      const m = membersById.get(box.id);
      if (!m) return '';
      const isWorking = m.status === 'running' || m.status === 'reviewing';
      const statusMeta = STATUS_DISPLAY[m.status] ?? { label: m.status, color: '#64748b' };
      const [line1, line2] = splitTwoLines(m.instructions, 16);
      const barPct = Math.max(0, Math.min(100, Math.round(m.contextPercent || 0)));
      const barTrackW = box.width - 96;
      const barFillW = Math.max(0, Math.round((barTrackW * barPct) / 100));
      const barFill = isWorking
        ? 'url(#snap-rainbow-bar)'
        : barPct > 75
          ? '#f59e0b'
          : '#64748b';
      const roleColor =
        m.responsibility === 'commander'
          ? '#0f172a'
          : m.responsibility === 'planner'
            ? '#059669'
            : m.responsibility === 'reviewer'
              ? '#2563eb'
              : '#475569';
      const secondaryNote =
        m.reworkCount > 0
          ? `返工 ${m.reworkCount} 次`
          : m.deliveredFilesCount > 0
            ? `交付 ${m.deliveredFilesCount} 份`
            : '待产出';
      const secondaryColor =
        m.reworkCount > 0
          ? '#b45309'
          : m.deliveredFilesCount > 0
            ? '#047857'
            : palette.mutedText;

      return `<g transform="translate(${box.x}, ${box.y})">
        <rect width="${box.width}" height="${box.height}" rx="16" fill="${palette.cardBg}" stroke="${isWorking ? 'url(#snap-rainbow-bar)' : palette.cardBorder}" stroke-width="${isWorking ? '2.2' : '1.2'}" />
        <rect x="12" y="12" width="22" height="22" rx="7" fill="${roleColor}" opacity="${m.responsibility === 'commander' ? '1' : '0.14'}" />
        <circle cx="23" cy="23" r="4" fill="${m.responsibility === 'commander' ? '#ffffff' : roleColor}" />
        <text x="42" y="27" font-size="13" font-weight="600" fill="${palette.title}">${escapeXml(truncateChars(m.name, 9))}</text>
        <text x="${box.width - 12}" y="27" font-size="11" font-weight="600" text-anchor="end" fill="${statusMeta.color}">${escapeXml(statusMeta.label)}</text>
        <text x="12" y="54" font-size="11" fill="${palette.bodyText}">${escapeXml(line1)}</text>
        ${line2 ? `<text x="12" y="70" font-size="11" fill="${palette.bodyText}">${escapeXml(line2)}</text>` : ''}
        <line x1="12" y1="${box.height - 50}" x2="${box.width - 12}" y2="${box.height - 50}" stroke="${palette.divider}" stroke-width="1" />
        <text x="12" y="${box.height - 32}" font-size="11" fill="${palette.bodyText}" class="num">会话 ${m.messages.length}</text>
        <text x="${box.width - 12}" y="${box.height - 32}" font-size="11" text-anchor="end" fill="${secondaryColor}" class="num">${escapeXml(secondaryNote)}</text>
        <text x="12" y="${box.height - 13}" font-size="11" fill="${palette.mutedText}">上下文</text>
        <rect x="52" y="${box.height - 20}" width="${barTrackW}" height="6" rx="3" fill="${palette.trackBg}" />
        ${barFillW > 0 ? `<rect x="52" y="${box.height - 20}" width="${barFillW}" height="6" rx="3" fill="${barFill}" />` : ''}
        <text x="${box.width - 12}" y="${box.height - 13}" font-size="11" text-anchor="end" fill="${palette.bodyText}" class="num">${barPct}%</text>
      </g>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">
  <style>
    text {
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans SC", Arial, sans-serif;
    }
    .num {
      font-variant-numeric: lining-nums tabular-nums;
      font-feature-settings: "zero" 0;
    }
  </style>
  <defs>
    ${defsParts.join('\n    ')}
  </defs>
  <rect width="${totalW}" height="${totalH}" fill="url(#snap-canvas-bg)" />
  <rect y="${headerH}" width="${totalW}" height="${totalH - headerH}" fill="url(#snap-ambient-top)" />
  <rect y="${headerH}" width="${totalW}" height="${totalH - headerH}" fill="url(#snap-ambient-bottom)" />
  <rect width="${totalW}" height="${headerH}" fill="${palette.headerBg}" />
  <line x1="0" y1="${headerH}" x2="${totalW}" y2="${headerH}" stroke="${palette.headerBorder}" stroke-width="1" />
  <text x="24" y="26" font-size="14" font-weight="600" fill="${palette.title}">${escapeXml(team.name)}</text>
  <text x="24" y="44" font-size="11" fill="${palette.subtitle}" class="num">${escapeXml(modeLabel)} · 第 ${team.currentReworkRound + 1} 轮 · 已交付 ${doneCount}/${team.members.length} 位成员</text>
  <text x="${totalW - 24}" y="33" font-size="11" text-anchor="end" fill="${palette.mutedText}" class="num">画布快照 · ${escapeXml(now)}</text>
  <g transform="translate(0, ${headerH})">
    ${stageColsSvg}
    ${edgesSvg}
    ${reworkSvg}
    ${nodesSvg}
  </g>
</svg>`;
}

/**
 * Rasterizes an SVG vector snapshot string onto an HTML5 Canvas at high DPI (2x)
 * so users can preview and save it as a crisp PNG image.
 */
export async function renderSvgToCanvas(
  svgMarkup: string,
  canvas: HTMLCanvasElement,
  logicalWidth: number,
  logicalHeight: number,
  scale = 2,
): Promise<string> {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('无法初始化 Canvas 2D 上下文');
  }

  canvas.width = Math.round(logicalWidth * scale);
  canvas.height = Math.round(logicalHeight * scale);

  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('SVG 快照加载失败'));
      image.src = url;
    });

    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, logicalWidth, logicalHeight);
    ctx.drawImage(img, 0, 0, logicalWidth, logicalHeight);
    ctx.restore();

    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
