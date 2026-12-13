/**
 * Turns the HTML of the rich-text editor back into Markdown: paragraphs, line breaks, headings, lists, bold,
 * italic and underline. Markdown has no underline, so it stays inline HTML (`<u>`), which `marked` passes
 * through. Anything else is reduced to its text.
 */
export function htmlToMarkdown(html: string): string {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  return blocks(body, '').join('\n\n');
}

const MARKS: Record<string, [string, string]> = {
  STRONG: ['**', '**'],
  B: ['**', '**'],
  EM: ['*', '*'],
  I: ['*', '*'],
  U: ['<u>', '</u>'],
};

/**
 * Block-level children as Markdown blocks; `indent` goes before every following line of a block (list items).
 * Inline content outside a paragraph (e.g. `<li>text</li>`) counts as one paragraph.
 */
function blocks(parent: Element, indent: string): string[] {
  const result: string[] = [];
  let run: Node[] = [];
  const paragraph = (nodes: Node[]) => {
    const text = inline(nodes);
    if (text) result.push(text.replace(/\n/g, `\n${indent}`));
  };
  for (const node of parent.childNodes) {
    const tag = node instanceof Element ? node.tagName : '';
    const isBlock = /^(P|UL|OL|H[1-6]|DIV|BLOCKQUOTE|PRE|SECTION|ARTICLE)$/.test(tag);
    if (!isBlock) {
      run.push(node);
      continue;
    }
    paragraph(run);
    run = [];
    const element = node as Element;
    if (tag === 'UL' || tag === 'OL') {
      result.push(list(element, indent));
    } else if (tag === 'P') {
      paragraph([...element.childNodes]);
    } else if (tag[0] === 'H') {
      const text = inline([...element.childNodes]);
      // h1 isn't offered by the editor: it would compete with the page's own heading.
      if (text)
        result.push(`${'#'.repeat(Math.max(2, Number(tag[1])))} ${text.replace(/\n/g, ' ')}`);
    } else {
      result.push(...blocks(element, indent));
    }
  }
  paragraph(run);
  return result;
}

function list(element: Element, indent: string): string {
  const ordered = element.tagName === 'OL';
  const start = Number(element.getAttribute('start') ?? 1) || 1;
  const items = [...element.children].filter((child) => child.tagName === 'LI');
  return items
    .map((item, index) => {
      const marker = ordered ? `${start + index}. ` : '- ';
      const inner = indent + ' '.repeat(marker.length);
      const content = blocks(item, inner)
        .map((block, i) => (i === 0 ? block : inner + block))
        .join('\n');
      return indent + marker + content;
    })
    .join('\n')
    .slice(indent.length);
}

/** Inline content: text, marks and line breaks; trimmed, lines without surrounding spaces. */
function inline(nodes: Node[]): string {
  return nodes
    .map(inlineNode)
    .join('')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .split('\n')
    .map(escapeLineStart)
    .join('\n');
}

function inlineNode(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escape((node.textContent ?? '').replace(/\s*\n\s*/g, ' '));
  }
  if (!(node instanceof Element)) return '';
  if (node.tagName === 'BR') return '\n';
  const content = [...node.childNodes].map(inlineNode).join('');
  const mark = MARKS[node.tagName];
  if (!mark) return content;
  // Delimiters must touch the text: "** bold**" isn't bold in Markdown.
  const [, lead, text, trail] = content.match(/^(\s*)([\s\S]*?)(\s*)$/)!;
  return text ? `${lead}${mark[0]}${text}${mark[1]}${trail}` : content;
}

/** Characters with an inline meaning in Markdown (GFM). */
function escape(text: string): string {
  return text.replace(/[\\*_`[\]<>~]/g, '\\$&');
}

/** Text at the start of a line that would turn it into a heading, list, quote or rule. */
function escapeLineStart(line: string): string {
  return line
    .replace(/^(#{1,6}|[>+]|-+|=+)(?=\s|$)/, '\\$1')
    .replace(/^(\d+)([.)])(?=\s|$)/, '$1\\$2');
}
