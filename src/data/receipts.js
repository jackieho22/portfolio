// The Play page's receipts, top to bottom. Edit text, prices, notes and media here.
//
//   items / total: [name, price] — price is any text ("20.00", "a lot...").
//   notes: lines shown under NOTES** (write the leading * yourself).
//   slides: the media carousel. Each slide is
//     { type: 'image' | 'video' | 'placeholder', src, alt, label, notes? }
//     - image: object-fit cover; video: plays muted + looped while showing.
//     - notes (optional): replaces the receipt's notes while that slide is showing.
//   rotate: tilt on desktop, in degrees (tablet/mobile use a gentler tilt with the same direction).
//   align: 0 = left edge of the column, 1 = right edge (tablet zigzag; desktop uses `at`).
//   z: default stacking order (higher = in front).
//   at: desktop position from the Figma frame, in frame px: the paper's top-left (unrotated), measured
//       from the top-left of the right column just under the subheading.

// Shared by every receipt.
export const RECEIPT = {
  logo: null, // e.g. '/images/play/logo.svg' — until then the text below shows
  logoText: 'Jackie Ho Logo',
  title: '“play” list',
  date: 'Nov 14, 2026',
  tagline: 'taking life a cup at a time',
  number: '111403082104121725', // also drawn as the barcode
}

const placeholders = (n = 3) => Array.from({ length: n }, (_, i) => ({ type: 'placeholder', label: `photo ${i + 1}/${n}` }))

export const RECEIPTS = [
  {
    id: 'dance',
    name: 'dance',
    rotate: -4.78,
    align: 0.12,
    z: 1,
    at: { x: -4.8, y: 78.9 },
    items: [
      ['dance', '20.00'],
      ['samahang modern - ucla', '4.00'],
    ],
    total: '24.00',
    notes: ['*samahang modern my home', '*ultimate brawl 2026 - 1st place'],
    slides: placeholders(),
  },
  {
    id: 'photography',
    name: 'photography',
    rotate: 7.96,
    align: 1,
    z: 3,
    at: { x: 218.6, y: 1189.2 },
    items: [
      ['sony a7iii', 'a lot...'],
      ['fuji x-t100', '175.00'],
    ],
    total: 'for the love of the game',
    // Placeholder lines: give each slide its own `notes` once the photos are in.
    notes: ['*shot on [whatever cam was used]', '*description of the photo'],
    slides: placeholders(),
  },
  {
    id: 'dragon-boat',
    name: 'dragon boat',
    rotate: -5.74,
    align: 0,
    z: 2,
    at: { x: -56.6, y: 2244.5 },
    items: [
      ['ucla dragon boat', '4.00'],
      ['director of external', '2.00'],
    ],
    total: '6.00',
    notes: ['*designed the current and alumni jerseys', '*engine engine number 9!!'],
    slides: placeholders(),
  },
  {
    id: 'side-quests',
    name: 'side quests',
    rotate: 5.4,
    align: 0.95,
    z: 4,
    at: { x: 192.7, y: 3303.2 },
    items: [
      ['books', '1.00'],
      ['paintings', '9.00'],
      ['3d modeling', '4.00'],
    ],
    total: '14.00',
    notes: ['*description of what it is', '*why i did it'],
    slides: placeholders(),
  },
]
