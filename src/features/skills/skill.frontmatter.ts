export interface ParsedFrontmatter {
  name?: string;
  description?: string;
}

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

/**
 * Parses minimal YAML frontmatter (name, description) from a SKILL.md file.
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
