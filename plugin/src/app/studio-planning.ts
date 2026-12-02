import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-llm'
import { planIssues } from '../teams/plan.ts'
import { LocalTaskError } from '../sources/local.ts'
import { z } from 'zod'
import type { HttpHost } from './http.ts'
import { sanitizeDecomposedPlan } from '../../studio/shared/plan.ts'

export async function decompose(ctx: Context, runtime: Pick<HttpHost, 'models'>, body: unknown, signal: AbortSignal) {
  const input = z
    .object({
      title: z.string().max(160),
      objective: z.string().trim().min(1).max(24000),
      workspaceName: z.string().max(1024).optional(),
      model: z.object({ provider: z.string(), model: z.string() }).optional(),
    })
    .parse(body)
  const catalog = await runtime.models(),
    m = input.model ?? catalog.taskDefault ?? catalog.default
  if (!m) throw new LocalTaskError('请先在 DSH 选择可用模型')
  const format = {
    suggestedTitle: '清单求和',
    strategySummary: '先实施，再独立核验',
    recommendedMode: 'serial_shared',
    members: [
      {
        id: 'build',
        name: '实施',
        responsibility: 'implementer',
        instructions: '根据输入制作目标文件',
        dependsOn: ['coordinator'],
      },
      {
        id: 'review',
        name: '独立审核',
        responsibility: 'reviewer',
        instructions: '从输入独立核对文件',
        dependsOn: ['build'],
      },
    ],
    interfaceChecks: [],
  }
  const instruction =
    '根据业务目标自主决定职责、人数和交付依赖。只输出一个 JSON 对象。示例仅说明字段格式：' +
    JSON.stringify(format) +
    '。成员上限 12。必须分别有执行者与独立审核者，responsibility 字段仅允许字面值 "implementer"、"manager"、"reviewer"。编排只供用户预览。'
  let problem = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    let text = ''
    const prompt = JSON.stringify({
      title: input.title,
      objective: input.objective,
      workspace: input.workspaceName,
    })
    for await (const chunk of ctx.llm.stream({
      provider: m.provider,
      model: m.model,
      system: instruction,
      signal,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: problem ? prompt + '\n请修正上一次方案的问题：' + problem : prompt },
          ],
        },
      ],
    })) {
      if (chunk.type === 'text-delta') text += chunk.text
      if (text.length > 100000) throw new LocalTaskError('模型方案过长，请缩小任务范围')
    }
    if (!text.trim()) throw new LocalTaskError('DSH 模型没有返回文本，请检查模型连接后重试')
    const first = text.indexOf('{'),
      last = text.lastIndexOf('}')
    if (first < 0 || last <= first) {
      problem = '需要 JSON 对象'
      continue
    }
    try {
      const raw = JSON.parse(text.slice(first, last + 1))
      const plan = sanitizeDecomposedPlan(raw.plan ?? raw, input.title)
      if (
        !plan.members.some((m) => m.responsibility === 'reviewer') ||
        !plan.members.some((m) => m.responsibility === 'implementer')
      ) {
        problem = '成员中至少应分别包含一个 implementer 和一个 reviewer，请保留正确的英文字段值'
        continue
      }
      const issues = planIssues(plan.members.map(member => ({
        ...member, dependencies: member.dependsOn.filter(id => id !== 'coordinator'),
      })))
      if (issues.length) {
        problem = issues.map(issue => issue.message).join('；')
        continue
      }
      return { plan }
    } catch {
      problem = 'JSON 格式无效，请返回完整对象'
    }
  }
  throw new LocalTaskError(problem + '。可重新拆解或手动编排。')
}
