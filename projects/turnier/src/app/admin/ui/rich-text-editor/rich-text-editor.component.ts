import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  forwardRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { Editor } from '@tiptap/core';
import { Placeholder } from '@tiptap/extensions';
import StarterKit from '@tiptap/starter-kit';
import { marked } from 'marked';

import { htmlToMarkdown } from './html-to-markdown';

type Format = 'bold' | 'italic' | 'underline' | 'bulletList' | 'orderedList';
/** Kind of the current block: a paragraph or a heading level. */
type Block = 'paragraph' | '2' | '3';

interface ToolbarState {
  active: Record<Format, boolean>;
  block: Block;
  canUndo: boolean;
  canRedo: boolean;
}

const IDLE: ToolbarState = {
  active: {
    bold: false,
    italic: false,
    underline: false,
    bulletList: false,
    orderedList: false,
  },
  block: 'paragraph',
  canUndo: false,
  canRedo: false,
};

/**
 * WYSIWYG editor for Markdown texts (TipTap): paragraphs, headings, lists, bold, italic, underline.
 * Use it with ngModel; the value stays Markdown (underline as `<u>`), rendered on the public site with
 * `marked`. Enter starts a new paragraph, Shift+Enter a line break.
 */
@Component({
  selector: 'app-rich-text-editor',
  templateUrl: './rich-text-editor.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RichTextEditorComponent),
      multi: true,
    },
  ],
})
export class RichTextEditorComponent implements ControlValueAccessor {
  /** id of the element that labels the text (e.g. the field's `<label>`). */
  readonly labelledBy = input<string | null>(null);
  readonly placeholder = input('');

  readonly state = signal(IDLE);
  readonly disabled = signal(false);

  readonly blocks: { value: Block; label: string }[] = [
    { value: 'paragraph', label: 'Text' },
    { value: '2', label: 'Überschrift groß' },
    { value: '3', label: 'Überschrift klein' },
  ];

  readonly buttons: { format: Format; icon: string; label: string; shortcut?: string }[] = [
    { format: 'bold', icon: 'format_bold', label: 'Fett', shortcut: 'B' },
    { format: 'italic', icon: 'format_italic', label: 'Kursiv', shortcut: 'I' },
    { format: 'underline', icon: 'format_underlined', label: 'Unterstrichen', shortcut: 'U' },
    { format: 'bulletList', icon: 'format_list_bulleted', label: 'Aufzählung' },
    { format: 'orderedList', icon: 'format_list_numbered', label: 'Nummerierte Liste' },
  ];

  private content = viewChild.required<ElementRef<HTMLElement>>('content');
  private editor: Editor | null = null;
  /** Value written before the editor exists. */
  private pending = '';
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  constructor() {
    afterNextRender(() => {
      const labelledBy = this.labelledBy();
      this.editor = new Editor({
        element: this.content().nativeElement,
        extensions: [
          StarterKit.configure({
            blockquote: false,
            code: false,
            codeBlock: false,
            horizontalRule: false,
            link: false,
            strike: false,
            heading: { levels: [2, 3] },
          }),
          Placeholder.configure({ placeholder: this.placeholder() }),
        ],
        content: toHtml(this.pending),
        editable: !this.disabled(),
        editorProps: {
          attributes: {
            class: 'prose-hv min-h-[140px] px-3.5 py-3 focus:outline-hidden',
            role: 'textbox',
            'aria-multiline': 'true',
            ...(labelledBy ? { 'aria-labelledby': labelledBy } : {}),
          },
        },
        onUpdate: ({ editor }) => this.onChange(htmlToMarkdown(editor.getHTML())),
        onBlur: () => this.onTouched(),
        onTransaction: ({ editor }) => this.state.set(toolbarState(editor)),
      });
      this.state.set(toolbarState(this.editor));
    });
    inject(DestroyRef).onDestroy(() => this.editor?.destroy());
  }

  toggle(format: Format) {
    const chain = this.editor?.chain().focus();
    if (!chain) return;
    switch (format) {
      case 'bold':
        chain.toggleBold().run();
        break;
      case 'italic':
        chain.toggleItalic().run();
        break;
      case 'underline':
        chain.toggleUnderline().run();
        break;
      case 'bulletList':
        chain.toggleBulletList().run();
        break;
      case 'orderedList':
        chain.toggleOrderedList().run();
        break;
    }
  }

  setBlock(block: Block) {
    const chain = this.editor?.chain().focus();
    if (!chain) return;
    if (block === 'paragraph') chain.setParagraph().run();
    else chain.setHeading({ level: Number(block) as 2 | 3 }).run();
  }

  undo() {
    this.editor?.chain().focus().undo().run();
  }

  redo() {
    this.editor?.chain().focus().redo().run();
  }

  writeValue(value: string | null) {
    const markdown = value ?? '';
    if (!this.editor) {
      this.pending = markdown;
      return;
    }
    // Our own changes come back unchanged; resetting the content would move the cursor.
    if (htmlToMarkdown(this.editor.getHTML()) === markdown) return;
    // A loaded value is the starting point, not an edit: keep it out of the undo history.
    this.editor
      .chain()
      .command(({ tr }) => {
        tr.setMeta('addToHistory', false);
        return true;
      })
      .setContent(toHtml(markdown), { emitUpdate: false })
      .run();
  }

  registerOnChange(fn: (value: string) => void) {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void) {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean) {
    this.disabled.set(disabled);
    this.editor?.setEditable(!disabled);
  }
}

function toHtml(markdown: string): string {
  return markdown
    ? (marked.parse(markdown, { async: false, breaks: true, gfm: true }) as string)
    : '';
}

function toolbarState(editor: Editor): ToolbarState {
  return {
    active: {
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      bulletList: editor.isActive('bulletList'),
      orderedList: editor.isActive('orderedList'),
    },
    block: editor.isActive('heading', { level: 2 })
      ? '2'
      : editor.isActive('heading', { level: 3 })
        ? '3'
        : 'paragraph',
    canUndo: editor.can().undo(),
    canRedo: editor.can().redo(),
  };
}
