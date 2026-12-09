/** Every new draft starts from The Trogon's layout: body, a Questions & Feedback box, and the sign-off. */
const q = (t: string) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] });
const b = (t: string) => ({ type: 'text', marks: [{ type: 'bold' }], text: t });
const tx = (t: string) => ({ type: 'text', text: t });
export const TEMPLATE_JSON = {
  type: 'doc', content: [
    { type: 'paragraph' },
    { type: 'questionsBox', content: [q('First question for readers?'), q('Second question for readers?'), q('Third question for readers?')] },
    { type: 'signOff', content: [
      { type: 'paragraph', content: [tx('As always, let us know your '), b('answers'), tx(' or any '), b('comments'), tx(', '), b('questions'), tx(', or '), b('concerns'), tx(' you might have by emailing '),
        { type: 'text', marks: [{ type: 'bold' }, { type: 'link', attrs: { href: 'mailto:thetrogonteam@gmail.com' } }], text: 'thetrogonteam@gmail.com' }, tx('. If your email’s good enough, it might even be mentioned in next week’s issue!')] },
      q('Have a good rest of your week!'), q('Sincerely,'), q('The Trogon'),
    ] },
  ],
};
export const TEMPLATE_HTML = '<p></p><aside class="qf"><p>First question for readers?</p><p>Second question for readers?</p><p>Third question for readers?</p></aside>'
  + '<aside class="signoff"><p>As always, let us know your <strong>answers</strong> or any <strong>comments</strong>, <strong>questions</strong>, or <strong>concerns</strong> you might have by emailing <a href="mailto:thetrogonteam@gmail.com"><strong>thetrogonteam@gmail.com</strong></a>. If your email’s good enough, it might even be mentioned in next week’s issue!</p>'
  + '<p>Have a good rest of your week!</p><p>Sincerely,</p><p>The Trogon</p></aside>';
