export default function Footer() {
  return (
    <footer className="bg-navy text-white px-4 md:px-10 py-8 text-label uppercase">
      © {new Date().getFullYear()} · Brewed with care
    </footer>
  )
}
