'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useEditor, EditorContent } from '@tiptap/react';
import { extensions } from './extensions';
import { DialogHost } from './dialog';

/** Simple editor for standing pages (About, Privacy, …). */
export function PageEditor({ slug, title: t0, html, json, inFooter }: { slug: string; title: string; html: string; json: any; inFooter: boolean }) {
  const [title, setTitle] = useState(t0);
  const [footer, setFooter] = useState(inFooter);
  const [state, setState] = useState<'saved' | 'dirty' | 'saving' | 'error'>('saved');
  const editor = useEditor({ extensions: extensions('Page text…'), content: json || html, immediatelyRender: false, editorProps: { attributes: { class: 'prose tiptap' } }, onUpdate: () => setState('dirty') });
  const save = async () => {
    if (!editor) return; setState('saving');
    const r = await fetch(`/api/admin/pages/${slug}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, in_footer: footer, content_json: editor.getJSON(), content_html: editor.getHTML() }) });
    setState(r.ok ? 'saved' : 'error');
  };
  return (
    <div className="ed-shell">
      <DialogHost />
      <header className="ed-top">
        <div className="l"><Link className="abtn ghost" href="/admin/pages">← Pages</Link><span className="status">{state === 'saved' ? 'Saved' : state === 'saving' ? 'Saving…' : state === 'error' ? 'Save failed' : 'Unsaved changes'}</span></div>
        <div className="r"><label className="check" style={{ margin: 0, fontSize: 13 }}><input type="checkbox" checked={footer} onChange={e => { setFooter(e.target.checked); setState('dirty'); }} /> Show in footer</label>
          <a className="abtn" href={`/p/${slug}`} target="_blank">View</a><button className="abtn primary" onClick={save}>Save</button></div>
      </header>
      <div className="ed-page">
        <input className="ed-title" value={title} onChange={e => { setTitle(e.target.value); setState('dirty'); }} aria-label="Page title" />
        <div className="ed-body"><EditorContent editor={editor} /></div>
      </div>
    </div>
  );
}
