export interface Token {
  text: string;
  type: 'text' | 'mention';
  link?: string;
}

export interface IMention {
  _id: string
  label: string
  link?: string
}

const MENTION_REGEX = /(?<![\w.])([@#][a-zA-Z0-9_](?:[a-zA-Z0-9._-]*[a-zA-Z0-9_])?)/g;

export function normalizeMentionLabel(value?: string): string {
  return (value ?? '').replace(/^[@#]/, '').trim();
}

export function extractMentionLabels(text: string): string[] {
  const regex = new RegExp(MENTION_REGEX.source, 'g');
  const labels = new Set<string>();
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match[1]?.startsWith('@')) {
      labels.add(normalizeMentionLabel(match[1]).toLowerCase());
    }
  }

  return Array.from(labels);
}

export function sanitizeMentionsForPayload(
  text: string,
  mentions?: Array<IMention & { avatar_url?: string }>,
): IMention[] {
  if (!mentions?.length || !text) return [];

  const activeLabels = new Set(extractMentionLabels(text));
  const seenIds = new Set<string>();
  const sanitized: IMention[] = [];

  for (const mention of mentions) {
    if (!mention?._id || seenIds.has(mention._id)) continue;
    const label = normalizeMentionLabel(mention.label);
    if (!label || !activeLabels.has(label.toLowerCase())) continue;

    seenIds.add(mention._id);
    sanitized.push({
      _id: mention._id,
      label,
      link: mention.link || `/@${label}`,
    });
  }

  return sanitized;
}

export function useMentionTokens(
  text: string,
  mentions?: IMention[],
) {
  const regex = new RegExp(MENTION_REGEX.source, 'g');

  const result: Token[] = [];
  let last = 0;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(text)) !== null) {
    if (m.index > last) {
      result.push({
        text: text.slice(last, m.index),
        type: 'text',
      });
    }

    const tokenText = m[1] ?? m[0];
    const label = normalizeMentionLabel(tokenText).toLowerCase();

    const mention = mentions?.find(
      (item) => normalizeMentionLabel(item.label).toLowerCase() === label,
    );

    result.push({
      text: tokenText,
      type: 'mention',
      link: mention?.link,
    });

    last = regex.lastIndex;
  }

  if (last < text.length) {
    result.push({
      text: text.slice(last),
      type: 'text',
    });
  }

  return result;
}
