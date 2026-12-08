'use client';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { ask, upload, pickFiles } from './dialog';

export function FigureView({ node, updateAttributes, deleteNode, selected }: NodeViewProps) {
  const { src, alt, caption, size, page } = node.attrs;
  return (
    <NodeViewWrapper className={`nv fig-${size}`} data-drag-handle>
      <div className="nv-bar" contentEditable={false}>
        <button type="button" className={size === 'normal' ? 'on' : ''} onClick={() => updateAttributes({ size: 'normal' })}>Normal</button>
        <button type="button" className={size === 'wide' ? 'on' : ''} onClick={() => updateAttributes({ size: 'wide' })}>Wide</button>
        <button type="button" onClick={async () => { const a = await ask({ title: 'Image description', label: 'Alt text (describes the image for screen readers and search)', value: alt }); if (a !== null) updateAttributes({ alt: a }); }}>Alt text</button>
        <button type="button" onClick={async () => { const [f] = await pickFiles('image/*'); if (f) { const r = await upload(f); updateAttributes({ src: r.url }); } }}>Replace</button>
        <button type="button" onClick={deleteNode}>Remove</button>
      </div>
      <img src={src} alt={alt} style={{ display: 'block', width: '100%', outline: selected ? '2px solid var(--teal)' : undefined, border: page ? '1px solid var(--rule)' : undefined }} />
      <input className="cap" value={caption} placeholder="Add a caption (optional)" onChange={e => updateAttributes({ caption: e.target.value })} />
    </NodeViewWrapper>
  );
}

export function GalleryView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const images = node.attrs.images as { src: string; alt: string }[];
  return (
    <NodeViewWrapper className="nv" data-drag-handle>
      <div className="nv-bar" contentEditable={false}>
        <button type="button" onClick={async () => { const fs = await pickFiles('image/*', true); const ups = await Promise.all(fs.map(upload)); updateAttributes({ images: [...images, ...ups.map(u => ({ src: u.url, alt: '' }))] }); }}>Add photos</button>
        <button type="button" onClick={deleteNode}>Remove gallery</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }} contentEditable={false}>
        {images.map((im, i) => (
          <div key={i} style={{ position: 'relative' }}>
            <img src={im.src} alt={im.alt} style={{ width: '100%', aspectRatio: '3/2', objectFit: 'cover', display: 'block' }} />
            <button type="button" aria-label="Remove photo" onClick={() => updateAttributes({ images: images.filter((_, k) => k !== i) })}
              style={{ position: 'absolute', top: 6, left: 6, background: 'rgba(0,0,0,.7)', color: '#fff', border: 0, borderRadius: 4, cursor: 'pointer', font: '600 12px var(--sans)', padding: '3px 7px' }}>✕</button>
          </div>))}
      </div>
      <input className="cap" value={node.attrs.caption} placeholder="Gallery caption (optional)" onChange={e => updateAttributes({ caption: e.target.value })} />
    </NodeViewWrapper>
  );
}

const embedLabel = (url: string) => {
  try { const h = new URL(url).hostname.replace(/^www\./, '');
    if (/youtu/.test(h)) return 'YouTube video'; if (/(^|\.)x\.com$|twitter/.test(h)) return 'Post on X'; if (/datawrapper|flourish/.test(h)) return 'Chart';
    if (/google/.test(h)) return 'Map'; if (/vimeo/.test(h)) return 'Vimeo video'; if (/spotify/.test(h)) return 'Spotify'; return 'Link card';
  } catch { return 'Embed'; }
};
export function EmbedView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  return (
    <NodeViewWrapper className="nv" data-drag-handle>
      <div className="nv-bar" contentEditable={false}>
        <button type="button" onClick={async () => { const u = await ask({ title: 'Edit embed', label: 'Link', value: node.attrs.url }); if (u) updateAttributes({ url: u }); }}>Edit</button>
        <button type="button" onClick={deleteNode}>Remove</button>
      </div>
      <div className="nv-embed" contentEditable={false}><b>{embedLabel(node.attrs.url)}</b><span>{node.attrs.url}</span></div>
    </NodeViewWrapper>
  );
}

export function FileView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  return (
    <NodeViewWrapper className="nv" data-drag-handle>
      <div className="nv-bar" contentEditable={false}>
        <button type="button" onClick={async () => { const n = await ask({ title: 'File name', label: 'Name shown to readers', value: node.attrs.name }); if (n) updateAttributes({ name: n }); }}>Rename</button>
        <button type="button" onClick={deleteNode}>Remove</button>
      </div>
      <div className="file-card" contentEditable={false}><span className="file-ico">PDF</span><span><strong>{node.attrs.name || 'Attachment'}</strong><small>{node.attrs.size}</small></span></div>
    </NodeViewWrapper>
  );
}

export function FootnoteView({ node, updateAttributes, deleteNode, editor, getPos }: NodeViewProps) {
  let n = 0; const pos = typeof getPos === 'function' ? getPos() : -1;
  editor.state.doc.descendants((d, p) => { if (d.type.name === 'footnote' && p <= (pos ?? -1)) n++; });
  return (
    <NodeViewWrapper as="span" className="nv-fn">
      <button type="button" title={node.attrs.note} onClick={async () => {
        const v = await ask({ title: `Footnote ${n}`, label: 'Note text (leave empty to delete)', value: node.attrs.note, multiline: true });
        if (v === null) return; if (!v) deleteNode(); else updateAttributes({ note: v });
      }}>{n || '•'}</button>
    </NodeViewWrapper>
  );
}
