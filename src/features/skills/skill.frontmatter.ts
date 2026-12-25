import type { SkillFrontmatterFlags } from './skill.types.ts';

export interface ParsedFrontmatter {
  name?: string;
  description?: string;
  disableModelInvocation?: boolean;
  disableSlashCommand?: boolean;
}

const KEY_DISABLE_MODEL = 'disable-model-invocation';
const KEY_DISABLE_SLASH = 'disable-slash-command';

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function parseYamlBoolean(value: string): boolean | undefined {
  const normalized = unquote(value).toLowerCase();
  if (normalized === 'true') return true;
  if (normalized === 'false') return false;
  return undefined;
}

interface FrontmatterSpan {
  eol: '\r\n' | '\n';
  blockStart: number;
  blockEnd: number;
}

function findFrontmatterSpan(markdown: string): FrontmatterSpan | null {
  const eol: '\r\n' | '\n' = markdown.includes('\r\n') ? '\r\n' : '\n';
  const openPrefix = `---${eol}`;
  if (!markdown.startsWith(openPrefix)) {
    return null;
  }

  const blockStart = openPrefix.length;
  const closePattern = new RegExp(`(?:^|${eol === '\r\n' ? '\\r\\n' : '\\n'})---(?=${eol === '\r\n' ? '\\r\\n' : '\\n'}|$)`);
  const rest = markdown.slice(blockStart);
  const match = closePattern.exec(rest);
  if (!match) {
    return null;
  }

  const blockEnd = blockStart + match.index;
  return { eol, blockStart, blockEnd };
}

/**
 * Parses minimal YAML frontmatter (`name`, `description`,
 * `disable-model-invocation`, `disable-slash-command`) from a SKILL.md file.
 * Supports single-line values, quoted strings, and block scalars (>, >-, |, |-).
 */
export function parseSkillFrontmatter(markdown: string): ParsedFrontmatter {
  const normalized = markdown.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return {};
  }

  const endIndex = normalized.indexOf('\n---', 4);
  if (endIndex === -1) {
    return {};
  }

  const block = normalized.slice(4, endIndex);
  const lines = block.split('\n');
  const result: ParsedFrontmatter = {};

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    // Skip indented continuation lines and comments at top level.
    if (!line.trim() || line.startsWith(' ') || line.startsWith('\t') || line.trim().startsWith('#')) {
      continue;
    }

    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!match) continue;

    const key = match[1];
    const rawValue = (match[2] ?? '').trim();

    if (key === KEY_DISABLE_MODEL) {
      const bool = parseYamlBoolean(rawValue);
      if (bool !== undefined) result.disableModelInvocation = bool;
      continue;
    }

    if (key === KEY_DISABLE_SLASH) {
      const bool = parseYamlBoolean(rawValue);
      if (bool !== undefined) result.disableSlashCommand = bool;
      continue;
    }

    if (key !== 'name' && key !== 'description') {
      continue;
    }

    if (rawValue === '>' || rawValue === '>-' || rawValue === '|' || rawValue === '|-') {
      const isLiteral = rawValue.startsWith('|');
      const bodyLines: string[] = [];
      let j = i + 1;
      while (j < lines.length) {
        const nextLine = lines[j] ?? '';
        if (!nextLine.trim()) {
          bodyLines.push('');
          j++;
          continue;
        }
        if (nextLine.startsWith(' ') || nextLine.startsWith('\t')) {
          bodyLines.push(nextLine.trim());
          j++;
          continue;
        }
        break;
      }
      i = j - 1;
      const joined = isLiteral
        ? bodyLines.join('\n').trim()
        : bodyLines
            .filter((part, idx, arr) => part !== '' || (idx > 0 && idx < arr.length - 1))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
      result[key] = joined;
    } else {
      result[key] = unquote(rawValue);
    }
  }

  return result;
}

/**
 * Losslessly patches `disable-model-invocation` and `disable-slash-command`
 * inside a SKILL.md frontmatter block while preserving all other keys,
 * comments, multiline scalars, line endings, and markdown body untouched.
 */
export function patchSkillFrontmatter(markdown: string, flags: SkillFrontmatterFlags): string {
  const span = findFrontmatterSpan(markdown);

  if (!span) {
    if (!flags.disableModelInvocation && !flags.disableSlashCommand) {
      return markdown;
    }
    const eol = markdown.includes('\r\n') ? '\r\n' : '\n';
    const headerLines: string[] = ['---'];
    if (flags.disableModelInvocation) headerLines.push(`${KEY_DISABLE_MODEL}: true`);
    if (flags.disableSlashCommand) headerLines.push(`${KEY_DISABLE_SLASH}: true`);
    headerLines.push('---');
    return `${headerLines.join(eol)}${eol}${markdown}`;
  }

  const { eol, blockStart, blockEnd } = span;
  const blockText = markdown.slice(blockStart, blockEnd);
  const rawLines = blockText ? blockText.split(eol) : [];
  const nextLines: string[] = [];

  let wroteModel = false;
  let wroteSlash = false;

  for (const line of rawLines) {
    if (!line.startsWith(' ') && !line.startsWith('\t') && !line.trim().startsWith('#')) {
      const match = /^([A-Za-z0-9_-]+):\s*/.exec(line);
      if (match) {
        const key = match[1];
        if (key === KEY_DISABLE_MODEL) {
          if (flags.disableModelInvocation && !wroteModel) {
            nextLines.push(`${KEY_DISABLE_MODEL}: true`);
            wroteModel = true;
          }
          continue;
        }
        if (key === KEY_DISABLE_SLASH) {
          if (flags.disableSlashCommand && !wroteSlash) {
            nextLines.push(`${KEY_DISABLE_SLASH}: true`);
            wroteSlash = true;
          }
          continue;
        }
      }
    }
    nextLines.push(line);
  }

  if (flags.disableModelInvocation && !wroteModel) {
    nextLines.push(`${KEY_DISABLE_MODEL}: true`);
  }
  if (flags.disableSlashCommand && !wroteSlash) {
    nextLines.push(`${KEY_DISABLE_SLASH}: true`);
  }

  const nextBlock = nextLines.join(eol);
  return `${markdown.slice(0, blockStart)}${nextBlock}${markdown.slice(blockEnd)}`;
}
