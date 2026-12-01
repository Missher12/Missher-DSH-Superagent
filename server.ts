import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { sanitizeDecomposedPlan } from './src/utils/decompose';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function createGenAIClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/decompose-plan', async (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const objective =
      typeof req.body?.objective === 'string' ? req.body.objective.trim() : '';
    const workspaceName =
      typeof req.body?.workspaceName === 'string' ? req.body.workspaceName.trim() : '';

    if (!objective) {
      res.status(400).json({
        error: '请先填写任务目标描述，再执行 AI 自动拆解。',
      });
      return;
    }

    const ai = createGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: '未检测到 GEMINI_API_KEY，请在 Settings > Secrets 面板配置后再试。',
      });
      return;
    }

    try {
      const prompt = [
        '请根据以下工程任务目标，拆解一份适合 DSH Superagent 多智能体团队协作的执行分工计划（不包含上游已固定的“总执行”与“策划”节点）。',
        title ? `用户填写的任务标题：${title}` : '',
        workspaceName ? `目标工作区：${workspaceName}` : '',
        `任务目标与约束：${objective}`,
        '',
        '拆解原则：',
        '1. 生成 3 到 5 名分工明确的执行与验证成员（其中至少包含 1 名 responsibility 为 "reviewer" 的独立验证成员，放在前置实施成员之后汇合）。',
        '2. 可并行开发的模块（如前端与后端、或不同子系统）应共同依赖 ["coordinator"]，以充分利用 Git 独立并行 worktree。',
        '3. 每名成员的 id 使用简短英文连字符标识（如 "impl-frontend"、"impl-backend"、"verify-qa"），dependsOn 只能引用 "coordinator" 或排列在它前面的成员 id，绝对不能产生循环依赖。',
        '4. 为独立验证阶段提供 1 到 3 条具体可执行的接口或构建验收命令（interfaceChecks）。',
        '5. 全程使用清晰、简洁的中文描述，禁止空泛口号。',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          systemInstruction:
            '你是 DSH Superagent 的资深研发架构师与团队策划，擅长将复杂软件需求拆解为边界清晰、可并行开发且可独立验收的多智能体 DAG 工作流。请严格返回 JSON。',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedTitle: {
                type: Type.STRING,
                description: '简短精准的中文任务标题（不超过24字）',
              },
              strategySummary: {
                type: Type.STRING,
                description: '1到2句中文拆解策略说明，说明为何这样划分并行分支与验证环节',
              },
              recommendedMode: {
                type: Type.STRING,
                description: '推荐执行方式：git_parallel 或 serial_shared',
              },
              members: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING, description: '简短唯一英文ID' },
                    name: { type: Type.STRING, description: '中文角色名称，如 前端实施、后端接口、独立验证' },
                    responsibility: {
                      type: Type.STRING,
                      description: '必须是 implementer、reviewer 或 manager 之一',
                    },
                    instructions: {
                      type: Type.STRING,
                      description: '具体职责、交付文件范围与边界约束（25-90字中文）',
                    },
                    dependsOn: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: '前置依赖成员 id 数组，首轮并行成员填写 ["coordinator"]',
                    },
                  },
                  required: ['id', 'name', 'responsibility', 'instructions', 'dependsOn'],
                },
              },
              interfaceChecks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING, description: '验收项名称' },
                    command: { type: Type.STRING, description: '终端验收命令' },
                  },
                  required: ['name', 'command'],
                },
              },
            },
            required: [
              'suggestedTitle',
              'strategySummary',
              'recommendedMode',
              'members',
              'interfaceChecks',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: '模型返回为空，请稍后重试。' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const plan = sanitizeDecomposedPlan(parsed, title);
      if (plan.members.length === 0) {
        res.status(502).json({ error: '未能生成有效的成员分工，请补充更具体的目标描述后重试。' });
        return;
      }

      res.json({ plan });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      if (status === 400 || status === 403 || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        res.status(status === 403 ? 403 : 400).json({
          error: 'API 密钥校验失败或权限不足，请在 Settings > Secrets 面板检查配置。',
        });
        return;
      }
      if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: '请求频率或配额达到上限，请稍后再试。',
        });
        return;
      }
      res.status(500).json({
        error: `AI 自动拆解失败：${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Superagent Studio server listening on http://localhost:${PORT}`);
  });
}

startServer();
