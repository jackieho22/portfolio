import { ClearOut } from './FocusMode.jsx'

export default function Footer() {
  return (
    <ClearOut as="footer" order={8}>
      <div className="page-container py-8 text-label uppercase text-gray-400">
        © {new Date().getFullYear()} · Brewed with care
      </div>
    </ClearOut>
  )
}
