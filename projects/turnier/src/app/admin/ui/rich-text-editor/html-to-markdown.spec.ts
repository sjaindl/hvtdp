import { marked } from 'marked';

import { htmlToMarkdown } from './html-to-markdown';

const toHtml = (markdown: string) =>
  marked.parse(markdown, { async: false, breaks: true, gfm: true }) as string;

describe('htmlToMarkdown', () => {
  it('separates paragraphs by a blank line and keeps line breaks', () => {
    expect(htmlToMarkdown('<p>Erster Absatz</p><p>Zeile 1<br>Zeile 2</p><p></p>')).toBe(
      'Erster Absatz\n\nZeile 1\nZeile 2'
    );
  });

  it('writes bold, italic and underline, also nested', () => {
    expect(
      htmlToMarkdown(
        '<p><strong>fett</strong>, <em>kursiv</em> und <u>unter<strong>strichen</strong></u></p>'
      )
    ).toBe('**fett**, *kursiv* und <u>unter**strichen**</u>');
  });

  it('keeps spaces at the edge of a mark outside the delimiters', () => {
    expect(htmlToMarkdown('<p>ein<strong> fettes </strong>Wort</p>')).toBe('ein **fettes** Wort');
    expect(htmlToMarkdown('<p>leer<em> </em>hier</p>')).toBe('leer hier');
  });

  it('escapes characters that Markdown would read as formatting', () => {
    expect(htmlToMarkdown('<p>2 * 3 = 6, a_b, &lt;tag&gt;, [x]</p>')).toBe(
      '2 \\* 3 = 6, a\\_b, \\<tag\\>, \\[x\\]'
    );
    expect(htmlToMarkdown('<p># kein Titel<br>- keine Liste<br>1. kein Punkt</p>')).toBe(
      '\\# kein Titel\n\\- keine Liste\n1\\. kein Punkt'
    );
  });

  it('writes headings, h1 as h2', () => {
    expect(htmlToMarkdown('<h1>Groß</h1><h2>Ablauf</h2><h3>Detail</h3>')).toBe(
      '## Groß\n\n## Ablauf\n\n### Detail'
    );
  });

  it('writes bullet, numbered and nested lists', () => {
    expect(
      htmlToMarkdown(
        '<ul><li><p>Eins</p></li><li><p>Zwei</p><ol><li><p>a</p></li><li><p>b</p></li></ol></li></ul>'
      )
    ).toBe('- Eins\n- Zwei\n  1. a\n  2. b');
    expect(htmlToMarkdown('<ol start="3"><li>Drei</li><li>Vier</li></ol>')).toBe(
      '3. Drei\n4. Vier'
    );
  });

  it('survives the round trip through marked for everything the editor offers', () => {
    const markdown = [
      '## Ablauf',
      'Treffpunkt um **9:00**,\n*Anpfiff* um <u>9:30</u>.',
      '- Hallenschuhe\n- Trikots\n  - Heim\n  - Auswärts',
      '1. Gruppenphase\n2. Finale',
      'Preis: 5 \\* 2 €',
    ].join('\n\n');
    expect(htmlToMarkdown(toHtml(markdown))).toBe(markdown);
  });
});
