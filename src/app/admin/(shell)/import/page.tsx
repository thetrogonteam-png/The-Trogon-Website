import { SubstackImport } from '@/components/admin/SubstackImport';
import { SECTIONS } from '@/lib/config';
export default function ImportPage() {
  return (<>
    <div className="adm-head"><div><h1>Import</h1><p>Bring your Substack articles into The Trogon.</p></div></div>
    <div className="panel">
      <h2>From Substack</h2>
      <ol style={{ margin: '0 0 16px', paddingLeft: 20, color: 'var(--a-muted)' }}>
        <li>On Substack, open Settings → Import/Export → <strong>Export</strong>, and download the zip they email you.</li>
        <li>Upload it below. You’ll see every article first and can choose its section before anything is imported.</li>
      </ol>
      <SubstackImport sections={SECTIONS.map(s => ({ slug: s.slug, name: s.name }))} />
      <p className="help" style={{ marginTop: 16 }}>Imported articles keep their original dates and are never emailed. Importing the same zip twice updates articles instead of duplicating them. Your Substack email list is not imported: readers sign up here themselves.</p>
    </div>
    <div className="panel">
      <h2>Single articles</h2>
      <p style={{ margin: 0, color: 'var(--a-muted)' }}>To bring in one article from Google Docs or Word, start a <a href="/admin/posts/new" style={{ color: 'var(--teal)' }}>new post</a> and use <strong>Import doc</strong> in the editor toolbar. You can also paste straight from Google Docs; formatting is kept.</p>
    </div>
  </>);
}
