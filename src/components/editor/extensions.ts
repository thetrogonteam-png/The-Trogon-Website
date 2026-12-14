'use client';
import { Node, Extension, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Slice, Fragment, type Node as PMNode, type Schema } from '@tiptap/pm/model';
import { ReactNodeViewRenderer } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import { FigureView, GalleryView, EmbedView, FileView, FootnoteView } from './NodeViews';

const stopInputs = { stopEvent: ({ event }: { event: Event }) => ['INPUT', 'TEXTAREA', 'BUTTON'].includes((event.target as HTMLElement)?.tagName) };

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    trogon: {
      insertFigure: (a: { src: string; alt?: string; caption?: string }) => ReturnType;
      insertGallery: (a: { images: { src: string; alt?: string }[] }) => ReturnType;
      insertEmbed: (url: string) => ReturnType;
      insertFile: (a: { url: string; name: string; size: string }) => ReturnType;
      insertFootnote: (note: string) => ReturnType;
      togglePullQuote: () => ReturnType;
      insertQuestions: () => ReturnType;
      insertSignOff: () => ReturnType;
    };
  }
}

/** Image with caption. size: normal | wide. page: true for imported page scans. */
export const Figure = Node.create({
  name: 'figure', group: 'block', atom: true, draggable: true,
  addAttributes() {
    return { src: { default: null }, alt: { default: '' }, caption: { default: '' }, size: { default: 'normal' }, page: { default: false } };
  },
  parseHTML() {
    return [
      {
        tag: 'figure', getAttrs: el => {
          const f = el as HTMLElement;
          if (f.classList.contains('gallery')) return false;
          const img = f.querySelector('img'); if (!img) return false;
          return { src: img.getAttribute('src'), alt: img.getAttribute('alt') || '', caption: f.querySelector('figcaption')?.textContent || '', size: f.classList.contains('fig-wide') ? 'wide' : 'normal', page: f.classList.contains('page') };
        },
      },
      { tag: 'img[src]', getAttrs: el => ({ src: (el as HTMLElement).getAttribute('src'), alt: (el as HTMLElement).getAttribute('alt') || '' }) },
    ];
  },
  renderHTML({ node }) {
    const { src, alt, caption, size, page } = node.attrs;
    const cls = `fig fig-${size}${page ? ' page' : ''}`;
    return caption ? ['figure', { class: cls }, ['img', { src, alt }], ['figcaption', {}, caption]] : ['figure', { class: cls }, ['img', { src, alt }]];
  },
  addNodeView() { return ReactNodeViewRenderer(FigureView, stopInputs); },
  addCommands() { return { insertFigure: a => ({ commands }) => commands.insertContent({ type: this.name, attrs: a }) }; },
});

export const Gallery = Node.create({
  name: 'gallery', group: 'block', atom: true, draggable: true,
  addAttributes() { return { images: { default: [] }, caption: { default: '' } }; },
  parseHTML() {
    return [{ tag: 'figure.gallery', getAttrs: el => ({
      images: [...(el as HTMLElement).querySelectorAll('img')].map(i => ({ src: i.getAttribute('src'), alt: i.getAttribute('alt') || '' })),
      caption: (el as HTMLElement).querySelector('figcaption')?.textContent || '',
    }) }];
  },
  renderHTML({ node }) {
    const imgs = (node.attrs.images as { src: string; alt: string }[]).map(i => ['img', { src: i.src, alt: i.alt || '' }]);
    return ['figure', { class: 'gallery' }, ...imgs, ...(node.attrs.caption ? [['figcaption', {}, node.attrs.caption]] : [])] as any;
  },
  addNodeView() { return ReactNodeViewRenderer(GalleryView, stopInputs); },
  addCommands() { return { insertGallery: a => ({ commands }) => commands.insertContent({ type: this.name, attrs: a }) }; },
});

export const PullQuote = Node.create({
  name: 'pullQuote', group: 'block', content: 'inline*', defining: true,
  parseHTML() { return [{ tag: 'aside.pullquote' }]; },
  renderHTML({ HTMLAttributes }) { return ['aside', mergeAttributes(HTMLAttributes, { class: 'pullquote' }), 0]; },
  // Enter ends the pull quote and continues with a normal paragraph.
  addKeyboardShortcuts() {
    return { Enter: ({ editor }) => editor.isActive(this.name) ? editor.chain().splitBlock().setNode('paragraph').run() : false };
  },
  addCommands() {
    return { togglePullQuote: () => ({ commands, editor }) => editor.isActive(this.name) ? commands.setNode('paragraph') : commands.setNode(this.name) };
  },
});

/** The "Questions & Feedback" box from the print layout: a teal box of questions for readers. */
export const QuestionsBox = Node.create({
  name: 'questionsBox', group: 'block', content: 'paragraph+', defining: true, isolating: true,
  parseHTML() { return [{ tag: 'aside.qf' }]; },
  renderHTML({ HTMLAttributes }) { return ['aside', mergeAttributes(HTMLAttributes, { class: 'qf' }), 0]; },
  addCommands() {
    return { insertQuestions: () => ({ commands }) => commands.insertContent({ type: this.name, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Write a question for readers here.' }] }] }) };
  },
});
/** The closing note ("As always, let us know…  Sincerely, The Trogon"). */
export const SignOff = Node.create({
  name: 'signOff', group: 'block', content: 'paragraph+', defining: true, isolating: true,
  parseHTML() { return [{ tag: 'aside.signoff' }]; },
  renderHTML({ HTMLAttributes }) { return ['aside', mergeAttributes(HTMLAttributes, { class: 'signoff' }), 0]; },
  addCommands() { return { insertSignOff: () => ({ commands }) => commands.insertContent(SIGN_OFF_JSON) }; },
});
export const SIGN_OFF_JSON = { type: 'signOff', content: [
  { type: 'paragraph', content: [{ type: 'text', text: 'As always, let us know your ' }, { type: 'text', marks: [{ type: 'bold' }], text: 'answers' }, { type: 'text', text: ' or any ' }, { type: 'text', marks: [{ type: 'bold' }], text: 'comments' }, { type: 'text', text: ', ' }, { type: 'text', marks: [{ type: 'bold' }], text: 'questions' }, { type: 'text', text: ', or ' }, { type: 'text', marks: [{ type: 'bold' }], text: 'concerns' }, { type: 'text', text: ' you might have by emailing ' }, { type: 'text', marks: [{ type: 'bold' }, { type: 'link', attrs: { href: 'mailto:thetrogonteam@gmail.com' } }], text: 'thetrogonteam@gmail.com' }, { type: 'text', text: '. If your email’s good enough, it might even be mentioned in next week’s issue!' }] },
  { type: 'paragraph', content: [{ type: 'text', text: 'Have a good rest of your week!' }] },
  { type: 'paragraph', content: [{ type: 'text', text: 'Sincerely,' }] },
  { type: 'paragraph', content: [{ type: 'text', text: 'The Trogon' }] },
] };

const INDENT = '\u00a0\u00a0\u00a0';
/** Gives a pasted paragraph exactly three spaces at the start (replacing any spaces or tabs it came with). */
function indentParagraph(p: PMNode, schema: Schema): PMNode {
  if (!p.textContent.trim()) return p;
  const kids: PMNode[] = []; let trimmed = false;
  p.forEach(child => {
    if (!trimmed && child.isText) {
      const t = child.text!.replace(/^[\s\u00a0\t]+/, ''); trimmed = t.length > 0 || trimmed;
      if (t) kids.push(schema.text(t, child.marks)); return;
    }
    if (!trimmed && !child.isText) trimmed = true;
    kids.push(child);
  });
  return p.type.create(p.attrs, [schema.text(INDENT), ...kids], p.marks);
}

/** Pressing Enter in a normal paragraph starts the next one with a three-space indent, like the print layout.
    (The first paragraph isn't indented.) Pasted text: every normal paragraph gets the indent, including the first.
    Headings, quotes, lists and boxes are left alone. */
export const ParagraphIndent = Extension.create({
  name: 'paragraphIndent', priority: 1000,
  addProseMirrorPlugins() {
    return [new Plugin({
      key: new PluginKey('pasteIndent'),
      props: {
        transformPasted: (slice, view) => {
          // only when the paste is whole paragraphs, or lands at the start of an empty line (not a few words mid-sentence)
          const { $from } = view.state.selection;
          const blocks: PMNode[] = []; slice.content.forEach(n => blocks.push(n));
          const allInline = blocks.every(n => n.isInline);
          if (allInline) {
            const atEmptyLine = $from.parent.type.name === 'paragraph' && $from.depth === 1 && !$from.parent.textContent.trim();
            if (!atEmptyLine || !blocks.some(n => n.isText && n.text!.trim())) return slice;
            const para = indentParagraph(view.state.schema.nodes.paragraph.create(null, blocks), view.state.schema);
            return new Slice(para.content, slice.openStart, slice.openEnd);
          }
          // if the first pasted paragraph joins text already on the line, it isn't a new paragraph: leave it
          const joinsText = slice.openStart > 0 && $from.parent.type.name === 'paragraph' && $from.parentOffset > 0;
          const mapped = blocks.map((n, i) => (n.type.name === 'paragraph' && !(i === 0 && joinsText) ? indentParagraph(n, view.state.schema) : n));
          return new Slice(Fragment.from(mapped), slice.openStart, slice.openEnd);
        },
      },
    })];
  },
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.parent.type.name !== 'paragraph' || $from.depth !== 1) return false; // lists, quotes, boxes keep normal Enter
        // The first paragraph of the article isn't indented: only indent once some paragraph above already has text.
        let textAbove = $from.parent.textContent.trim().length > 0;
        if (!textAbove) editor.state.doc.nodesBetween(0, $from.before(1), n => { if (n.type.name === 'paragraph' && n.textContent.trim()) textAbove = true; return !textAbove; });
        return textAbove ? editor.chain().splitBlock().insertContent('\u00a0\u00a0\u00a0').run() : editor.commands.splitBlock();
      },
    };
  },
});

/** YouTube, X posts, Datawrapper/Flourish charts, Google Maps, Vimeo, Spotify. */
export const Embed = Node.create({
  name: 'embed', group: 'block', atom: true, draggable: true,
  addAttributes() { return { url: { default: '' } }; },
  parseHTML() { return [{ tag: 'div.embed[data-url]', getAttrs: el => ({ url: (el as HTMLElement).getAttribute('data-url') }) }]; },
  renderHTML({ node }) { return ['div', { class: 'embed', 'data-url': node.attrs.url }]; },
  addNodeView() { return ReactNodeViewRenderer(EmbedView, stopInputs); },
  addCommands() { return { insertEmbed: url => ({ commands }) => commands.insertContent({ type: this.name, attrs: { url } }) }; },
});

/** Downloadable attachment, e.g. a research paper PDF. */
export const FileAttachment = Node.create({
  name: 'fileAttachment', group: 'block', atom: true, draggable: true,
  addAttributes() { return { url: { default: '' }, name: { default: '' }, size: { default: '' } }; },
  parseHTML() { return [{ tag: 'div.file[data-url]', getAttrs: el => { const e = el as HTMLElement; return { url: e.getAttribute('data-url'), name: e.getAttribute('data-name') || '', size: e.getAttribute('data-size') || '' }; } }]; },
  renderHTML({ node }) { return ['div', { class: 'file', 'data-url': node.attrs.url, 'data-name': node.attrs.name, 'data-size': node.attrs.size }]; },
  addNodeView() { return ReactNodeViewRenderer(FileView, stopInputs); },
  addCommands() { return { insertFile: a => ({ commands }) => commands.insertContent({ type: this.name, attrs: a }) }; },
});

/** Inline footnote; numbered automatically and listed under "Notes" on the article page. */
export const Footnote = Node.create({
  name: 'footnote', group: 'inline', inline: true, atom: true,
  addAttributes() { return { note: { default: '' } }; },
  parseHTML() { return [{ tag: 'sup.fn', getAttrs: el => ({ note: (el as HTMLElement).getAttribute('data-note') || '' }) }]; },
  renderHTML({ node }) { return ['sup', { class: 'fn', 'data-note': node.attrs.note }, '*']; },
  addNodeView() { return ReactNodeViewRenderer(FootnoteView, stopInputs); },
  addCommands() { return { insertFootnote: note => ({ commands }) => commands.insertContent({ type: this.name, attrs: { note } }) }; },
});

export const extensions = (placeholder = 'Start writing…') => [
  StarterKit.configure({
    heading: { levels: [2, 3, 4] },
    code: false, codeBlock: false,
    link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener noreferrer' } },
  }),
  // The placeholder shows in the first empty paragraph (new drafts start with the template below it).
  Placeholder.configure({ placeholder: ({ pos }) => (pos === 0 ? placeholder : ''), showOnlyCurrent: false }),
  Figure, Gallery, PullQuote, Embed, FileAttachment, Footnote, QuestionsBox, SignOff, ParagraphIndent,
];
