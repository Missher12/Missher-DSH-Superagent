export type NavPage = 'workbench' | 'tasks' | 'workspaces' | 'settings' | 'help';

export type MemberResponsibility = 'commander' | 'planner' | 'implementer' | 'reviewer' | 'manager';

export type MemberStatus =
  | 'idle'
  | 'waiting'
  | 'running'
  | 'reviewing'
  | 'rework'
  | 'completed'
  | 'blocked'
  | 'stopped';

export type TeamPhase =
  | 'draft'
  | 'briefing'
  | 'planning'
  | 'working'
  | 'reviewing'
  | 'integrating'
  | 'reporting'
  | 'completed'
  | 'paused'
  | 'stopped';

export type WorkspaceExecutionMode = 'git_parallel' | 'serial_shared';

export type ReasoningEffort = 'low' | 'medium' | 'high';

export type PermissionMode = 'follow_dsh' | 'read_only' | 'workspace_write' | 'full_auto';

export interface ModelConfig {
  modelId: string;
  effort: ReasoningEffort;
}

export interface ToolCallTrace {
  id: string;
  toolName: string;
  summary: string;
  durationMs: number;
  status: 'ok' | 'error';
  outputSnippet?: string;
}

export interface SessionMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  senderLabel: string;
  timestamp: string;
  content: string;
  toolCalls?: ToolCallTrace[];
  deliverablePaths?: string[];
  handoffTarget?: string;
}

export interface TeamMember {
  id: string;
  name: string;
  responsibility: MemberResponsibility;
  instructions: string;
  parentId: string | null;
  dependencies: string[];
  status: MemberStatus;
  model: ModelConfig;
  displayModel?: { name: string; title: string };
  worktreeBranch?: string;
  lastTool?: string;
  deliveredFilesCount: number;
  reworkCount: number;
  contextPercent: number;
  updatedAt: string;
  messages: SessionMessage[];
}

export interface DeliverableFile {
  path: string;
  memberId: string;
  memberName: string;
  changeType: 'added' | 'modified' | 'report';
  linesAdded: number;
  linesRemoved: number;
  updatedAt: string;
  language: string;
  content: string;
}

export interface InterfaceCheck {
  id: string;
  name: string;
  command: string;
  status: 'passed' | 'failed' | 'pending';
  memberName: string;
  runAt: string;
  output: string;
}

export interface RoomMessage {
  id: string;
  fromName: string;
  toName?: string;
  kind: 'handoff' | 'review_return' | 'review_pass' | 'update' | 'supplement';
  timestamp: string;
  content: string;
  reason?: string;
}

export interface EventLogItem {
  id: string;
  timestamp: string;
  category: 'dispatch' | 'handoff' | 'review' | 'delivery' | 'recovery' | 'policy';
  title: string;
  detail: string;
  policyVersion?: string;
}

export interface ReworkArc {
  id: string;
  fromId: string;
  toId: string;
  count: number;
  reason: string;
  active: boolean;
}

export interface SourceDeliveryInfo {
  source: 'local' | 'github' | 'feishu' | 'mcp';
  targetLabel: string;
  state: 'sent' | 'pending' | 'retrying' | 'unreachable';
  error?: string;
}

export interface TeamProject {
  id: string;
  code: string;
  kind: 'team' | 'single';
  name: string;
  objective: string;
  phase: TeamPhase;
  executionMode: WorkspaceExecutionMode;
  workspaceName: string;
  directory: string;
  permission: PermissionMode;
  maxReworkRounds: number;
  currentReworkRound: number;
  pauseReason?: string;
  needsAction?: 'supplement' | 'review' | 'confirm';
  updatedAt: string;
  createdAt: string;
  defaultModel: ModelConfig;
  members: TeamMember[];
  reworkArcs: ReworkArc[];
  deliverables: DeliverableFile[];
  interfaceChecks: InterfaceCheck[];
  unverifiedNotes: string[];
  roomMessages: RoomMessage[];
  events: EventLogItem[];
  sourceDelivery?: SourceDeliveryInfo;
  finalSummary?: string;
}

export type BoardColumn = 'running' | 'attention' | 'queued' | 'waiting' | 'ended';

export interface WorkspaceItem {
  id: string;
  title: string;
  directory: string;
  isGitRepo: boolean;
  branch?: string;
  isRootTaskDir?: boolean;
  lastUsedAt: string;
}

export interface McpConnection {
  id: string;
  name: string;
  transport: 'stdio' | 'http';
  endpoint: string;
  enabled: boolean;
  allowedWorkspaceIds: string[];
  lastTestedAt?: string;
  testStatus?: 'idle' | 'ok' | 'error';
}

export interface SourceConnector {
  id: 'github' | 'feishu';
  name: string;
  enabled: boolean;
  collaborationMode: 'team' | 'single';
  autoAccept: boolean;
  bindingTarget: string;
  state: 'connected' | 'unconfigured' | 'paused';
}

export interface PromptTemplate {
  id: string;
  roleName: string;
  description: string;
  version: string;
  updatedAt: string;
  content: string;
  defaultContent: string;
  history: { version: string; updatedAt: string; note: string; content: string }[];
}

export interface AppSettings {
  defaultModel: ModelConfig;
  maxWorkers: number;
  defaultExecutionMode: WorkspaceExecutionMode;
  taskRootDir: string;
  defaultPermission: PermissionMode;
  maxReworkRounds: number;
  blockNativeSubagents: boolean;
  autoRetryTransient: boolean;
  mcpConnections: McpConnection[];
  connectors: SourceConnector[];
  prompts: PromptTemplate[];
}

export interface NewTaskDraft {
  kind: 'team' | 'single';
  title: string;
  objective: string;
  workspaceMode: 'independent' | 'existing';
  workspaceId: string;
  executionMode: WorkspaceExecutionMode;
  model: ModelConfig;
  permission: PermissionMode;
  maxReworkRounds: number;
  presetId: string;
  strategySummary?: string;
  aiGenerated?: boolean;
  customMembers: {
    id: string;
    name: string;
    responsibility: MemberResponsibility;
    instructions: string;
    dependsOn?: string[];
  }[];
  interfaceChecks?: { name: string; command: string }[];
}
