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

/** The welcome email new sign-ups get. Edited in Dashboard → Accounts. {name} becomes the reader's first name, or "there". */
export const DEFAULT_WELCOME = {
  subject: 'Welcome to The Trogon',
  heading: 'Welcome to The Trogon',
  body: 'Hi {name},\nThanks for signing up! You now have full access to every article in our archive and every Middle East Brief.\nNew articles will arrive in this inbox. You can choose which emails you get anytime in your [account settings](https://thetrogon.com/account).\nIf you have any comments, questions, or concerns, email us at thetrogonteam@gmail.com.\nSincerely\nThe Trogon',
};
export const fillName = (text: string, name?: string | null) => text.replace(/\{name\}/gi, (name || '').trim().split(/\s+/)[0] || 'there');
