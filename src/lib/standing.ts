/** The opening and closing notes on every article. Edited in Dashboard → Settings and stored as simple text:
    one paragraph per line, **bold**, [link text](https://…), and email addresses become links. */
export const DEFAULT_INTRO = 'Hey! Thanks for reading The Trogon! Want more? Click [here](https://www.whatsapp.com/channel/0029Vb7qazX3wtb1k870zu26) to access The Trogon: Middle East Briefs, a WhatsApp channel with near-daily summaries of what’s happening in the Middle East. Share and follow for the latest developments!';
export const DEFAULT_OUTRO = 'As always, let us know if you have any comments, questions, or concerns by emailing thetrogonteam@gmail.com.\nHave a good rest of your week!\nSincerely\nThe Trogon';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** Turns the simple text into safe HTML paragraphs. */
export function standingHtml(text: string): string[] {
  return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
    const links: string[] = [];
    let h = esc(line).replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^)\s]+)\)/g, (_m, t, u) => {
      links.push(`<a href="${u}"${u.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${t}</a>`);
      return `\u0000${links.length - 1}\u0000`;
    });
    h = h.replace(/\b([\w.+-]+@[\w-]+\.[\w.-]*\w)\b/g, '<a href="mailto:$1">$1</a>');
    h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    return h.replace(/\u0000(\d+)\u0000/g, (_m, i) => links[Number(i)]);
  });
}
