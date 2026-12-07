// Pour-over coffee: clear, glowing reddish amber-brown, like dark tea. Light shows through thin edges; it
// deepens where it's thicker. No crema. Shared by the carafe, the stream, the splash/puddle and the mug.
export const COFFEE = {
  thin: '#C8854A', // thin / edge areas (light amber)
  body: '#9A5424', // main body (reddish brown)
  deep: '#5E2C10', // deepest areas
  rim: '#B36A33', // the mug's coffee, toward the rim
  highlight: '#FFF0DD', // warm near-white with a slight amber tint
}

/** '#RRGGBB' + alpha → 'rgba(r, g, b, a)' */
export const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}
