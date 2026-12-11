import type { SharedExtension, SharedExtensionDraft } from '../src/types';

export const AUDIT_EXTENSIONS_PROMPT = [
  '请盘点你当前账号环境下已经安装或配置的所有自定义工具、Skill（技能文档）以及自定义 Connector / MCP 服务（不要包含官方自带默认能力，也绝不要输出任何 API Key、Token、Cookie、密码等敏感凭证）。',
  '请严格仅用一个 ```json 代码块输出 JSON 数组（不要有多余说明），每一项格式如下：',
  '```json',
  '[',
  '  {',
  '    "kind": "skill",',
  '    "name": "技能名称",',
  '    "description": "一句话用途说明",',
  '    "skillContent": "完整的 SKILL.md 或核心指令步骤（若无详细文本可填简要流程）"',
  '  },',
  '  {',
  '    "kind": "mcp",',
  '    "name": "MCP 或 Connector 名称",',
  '    "description": "一句话用途说明",',
  '    "mcpUrl": "远程服务填 https://...，本地 VM 安装的工具留空",',
  '    "mcpTransport": "streamable-http | sse | stdio",',
  '    "mcpCommand": "若为 stdio/本地工具可填安装或启动命令（如 npx / 二进制路径），远程留空",',
  '    "mcpAuth": "oauth"',
  '  }',
  ']',
  '```',
  '如果当前没有安装任何自定义 Skill 或 MCP，请输出空数组 `[]`。',
].join('\n');

interface RawAuditItem {
  kind?: unknown;
  name?: unknown;
  description?: unknown;
  mcpUrl?: unknown;
  mcpTransport?: unknown;
  mcpAuth?: unknown;
  mcpCommand?: unknown;
  skillContent?: unknown;
}

export function parseAuditReply(
  replyText: string,
  accountId: string
): SharedExtensionDraft[] {
  const trimmed = replyText.trim();
  if (!trimmed) return [];

  let jsonCandidate = '';
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    jsonCandidate = fenced[1].trim();
  } else {
    const start = trimmed.indexOf('[');
    const end = trimmed.lastIndexOf(']');
    if (start !== -1 && end > start) {
      jsonCandidate = trimmed.slice(start, end + 1);
    }
  }

  if (!jsonCandidate) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonCandidate);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const results: SharedExtensionDraft[] = [];
  for (const raw of parsed) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as RawAuditItem;
    const kind = item.kind === 'mcp' || item.kind === 'skill' ? item.kind : null;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!kind || !name) continue;

    const description =
      typeof item.description === 'string' ? item.description.trim() : '';
    const mcpUrl =
      kind === 'mcp' && typeof item.mcpUrl === 'string' && item.mcpUrl.trim()
        ? item.mcpUrl.trim()
        : undefined;
    const mcpTransport =
      kind === 'mcp' &&
      (item.mcpTransport === 'streamable-http' ||
        item.mcpTransport === 'sse' ||
        item.mcpTransport === 'stdio')
        ? item.mcpTransport
        : kind === 'mcp'
          ? mcpUrl
            ? 'streamable-http'
            : 'stdio'
          : undefined;
    const mcpAuth =
      kind === 'mcp' &&
      (item.mcpAuth === 'oauth' || item.mcpAuth === 'api-key' || item.mcpAuth === 'none')
        ? item.mcpAuth
        : kind === 'mcp'
          ? mcpUrl
            ? 'oauth'
            : 'none'
          : undefined;
    const mcpCommand =
      kind === 'mcp' && typeof item.mcpCommand === 'string' && item.mcpCommand.trim()
        ? item.mcpCommand.trim()
        : undefined;
    const skillContent =
      kind === 'skill' && typeof item.skillContent === 'string'
        ? item.skillContent.trim()
        : undefined;

    results.push({
      kind,
      name,
      description,
      mcpUrl,
      mcpTransport,
      mcpAuth,
      mcpCommand,
      skillContent,
      installedAccountIds: [accountId],
      sourceAccountId: accountId,
    });
  }
  return results;
}

export function buildSyncPrompt(ext: SharedExtension): string {
  if (ext.kind === 'mcp') {
    if (ext.mcpUrl?.trim()) {
      const transportLabel =
        ext.mcpTransport === 'sse' ? 'remote SSE' : 'remote streamable HTTP';
      const authLabel =
        ext.mcpAuth === 'api-key'
          ? 'API Key / Bearer Token'
          : ext.mcpAuth === 'none'
            ? 'None'
            : 'OAuth';
      return [
        'Create a Custom Connector for a new remote MCP server, then connect to it:',
        `Name: ${ext.name}`,
        `Transport: ${transportLabel}`,
        `URL: ${ext.mcpUrl}`,
        `Auth: ${authLabel}`,
        ext.description ? `Purpose: ${ext.description}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    }

    return [
      `请帮我在你当前的云端环境中安装并配置同名本地 / stdio MCP 工具：「${ext.name}」`,
      ext.description ? `功能与版本说明：${ext.description}` : '',
      ext.mcpCommand ? `安装/启动方式参考：${ext.mcpCommand}` : '',
      '请你在当前环境中自动检索或安装该工具并完成 MCP 注册，配置完成后告诉我状态。',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `请帮我在你当前的环境中安装并保存以下自定义技能（Skill）：「${ext.name}」`,
    ext.description ? `用途说明：${ext.description}` : '',
    '请将下面完整的 SKILL.md 规则保存为持久化 Skill，并在后续对话中按此规范触发执行：',
    '```markdown',
    ext.skillContent?.trim() || `# ${ext.name}\n\n${ext.description}`,
    '```',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildBatchSyncPrompt(extensions: SharedExtension[]): string {
  const remoteMcps = extensions.filter(
    (e) => e.kind === 'mcp' && Boolean(e.mcpUrl?.trim())
  );
  const localMcps = extensions.filter(
    (e) => e.kind === 'mcp' && !e.mcpUrl?.trim()
  );
  const skills = extensions.filter((e) => e.kind === 'skill');

  const sections: string[] = [
    `请帮我批量在你当前账号环境中安装并配置以下 ${
      remoteMcps.length + localMcps.length + skills.length
    } 项扩展能力（如需 OAuth 授权或确认安装请提示我）：`,
  ];

  if (remoteMcps.length > 0) {
    sections.push(
      '',
      `### 一、远程 MCP / Custom Connectors（共 ${remoteMcps.length} 项）`
    );
    remoteMcps.forEach((ext, i) => {
      const transportLabel =
        ext.mcpTransport === 'sse' ? 'remote SSE' : 'remote streamable HTTP';
      const authLabel =
        ext.mcpAuth === 'api-key'
          ? 'API Key / Bearer Token'
          : ext.mcpAuth === 'none'
            ? 'None'
            : 'OAuth';
      sections.push(
        `${i + 1}. Name: ${ext.name}`,
        `   Transport: ${transportLabel}`,
        `   URL: ${ext.mcpUrl}`,
        `   Auth: ${authLabel}`,
        ...(ext.description ? [`   Purpose: ${ext.description}`] : [])
      );
    });
  }

  if (localMcps.length > 0) {
    sections.push(
      '',
      `### 本地 / VM 内置 MCP 工具（共 ${localMcps.length} 项，请在当前环境内安装并配置好）`
    );
    localMcps.forEach((ext, i) => {
      sections.push(
        `${i + 1}. 名称：${ext.name}`,
        ...(ext.description ? [`   说明：${ext.description}`] : []),
        ...(ext.mcpCommand ? [`   安装/启动方式：${ext.mcpCommand}`] : [])
      );
    });
  }

  if (skills.length > 0) {
    sections.push(
      '',
      `### 自定义 Skills（共 ${skills.length} 项，请保存为持久化 Skill）`
    );
    skills.forEach((ext, i) => {
      sections.push(
        `${i + 1}. Skill 名称：${ext.name}`,
        ...(ext.description ? [`   用途说明：${ext.description}`] : []),
        '```markdown',
        ext.skillContent?.trim() || `# ${ext.name}\n\n${ext.description}`,
        '```'
      );
    });
  }

  return sections.join('\n');
}
