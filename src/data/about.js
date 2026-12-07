// The About page's "add a connection?" buttons.
//
// Put each destination in `href` when it's ready; until then the button does nothing. For example:
//   email:    href: 'mailto:you@example.com'
//   linkedin: href: 'https://www.linkedin.com/in/your-handle'
//   resume:   href: '/resume.pdf'   (a file in public/)
//   cafe recs: a link, or a page/form of your choosing
// Links that leave the site open in a new tab.
export const CONNECTIONS = {
  tiles: [
    { id: 'email', label: 'email', href: '' },
    { id: 'linkedin', label: 'linkedin', href: '' },
    { id: 'resume', label: 'resume', href: '' },
  ],
  bars: [
    { id: 'cafe-rec', label: 'my current cafe rec...', href: '' },
    { id: 'give-cafe-rec', label: 'give me a cafe rec!', href: '' },
  ],
}
