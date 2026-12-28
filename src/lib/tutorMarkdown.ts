/** The few parts of a HAST node this file needs. */
interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

/**
 * Socrates is told to write maths as \( … \) and \[ … \], but remark-math only
 * reads $ … $ and $$ … $$. Code is left alone.
 */
export const normalizeMath = (markdown: string) =>
  markdown
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, i) =>
      i % 2
        ? part
        : part
            .replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => `\n\n$$$$\n${tex.trim()}\n$$$$\n\n`)
            .replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => `$${tex.trim()}$`),
    )
    .join('');

const textOf = (node: HastNode): string => node.value ?? (node.children ?? []).map(textOf).join('');

const blocks = (node: HastNode): HastNode[] =>
  (node.children ?? []).flatMap((child) =>
    child.type === 'element' && ['p', 'li'].includes(child.tagName ?? '')
      ? [child, ...blocks(child)]
      : blocks(child),
  );

/** Wraps the last question of a reply in <mark>, from the start of its sentence. */
export const rehypeMarkQuestion = () => (tree: HastNode) => {
  const block = blocks(tree)
    .reverse()
    .find((b) => textOf(b).trimEnd().endsWith('?') && !(b.children ?? []).some((c) => c.tagName === 'p'));
  if (!block?.children) return;

  const before = [...block.children];
  const question: HastNode[] = [];
  while (before.length) {
    const node = before.pop()!;
    if (node.type === 'text') {
      // The end of the sentence before the question: ". ", "! ", "? " or ": ".
      const ends = [...(node.value ?? '').matchAll(/[.!?:]\s+(?=\S)/g)];
      const last = ends[ends.length - 1];
      if (last) {
        const cut = last.index! + last[0].length;
        before.push({ type: 'text', value: node.value!.slice(0, cut) });
        question.unshift({ type: 'text', value: node.value!.slice(cut) });
        break;
      }
    }
    question.unshift(node);
  }
  block.children = [
    ...before,
    { type: 'element', tagName: 'mark', properties: { className: ['question-mark'] }, children: question },
  ];
};
