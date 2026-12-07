// Project cards on the home page. Each entry drives one <ProjectCard>, in this order.
//
// Geometry is in the Figma card's own pixels (the card is 860 wide; `height` is the coloured card,
// `overflowTop` is how far the tallest screen sticks out above it). The card scales all of it
// proportionally with its width.
//
// screens[]: x/y = top-left of the screenshot relative to the card, w = width.
//   kind 'phone': the screenshot includes a phone bezel; `bezel` is the screen area inside it as
//     fractions of the screenshot, so the recording lands exactly on the screen (height follows).
//   kind 'web': the screenshot is the screen itself; h, corner radius and shadow are given directly,
//     and the recording covers the whole screenshot (both are cropped to the same aspect ratio).
// pills[]: x/y = centre of the pill relative to the card, rotate in degrees (CSS, clockwise),
//   spread = where it springs to on hover (offset from idle, plus extra rotation).
// panel: the description panel's glass (background tint + backdrop blur radius in card px).

const IPHONE_BEZEL = {
  // Measured from the screenshots: 824×1732 image, 22px bezel, ~96px inner corner radius.
  left: 22 / 824,
  top: 22 / 1732,
  width: 780 / 824,
  height: 1688 / 1732,
  radius: 96,
  screenW: 780,
  screenH: 1688,
}

// Soft lift for web screens (no bezel to separate them from the card).
const WEB_SHADOW = '0 6px 18px rgba(12, 24, 44, 0.28), 0 1px 3px rgba(12, 24, 44, 0.18)'

export const projects = [
  {
    slug: 'fitcheck',
    link: '/work/fitcheck',
    title: 'FitCheck',
    description: 'I redesigned restaurant discovery, so fitness goals and social dining no longer have to compete.',
    logo: { src: '/fitcheck/logo2.svg', width: 178, height: 228 },
    colors: {
      gradientFrom: '#98B788',
      gradientTo: '#DFEED7',
      gradientStop: '72.4%',
      grain: '#E2EEDB',
      grainOpacity: 0.6,
      pill: '#5E7055',
      pillText: '#FFFFFF',
      text: '#000000',
    },
    size: { width: 860, height: 394, overflowTop: 77, panelHeight: 169 },
    panel: { background: 'transparent', blur: 24 },
    screens: [
      {
        key: 'onboarding',
        kind: 'phone',
        x: 206,
        y: -77,
        w: 224,
        bezel: IPHONE_BEZEL,
        image: '/fitcheck/onboarding-default.png',
        video: { webm: '/fitcheck/onboarding-cropped.webm', mp4: '/fitcheck/onboarding-cropped.mp4' },
      },
      {
        key: 'map',
        kind: 'phone',
        x: 440,
        y: 10,
        w: 178,
        bezel: IPHONE_BEZEL,
        image: '/fitcheck/home-default.png',
        video: { webm: '/fitcheck/map-cropped.webm', mp4: '/fitcheck/map-cropped.mp4' },
      },
    ],
    pills: [
      { label: 'figma', x: 200, y: 67, rotate: -13.4, spread: { x: -60, y: -30, rotate: -6 } },
      { label: 'concept design', x: 177, y: 164, rotate: -13, spread: { x: -64, y: 22, rotate: -5 } },
      { label: 'claude', x: 638, y: 151, rotate: 11, spread: { x: 60, y: 6, rotate: 6 } },
    ],
    variants: {
      // Case study header (Figma "fitcheck" group, scaled from its 688px card to the 860 card units):
      // bigger phones that overhang the card top and bottom.
      hero: {
        alt: 'FitCheck app screens: the onboarding welcome screen and the home page.',
        size: { height: 399, overflowTop: 80, overflowBottom: 64 },
        screens: {
          onboarding: { x: 158, y: -80, w: 258, dropShadow: true },
          map: { x: 438, y: -76, w: 256, dropShadow: true },
        },
      },
      // Small card (e.g. "you should look at these..." on the Moonwake case study). 560-unit-wide layout.
      compact: {
        description: 'I redesigned restaurant discovery so fitness goals and eating out no longer compete.',
        type: { title: 20, description: 30 },
        size: { width: 560, height: 424, overflowTop: 30, panelHeight: 150 },
        screens: {
          onboarding: { x: 150, y: -30, w: 140 },
          map: { x: 300, y: 20, w: 118 },
        },
        pills: {
          // Tucked behind the phones until hover, like the home card.
          figma: { x: 205, y: 70, spread: { x: -110, y: -30 } },
          'concept design': { x: 200, y: 190, spread: { x: -112, y: 14 } },
          claude: { x: 370, y: 175, spread: { x: 110, y: 6 } },
        },
      },
    },
  },
  {
    slug: 'moonwake',
    link: '/work/moonwake',
    title: 'Moonwake Coffee Roasters | Landing Page Redesign',
    description:
      'I turned a coffee catalog into a guided experience that helps first time buyers find their coffee in under a minute.',
    logo: { src: '/moonwake/symbol.png', width: 3240, height: 1894 },
    colors: {
      gradientFrom: '#334B73',
      gradientTo: '#BEE9FC',
      gradientStop: '93.3%',
      grain: '#EBE1B2',
      grainOpacity: 0.25,
      pill: '#3E5C70',
      pillText: '#FFFFFF',
      text: '#000000',
    },
    size: { width: 860, height: 394, overflowTop: 12, panelHeight: 169 },
    panel: { background: 'rgba(190, 233, 252, 0.08)', blur: 60 },
    screens: [
      {
        key: 'home',
        kind: 'web',
        x: 83,
        y: -12,
        w: 456,
        h: 285,
        radius: 9.9,
        shadow: WEB_SHADOW,
        image: '/moonwake/home-desktop-hero.png',
        video: { webm: '/moonwake/homepage-cropped.webm', mp4: '/moonwake/homepage-cropped.mp4' },
      },
      {
        key: 'barista',
        kind: 'web',
        x: 550,
        y: 30,
        w: 213,
        h: 284, // the pop-up crop is exactly 3:4
        radius: 4.1,
        shadow: WEB_SHADOW,
        image: '/moonwake/barista-results-cropped.png',
        video: { webm: '/moonwake/barista-cropped.webm', mp4: '/moonwake/barista-cropped.mp4' },
      },
    ],
    pills: [
      // The home screen sits close to the left edge, so the left pills hop slightly past the card's
      // edge to clear it once it has grown.
      { label: 'figma', x: 73, y: 76, rotate: -13.4, spread: { x: -64, y: -30, rotate: -6 } },
      { label: 'redesign', x: 55, y: 191, rotate: -13, spread: { x: -60, y: 10, rotate: -5 } },
      { label: 'claude', x: 793, y: 146, rotate: 11, spread: { x: 34, y: -4, rotate: 6 } },
    ],
    variants: {
      // Case study header (Figma "product card" frame, scaled from its 680px card to 860 card units): the home
      // page screen overhangs the card's left edge and the Ask a Barista pop-up its right edge, a little.
      hero: {
        alt: 'Moonwake redesign screens: the new home page and the Ask a Barista recommendations pop-up.',
        size: { height: 498, overflowTop: 0 },
        screens: {
          home: { x: -30, y: 64, w: 580, h: 362.5 },
          barista: { x: 590, y: 43, w: 300, h: 400 },
        },
      },
      // Small card (e.g. "you should look at these..."). Laid out on a 560-unit-wide card, so at its
      // ~316px size everything is about 0.56× the home card.
      compact: {
        title: 'Moonwake Coffee Roasters',
        description: 'I turned a coffee catalog into a guided coffee finder for first time buyers.',
        type: { title: 20, description: 30 },
        size: { width: 560, height: 424, overflowTop: 0, panelHeight: 150 },
        screens: {
          home: { x: 26, y: 30, w: 340, h: 212.5 },
          barista: { x: 382, y: 52, w: 150, h: 200 },
        },
        pills: {
          figma: { x: 70, y: 42, spread: { x: -46, y: -30 } },
          redesign: { x: 56, y: 210, spread: { x: -44, y: 16 } },
          claude: { x: 506, y: 240, spread: { x: 40, y: 4 } },
        },
      },
    },
  },
]

export const getProject = (slug) => projects.find((p) => p.slug === slug)
