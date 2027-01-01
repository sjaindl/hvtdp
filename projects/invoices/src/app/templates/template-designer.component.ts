import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Editor } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { FontSize, TextStyle } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';

import { ToastService } from '@hvtdp/ui/toast/toast.service';
import { TemplateApiService } from '../shared/template-api.service';
import {
  InvoiceTemplate,
  TEMPLATE_KINDS,
  TemplateFont,
  TemplatePage,
} from '../shared/template.model';
import { openInTab } from '../shared/open-in-tab';
import { DEFAULT_PAGE, PAGE_LIMITS, clampPage } from './page-setup';
import { PLACEHOLDER_GROUPS } from './placeholders';
import { STARTER_FOOTER, STARTER_HTML } from './starter-template';
import { ITEMS_PARTS, ItemsPart, ItemsTable, Placeholder, hasItemsTable } from './template-nodes';

type Part = 'body' | 'footer';
type Align = 'left' | 'center' | 'right';
/** Loading the template, then ready to edit (and saving or activating), or it couldn't be loaded. */
type Status = 'loading' | 'failed' | 'ready' | 'saving';

/** Images go into the template as data: URIs; bigger ones make every PDF heavy. */
const MAX_IMAGE = 5_000_000;
const FONT_SIZES = ['8pt', '9pt', '10pt', '11pt', '12pt', '14pt', '16pt', '20pt', '24pt'];

/** Mirrors `FONTS` of the Strapi repo's html-template.js. */
const FONT_FAMILIES: Record<TemplateFont, string> = {
  sans: 'Arial, "Liberation Sans", Helvetica, sans-serif',
  serif: '"Times New Roman", "Liberation Serif", Times, serif',
  narrow: '"Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif',
};

/**
 * Pasted HTML keeps only inline raster images within the size limit (Strapi drops other sources on save, the PDF
 * would silently lack them).
 */
function pastedHtml(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const image of Array.from(doc.querySelectorAll('img'))) {
    const src = image.getAttribute('src') ?? '';
    if (!/^data:image\/(png|jpeg|gif|webp);base64,/.test(src) || src.length > MAX_IMAGE * 1.37)
      image.remove();
  }
  return doc.body.innerHTML;
}

interface ToolbarState {
  part: Part;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  block: 'paragraph' | '1' | '2' | '3';
  align: Align;
  bulletList: boolean;
  orderedList: boolean;
  inTable: boolean;
  /** The hidden parts of the selected item table; null while it isn't selected. */
  itemsHidden: ItemsPart[] | null;
  fontSize: string;
  canUndo: boolean;
  canRedo: boolean;
}

const IDLE: ToolbarState = {
  part: 'body',
  bold: false,
  italic: false,
  underline: false,
  block: 'paragraph',
  align: 'left',
  bulletList: false,
  orderedList: false,
  inTable: false,
  itemsHidden: null,
  fontSize: '',
  canUndo: false,
  canRedo: false,
};

/**
 * The template designer: an A4 sheet with the template's body and footer as two TipTap editors (text, headings,
 * alignment, sizes, tables for the letterhead, images, placeholders as chips, the item table as one block) and the
 * page setup. Saves an HTML template (Strapi cleans and stores it, html-template.js), „Vorschau“ prints the unsaved
 * state with the newest invoice. `/vorlagen/neu?von=<documentId>` starts from another template (a Word template is
 * converted to HTML; its header and footer stay behind).
 */
@Component({
  selector: 'app-template-designer',
  templateUrl: './template-designer.component.html',
  styleUrl: './template-designer.component.css',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, RouterLink],
  host: { '(window:beforeunload)': 'warnOnUnload($event)' },
})
export class TemplateDesignerComponent {
  /** Route param; empty on `/vorlagen/neu`. */
  readonly documentId = input<string>();
  /** `?von=`: the template a new one starts from. */
  readonly von = input<string>();

  private templateApi = inject(TemplateApiService);
  private toast = inject(ToastService);
  private router = inject(Router);

  readonly groups = PLACEHOLDER_GROUPS;
  readonly itemsParts = ITEMS_PARTS;
  readonly fontSizes = FONT_SIZES;
  readonly limits = PAGE_LIMITS;
  readonly fonts: { value: TemplateFont; label: string }[] = [
    { value: 'sans', label: 'Arial' },
    { value: 'serif', label: 'Times New Roman' },
    { value: 'narrow', label: 'Arial Narrow' },
  ];
  readonly margins: { key: 'top' | 'right' | 'bottom' | 'left' | 'footer'; label: string }[] = [
    { key: 'top', label: 'Oben' },
    { key: 'bottom', label: 'Unten' },
    { key: 'left', label: 'Links' },
    { key: 'right', label: 'Rechts' },
    { key: 'footer', label: 'Fußzeile' },
  ];

  readonly status = signal<Status>('loading');
  /** Name and preview stay usable while saving. */
  readonly editable = computed(() => this.status() === 'ready' || this.status() === 'saving');
  readonly template = signal<InvoiceTemplate | null>(null);
  readonly state = signal<ToolbarState>(IDLE);
  readonly name = signal('');
  /** The page setup as typed; `refresh` puts it within the limits when a field is left. */
  readonly page = signal<TemplatePage>({ ...DEFAULT_PAGE });
  private readonly shownPage = computed(() => clampPage(this.page()));
  readonly sheetStyle = computed(() => {
    const { top, right, bottom, left, size, font } = this.shownPage();
    return {
      padding: `${top}mm ${right}mm ${bottom}mm ${left}mm`,
      'font-size': `${size}pt`,
      'font-family': FONT_FAMILIES[font],
    };
  });
  readonly footerStyle = computed(() => {
    const { right, left, size, font, footer } = this.shownPage();
    return {
      padding: `2mm ${right}mm 2mm ${left}mm`,
      'min-height': `${footer}mm`,
      'font-size': `${Math.max(6, size - 2)}pt`,
      'font-family': FONT_FAMILIES[font],
    };
  });

  private bodyHost = viewChild.required<ElementRef<HTMLElement>>('body');
  private footerHost = viewChild.required<ElementRef<HTMLElement>>('footer');
  private imageInput = viewChild.required<ElementRef<HTMLInputElement>>('image');
  private editors: Record<Part, Editor | null> = { body: null, footer: null };
  private part: Part = 'body';
  private destroyed = false;
  /** The draft as loaded or last saved (`draft()` as JSON); null until the editors exist. */
  private saved: string | null = null;

  constructor() {
    afterNextRender(() => void this.load());
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.editors.body?.destroy();
      this.editors.footer?.destroy();
    });
  }

  private async load() {
    let html = STARTER_HTML;
    let footer = STARTER_FOOTER;
    try {
      const documentId = this.documentId();
      const source = this.von();
      if (documentId) {
        const template = await this.templateApi.get(documentId);
        switch (template.kind) {
          case 'docx':
            // A Word template opens as a new HTML template.
            void this.router.navigate(['/vorlagen/neu'], {
              queryParams: { von: documentId },
              replaceUrl: true,
            });
            return;
          case 'html':
            break;
          default:
            throw new Error(`Unbekannte Vorlagenart ${template.kind satisfies never}`);
        }
        this.template.set(template);
        this.name.set(template.name);
        html = template.html ?? '';
        footer = template.footerHtml ?? '';
        this.page.set({ ...DEFAULT_PAGE, ...template.page });
      } else if (source) {
        const [original, content] = await Promise.all([
          this.templateApi.summary(source),
          this.templateApi.convert(source),
        ]);
        this.name.set(`${original.name} (${TEMPLATE_KINDS[original.kind].copySuffix})`);
        html = content.html;
        footer = content.footerHtml ?? '';
        this.page.set({ ...DEFAULT_PAGE, ...content.page });
      } else {
        this.name.set('Neue Vorlage');
      }
    } catch (error) {
      this.status.set('failed');
      this.toast.showError('Vorlage konnte nicht geladen werden', error);
      return;
    }
    // Left while loading: no editors that nothing destroys.
    if (this.destroyed) return;
    this.editors.body = this.createEditor(this.bodyHost().nativeElement, html, 'body', 'Vorlage');
    this.editors.footer = this.createEditor(
      this.footerHost().nativeElement,
      footer,
      'footer',
      'Fußzeile'
    );
    this.saved = JSON.stringify(this.draft());
    this.status.set('ready');
  }

  private createEditor(element: HTMLElement, content: string, part: Part, label: string) {
    return new Editor({
      element,
      extensions: [
        StarterKit.configure({
          code: false,
          codeBlock: false,
          blockquote: false,
          link: false,
          heading: { levels: [1, 2, 3] },
        }),
        TextStyle,
        FontSize,
        TextAlign.configure({ types: ['heading', 'paragraph'] }),
        TableKit.configure({ table: { resizable: true, cellMinWidth: 40 } }),
        Image.configure({
          allowBase64: true,
          resize: { enabled: true, alwaysPreserveAspectRatio: true, minWidth: 24, minHeight: 16 },
        }),
        Placeholder,
        ...(part === 'body' ? [ItemsTable] : []),
      ],
      content,
      editorProps: {
        transformPastedHTML: pastedHtml,
        attributes: {
          class: 'template-content',
          role: 'textbox',
          'aria-multiline': 'true',
          'aria-label': label,
          'data-testid': `template-${part}`,
        },
      },
      onFocus: () => {
        this.part = part;
        this.updateState();
      },
      onTransaction: () => this.updateState(),
    });
  }

  private get editor(): Editor | null {
    return this.editors[this.part];
  }

  private updateState() {
    const editor = this.editor;
    if (!editor) return;
    const heading = [1, 2, 3].find((level) => editor.isActive('heading', { level }));
    const align =
      (['center', 'right'] as const).find((value) => editor.isActive({ textAlign: value })) ??
      'left';
    this.state.set({
      part: this.part,
      bold: editor.isActive('bold'),
      italic: editor.isActive('italic'),
      underline: editor.isActive('underline'),
      block: heading ? (String(heading) as ToolbarState['block']) : 'paragraph',
      align,
      bulletList: editor.isActive('bulletList'),
      orderedList: editor.isActive('orderedList'),
      inTable: editor.isActive('table'),
      itemsHidden: editor.isActive('itemsTable')
        ? editor.getAttributes('itemsTable')['hide']
        : null,
      fontSize: (editor.getAttributes('textStyle')['fontSize'] as string | undefined) ?? '',
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    });
  }

  private chain() {
    return this.editor?.chain().focus();
  }

  toggle(format: 'bold' | 'italic' | 'underline' | 'bulletList' | 'orderedList') {
    const chain = this.chain();
    if (!chain) return;
    const commands = {
      bold: () => chain.toggleBold(),
      italic: () => chain.toggleItalic(),
      underline: () => chain.toggleUnderline(),
      bulletList: () => chain.toggleBulletList(),
      orderedList: () => chain.toggleOrderedList(),
    };
    commands[format]().run();
  }

  setBlock(block: string) {
    const chain = this.chain();
    if (!chain) return;
    if (block === 'paragraph') chain.setParagraph().run();
    else chain.setHeading({ level: Number(block) as 1 | 2 | 3 }).run();
  }

  align(value: Align) {
    this.chain()?.setTextAlign(value).run();
  }

  setFontSize(size: string) {
    const chain = this.chain();
    if (!chain) return;
    if (size) chain.setFontSize(size).run();
    else chain.unsetFontSize().run();
  }

  undo() {
    this.chain()?.undo().run();
  }

  redo() {
    this.chain()?.redo().run();
  }

  insertTable() {
    this.chain()?.insertTable({ rows: 2, cols: 2, withHeaderRow: false }).run();
  }

  table(action: 'addRowAfter' | 'addColumnAfter' | 'deleteRow' | 'deleteColumn' | 'deleteTable') {
    const chain = this.chain();
    if (chain) chain[action]().run();
  }

  insertRule() {
    this.chain()?.setHorizontalRule().run();
  }

  /** At the body's cursor (the button is off in the footer); once per template, not inside a table. */
  insertItems() {
    const editor = this.editors.body;
    if (!editor) return;
    if (hasItemsTable(editor.state.doc)) {
      this.toast.show('Die Vorlage hat schon eine Positionen-Tabelle.', 'error');
      return;
    }
    if (editor.isActive('table')) {
      this.toast.show('Die Positionen-Tabelle kann nicht in einer Tabelle stehen.', 'error');
      return;
    }
    editor.chain().focus().insertItemsTable().run();
  }

  /** Shows or hides a column or row of the selected item table. */
  toggleItemsPart(part: ItemsPart) {
    this.chain()?.toggleItemsPart(part).run();
    this.updateState();
  }

  insertPlaceholder(key: string, footerOnly = false) {
    if (footerOnly) this.part = 'footer';
    this.chain()?.insertPlaceholder(key).run();
    this.updateState();
  }

  pickImage() {
    this.imageInput().nativeElement.click();
  }

  imagePicked(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_IMAGE) {
      this.toast.show(`Das Bild ist zu groß (höchstens ${MAX_IMAGE / 1_000_000} MB).`, 'error');
      return;
    }
    // Into the editor the image was picked for, if it's still there when the file is read.
    const editor = this.editor;
    const reader = new FileReader();
    reader.onload = () => {
      if (this.destroyed || !editor || editor.isDestroyed) return;
      editor
        .chain()
        .focus()
        .setImage({ src: String(reader.result), alt: file.name })
        .run();
    };
    reader.readAsDataURL(file);
  }

  setPage<K extends keyof TemplatePage>(key: K, value: TemplatePage[K]) {
    this.page.update((page) => ({ ...page, [key]: value }));
  }

  /** After a field of the page setup was left: within the limits Strapi prints with. */
  refresh() {
    this.page.set(clampPage(this.page()));
  }

  private draft() {
    return {
      name: this.name(),
      html: this.editors.body?.getHTML() ?? '',
      footerHtml: this.editors.footer?.isEmpty ? '' : (this.editors.footer?.getHTML() ?? ''),
      page: this.page(),
    };
  }

  /** Changed since loaded or saved. */
  private dirty() {
    return this.saved !== null && JSON.stringify(this.draft()) !== this.saved;
  }

  /** `canDeactivate` of the designer's routes. */
  canLeave() {
    return !this.dirty() || confirm('Ungespeicherte Änderungen an der Vorlage verwerfen?');
  }

  warnOnUnload(event: BeforeUnloadEvent) {
    if (this.dirty()) event.preventDefault();
  }

  async preview() {
    try {
      const { html, footerHtml, page } = this.draft();
      await openInTab(window, () => this.templateApi.preview({ html, footerHtml, page }));
    } catch (error) {
      this.toast.showError('Vorschau fehlgeschlagen', error);
    }
  }

  /** Whether the draft was saved. */
  async save() {
    if (!this.name().trim()) {
      this.toast.show('Bitte einen Namen eingeben.', 'error');
      return false;
    }
    this.status.set('saving');
    try {
      const draft = this.draft();
      const saved = await this.templateApi.save(draft, this.template()?.documentId);
      this.template.set(saved);
      this.saved = JSON.stringify(draft);
      this.toast.show('Vorlage gespeichert');
      if (!this.documentId())
        void this.router.navigate(['/vorlagen', saved.documentId], { replaceUrl: true });
      return true;
    } catch (error) {
      this.toast.showError('Speichern fehlgeschlagen', error);
      return false;
    } finally {
      this.status.set('ready');
    }
  }

  /** Saves unsaved changes first: Strapi prints with the stored template. */
  async activate() {
    if (this.dirty() && !(await this.save())) return;
    const template = this.template();
    if (!template) return;
    this.status.set('saving');
    try {
      await this.templateApi.activate(template.documentId);
      this.template.update((current) => current && { ...current, active: true });
      this.toast.show(`„${template.name}“ ist jetzt die aktive Vorlage`);
    } catch (error) {
      this.toast.showError('Aktivieren fehlgeschlagen', error);
    } finally {
      this.status.set('ready');
    }
  }
}
