/**
 * Home page layout: shared by the site (rendering) and the dashboard builder (live preview).
 * No server-only imports here.
 *
 * A layout is a list of rows. Each row has a column preset and a list of blocks per column.
 * Story slots are either a hand-picked article or a rule ("Newest", "Newest in Israel", "Most popular").
 * Rules never repeat an article already shown higher up the page.
 */

export type SlotSource =
  | { kind: 'article'; id: number }
  | { kind: 'latest' }
  | { kind: 'section'; section: string }
  | { kind: 'popular' };

export type StoryStyle = 'lead' | 'image-top' | 'image-left' | 'headline-summary' | 'headline';

/** hidden: saved for later, readers don't see it. showOn: when set, a hidden block appears by itself from that moment. */
export type Block = { id: string; hidden?: boolean; showOn?: string | null } & (
  | { type: 'package'; slots: SlotSource[]; imageSide: 'right' | 'left'; boxed: boolean; boxTitle: string; boxFooter: boolean }
  | { type: 'story'; slot: SlotSource; style: StoryStyle }
  | { type: 'grid'; slots: SlotSource[]; columns: 2 | 3 | 4; style: 'image-top' | 'headline-summary' | 'headline' }
  | { type: 'list'; title: string; link: string; slots: SlotSource[]; numbered: boolean }
  | { type: 'divider'; title: string; link: string; links: { label: string; url: string }[] }
  | { type: 'button'; label: string; url: string; variant: 'solid' | 'outline'; align: 'left' | 'center' }
  | { type: 'text'; title: string; body: string }
  | { type: 'latest'; count: number; style: 'grid' | 'list' }
  | { type: 'mostRead'; count: number; title: string }
  | { type: 'briefs' }
  | { type: 'signup' }
  | { type: 'games' }
);
export type BlockType = Block['type'];

export const ROW_PRESETS = {
  '1': { label: 'Full width', cols: [1] },
  '2-1': { label: 'Main + side', cols: [2, 1] },
  '1-2': { label: 'Side + main', cols: [1, 2] },
  '3-1': { label: 'Wide main + narrow side', cols: [3, 1] },
  '1-1': { label: 'Two equal', cols: [1, 1] },
  '1-1-1': { label: 'Three equal', cols: [1, 1, 1] },
  '1-1-1-1': { label: 'Four equal', cols: [1, 1, 1, 1] },
} as const;
export type RowPreset = keyof typeof ROW_PRESETS;
export type Row = { id: string; preset: RowPreset; columns: Block[][] };

/** Phone layout follows the desktop blocks automatically; you can only reorder or hide them. */
export type PhoneLayout = { order: string[]; hidden: string[] } | null;
export type HomeLayout = { version: 1; rows: Row[]; phone: PhoneLayout };

export type Article = { id: number; slug: string; title: string; subtitle: string; section: string; extra_sections?: string[]; published_at: string; thumb: string | null; head?: string; pinned?: boolean; cover_caption?: string | null };

export const BLOCK_LABELS: Record<BlockType, { name: string; help: string; stories: boolean }> = {
  package: { name: 'Top story package', help: 'A big headline with summary, up to two more headlines, and a large photo (NYT style).', stories: true },
  story: { name: 'Single story', help: 'One article, in the style you choose.', stories: true },
  grid: { name: 'Story grid', help: '2–4 stories side by side.', stories: true },
  list: { name: 'Headline list', help: 'A titled list of headlines, like NYT’s Opinion column.', stories: true },
  divider: { name: 'Section divider', help: 'A rule with a bold title and optional links, e.g. “Germany’s Far Right · What to Know”.', stories: false },
  button: { name: 'Button', help: 'A button linking anywhere.', stories: false },
  text: { name: 'Text box', help: 'A short note or announcement.', stories: false },
  latest: { name: 'Most recent', help: 'Your newest articles, filled automatically.', stories: true },
  mostRead: { name: 'Most read', help: 'The most-read articles of the past two weeks.', stories: false },
  briefs: { name: 'Middle East Briefs', help: 'The latest briefs with the WhatsApp link.', stories: false },
  signup: { name: 'Sign-up box', help: 'Invites readers to sign up (hidden for signed-in readers).', stories: false },
  games: { name: 'Games promo', help: 'A card inviting readers to play Flapping Trogon.', stories: false },
};

export const uid = () => Math.random().toString(36).slice(2, 10);

export function newBlock(type: BlockType): Block {
  const id = uid();
  switch (type) {
    case 'package': return { id, type, slots: [{ kind: 'latest' }, { kind: 'latest' }, { kind: 'latest' }], imageSide: 'right', boxed: false, boxTitle: '', boxFooter: false };
    case 'story': return { id, type, slot: { kind: 'latest' }, style: 'image-top' };
    case 'grid': return { id, type, slots: [{ kind: 'latest' }, { kind: 'latest' }, { kind: 'latest' }], columns: 3, style: 'image-top' };
    case 'list': return { id, type, title: 'More', link: '', slots: [{ kind: 'latest' }, { kind: 'latest' }, { kind: 'latest' }], numbered: false };
    case 'divider': return { id, type, title: 'Section title', link: '', links: [] };
    case 'button': return { id, type, label: 'Button', url: '/', variant: 'solid', align: 'left' };
    case 'text': return { id, type, title: '', body: 'Write a short note.' };
    case 'latest': return { id, type, count: 4, style: 'grid' };
    case 'mostRead': return { id, type, count: 5, title: 'Most read' };
    default: return { id, type } as Block;
  }
}

export function newRow(preset: RowPreset = '1'): Row {
  return { id: uid(), preset, columns: ROW_PRESETS[preset].cols.map(() => []) };
}

/** Changes a row's columns; blocks from removed columns move into the last remaining column. */
export function setRowPreset(row: Row, preset: RowPreset): Row {
  const n = ROW_PRESETS[preset].cols.length;
  const cols = row.columns.slice(0, n).map(c => [...c]);
  while (cols.length < n) cols.push([]);
  for (const extra of row.columns.slice(n)) cols[n - 1].push(...extra);
  return { ...row, preset, columns: cols };
}

/** Is this block kept off the page right now? */
export function hiddenNow(b: Block, now = Date.now()) {
  return !!b.hidden && !(b.showOn && Date.parse(b.showOn) <= now);
}
/** The layout readers get: blocks saved for later are taken out (so they don't use up articles), and empty rows go. */
export function forReaders(l: HomeLayout, now = Date.now()): HomeLayout {
  const rows = l.rows.map(r => ({ ...r, columns: r.columns.map(c => c.filter(b => !hiddenNow(b, now))) }))
    .filter(r => r.columns.some(c => c.length));
  return { ...l, rows };
}
export function allBlocks(l: HomeLayout): Block[] {
  return l.rows.flatMap(r => r.columns.flat());
}

/** The phone order: your saved order, then any blocks added on desktop since, minus hidden ones. */
export function phoneBlocks(l: HomeLayout, includeHidden = false): Block[] {
  const blocks = allBlocks(l);
  const byId = new Map(blocks.map(b => [b.id, b]));
  const order = l.phone?.order.filter(id => byId.has(id)) ?? [];
  const rest = blocks.map(b => b.id).filter(id => !order.includes(id));
  const hidden = new Set(l.phone?.hidden ?? []);
  return [...order, ...rest].map(id => byId.get(id)!).filter(b => includeHidden || !hidden.has(b.id));
}

export const describeSlot = (s: SlotSource, articles: Article[], sectionName: (s: string) => string) =>
  s.kind === 'article' ? (articles.find(a => a.id === s.id)?.title ?? 'Article no longer published')
    : s.kind === 'latest' ? 'Newest'
    : s.kind === 'section' ? `Newest in ${sectionName(s.section)}`
    : 'Most popular';

/** Fills every slot with an article. Returns block id → articles (in slot order). */
export function resolveLayout(l: HomeLayout, articles: Article[], popularIds: number[]): Map<string, Article[]> {
  const byId = new Map(articles.map(a => [a.id, a]));
  const blocks = allBlocks(l);
  const slotsOf = (b: Block): SlotSource[] =>
    b.type === 'package' || b.type === 'grid' || b.type === 'list' ? b.slots : b.type === 'story' ? [b.slot] : [];
  // Hand-picked articles are reserved first, so rules never take them.
  const reserved = new Set<number>();
  for (const b of blocks) for (const s of slotsOf(b)) if (s.kind === 'article' && byId.has(s.id)) reserved.add(s.id);
  const used = new Set<number>();
  const sorted = [...articles].sort((a, b) => +new Date(b.published_at) - +new Date(a.published_at));
  const popular = popularIds.map(id => byId.get(id)).filter(Boolean) as Article[];
  const take = (list: Article[]) => { const a = list.find(x => !used.has(x.id) && !reserved.has(x.id)); if (a) used.add(a.id); return a; };
  const fill = (s: SlotSource): Article | undefined => {
    if (s.kind === 'article') { const a = byId.get(s.id); if (a) { used.add(a.id); return a; } return take(sorted); }
    if (s.kind === 'section') return take(sorted.filter(a => a.section === s.section || a.extra_sections?.includes(s.section)));
    if (s.kind === 'popular') return take(popular) ?? take(sorted);
    return take(sorted);
  };
  const out = new Map<string, Article[]>();
  for (const b of blocks) {
    if (b.type === 'latest') {
      const list: Article[] = [];
      for (let i = 0; i < b.count; i++) { const a = take(sorted); if (a) list.push(a); }
      out.set(b.id, list);
    } else {
      out.set(b.id, slotsOf(b).map(fill).filter(Boolean) as Article[]);
    }
  }
  return out;
}

/** Keeps stored layouts safe to render even if edited by hand or from an older version. */
export function sanitizeLayout(raw: any): HomeLayout | null {
  if (!raw || !Array.isArray(raw.rows)) return null;
  const rows: Row[] = raw.rows.filter((r: any) => r && r.preset in ROW_PRESETS && Array.isArray(r.columns)).map((r: any) => ({
    id: String(r.id || uid()), preset: r.preset,
    columns: ROW_PRESETS[r.preset as RowPreset].cols.map((_, i) => (Array.isArray(r.columns[i]) ? r.columns[i] : []).filter((b: any) => b && b.type in BLOCK_LABELS)),
  }));
  const phone = raw.phone && Array.isArray(raw.phone.order) ? { order: raw.phone.order.map(String), hidden: Array.isArray(raw.phone.hidden) ? raw.phone.hidden.map(String) : [] } : null;
  return { version: 1, rows, phone };
}

/** The starting layout, modeled on the NYT home page. */
export function defaultLayout(): HomeLayout {
  const b = <T extends BlockType>(type: T, patch: Record<string, unknown> = {}) => ({ ...newBlock(type), ...patch }) as Block;
  return {
    version: 1,
    phone: null,
    rows: [
      { id: uid(), preset: '2-1', columns: [
        [b('package', { boxed: true, boxTitle: 'The latest from The Trogon.', boxFooter: true })],
        [b('briefs')],
      ] },
      { id: uid(), preset: '1', columns: [[b('divider', { title: 'Most recent', link: '/archive', links: [{ label: 'Archive', url: '/archive' }] }), b('latest', { count: 4, style: 'grid' })]] },
      { id: uid(), preset: '1', columns: [[b('signup')]] },
      { id: uid(), preset: '2-1', columns: [
        [
          b('divider', { title: 'Israel', link: '/s/israel', links: [] }), b('package', { slots: [{ kind: 'section', section: 'israel' }, { kind: 'section', section: 'israel' }] }),
          b('divider', { title: 'Iran & Turkey', link: '/s/iran-turkey', links: [] }), b('package', { slots: [{ kind: 'section', section: 'iran-turkey' }, { kind: 'section', section: 'iran-turkey' }], imageSide: 'left' }),
        ],
        [b('mostRead', { count: 5, title: 'Most read' }), b('list', { title: 'Gulf States & Egypt', link: '/s/gulf-egypt', slots: [{ kind: 'section', section: 'gulf-egypt' }, { kind: 'section', section: 'gulf-egypt' }, { kind: 'section', section: 'gulf-egypt' }] }), b('games')],
      ] },
      { id: uid(), preset: '1-1-1', columns: [
        [b('divider', { title: 'Iraq, Lebanon & Syria', link: '/s/iraq-lebanon-syria', links: [] }), b('story', { slot: { kind: 'section', section: 'iraq-lebanon-syria' }, style: 'image-top' })],
        [b('divider', { title: 'Global Powers', link: '/s/global-powers', links: [] }), b('story', { slot: { kind: 'section', section: 'global-powers' }, style: 'image-top' })],
        [b('divider', { title: 'Announcements', link: '/s/announcements', links: [] }), b('story', { slot: { kind: 'section', section: 'announcements' }, style: 'headline-summary' })],
      ] },
    ],
  };
}
