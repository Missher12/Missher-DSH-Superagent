import type { MemberResponsibility, WorkspaceExecutionMode } from './workbench.ts';

export interface DecomposedMemberPlan {
  id: string;
  name: string;
  responsibility: Exclude<MemberResponsibility, 'commander' | 'planner'>;
  instructions: string;
  dependsOn: string[];
}

export interface DecomposedCheckPlan {
  name: string;
  command: string;
}

export interface DecomposedTeamPlan {
  suggestedTitle: string;
  strategySummary: string;
  recommendedMode: WorkspaceExecutionMode;
  members: DecomposedMemberPlan[];
  interfaceChecks: DecomposedCheckPlan[];
}

const ALLOWED_ROLES = new Set<DecomposedMemberPlan['responsibility']>([
  'implementer',
  'reviewer',
  'manager',
]);

/**
 * Normalizes and validates an AI-generated team plan so IDs are unique,
 * roles are valid, dependencies reference only valid upstream nodes without cycles,
 * and member count stays within Superagent's 1..12 member budget.
 */
export function sanitizeDecomposedPlan(raw: unknown, fallbackTitle: string): DecomposedTeamPlan {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const suggestedTitle =
    typeof input.suggestedTitle === 'string' && input.suggestedTitle.trim()
      ? input.suggestedTitle.trim().slice(0, 60)
      : fallbackTitle.trim().slice(0, 60) || '新建团队任务';

  const strategySummary =
    typeof input.strategySummary === 'string' && input.strategySummary.trim()
      ? input.strategySummary.trim().slice(0, 240)
      : '已按目标拆解并行实施与独立验证环节。';

  const recommendedMode: WorkspaceExecutionMode =
    input.recommendedMode === 'serial_shared' ? 'serial_shared' : 'git_parallel';

  const rawMembers = Array.isArray(input.members) ? input.members : [];
  const usedIds = new Set<string>(['$commander', 'coordinator']);
  const staged: DecomposedMemberPlan[] = [];

  for (let i = 0; i < Math.min(rawMembers.length, 12); i++) {
    const item = rawMembers[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawName = typeof obj.name === 'string' ? obj.name.trim() : '';
    const rawInstructions =
      typeof obj.instructions === 'string' ? obj.instructions.trim() : '';
    if (!rawName || !rawInstructions) continue;

    let slug =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)
        : `member-${i + 1}`;
    if (!slug || usedIds.has(slug)) {
      slug = `member-${i + 1}`;
      let suffix = 2;
      while (usedIds.has(slug)) {
        slug = `member-${i + 1}-${suffix++}`;
      }
    }
    usedIds.add(slug);

    const roleCandidate = (obj.responsibility ?? obj.role) as DecomposedMemberPlan['responsibility'];
    const responsibility: DecomposedMemberPlan['responsibility'] = ALLOWED_ROLES.has(roleCandidate)
      ? roleCandidate
      : 'implementer';

    const rawDeps = Array.isArray(obj.dependsOn)
      ? obj.dependsOn.filter((d): d is string => typeof d === 'string' && d.trim().length > 0)
      : [];

    staged.push({
      id: slug,
      name: rawName.slice(0, 32),
      responsibility,
      instructions: rawInstructions.slice(0, 400),
      dependsOn: rawDeps,
    });
  }

  // A model may translate the reviewer's title while leaving its enum at the default.
  if (staged.length > 1 && !staged.some(member => member.responsibility === 'reviewer')) {
    const reviewer = staged.find(member => /审核|审查|复核|验证|验收|核对|review|verif|tester|quality/i.test(member.name));
    if (reviewer) reviewer.responsibility = 'reviewer';
  }
  // Enforce acyclic dependencies: a member can only depend on `coordinator` or earlier members
  const seenSoFar = new Set<string>(['coordinator']);
  const sanitizedMembers: DecomposedMemberPlan[] = staged.map((m) => {
    const validDeps = Array.from(
      new Set(m.dependsOn.filter((dep) => dep !== m.id && seenSoFar.has(dep))),
    );
    seenSoFar.add(m.id);
    return {
      ...m,
      dependsOn: validDeps.length > 0 ? validDeps : ['coordinator'],
    };
  });

  // Ensure reviewers depend on all implementers if they defaulted only to coordinator
  const implementerIds = sanitizedMembers
    .filter((m) => m.responsibility === 'implementer')
    .map((m) => m.id);

  const finalizedMembers = sanitizedMembers.map((m) => {
    if (
      m.responsibility === 'reviewer' &&
      implementerIds.length > 0 &&
      m.dependsOn.length === 1 &&
      m.dependsOn[0] === 'coordinator'
    ) {
      return { ...m, dependsOn: implementerIds };
    }
    return m;
  });

  const rawChecks = Array.isArray(input.interfaceChecks) ? input.interfaceChecks : [];
  const interfaceChecks: DecomposedCheckPlan[] = rawChecks
    .slice(0, 5)
    .flatMap((c) => {
      if (!c || typeof c !== 'object') return [];
      const obj = c as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name.trim() : '';
      const command = typeof obj.command === 'string' ? obj.command.trim() : '';
      if (!name || !command) return [];
      return [{ name: name.slice(0, 80), command: command.slice(0, 240) }];
    });

  return {
    suggestedTitle,
    strategySummary,
    recommendedMode,
    members: finalizedMembers,
    interfaceChecks,
  };
}
