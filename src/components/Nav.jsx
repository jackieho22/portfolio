import { Link, NavLink } from 'react-router'

const links = [
  { to: '/', label: 'Home' },
  { to: '/play', label: 'Play' },
  { to: '/about', label: 'About' },
  { to: '/projects/sample-project', label: 'Project' },
]

export default function Nav() {
  return (
    <header className="bg-ink text-white">
      <nav className="flex items-center justify-between px-4 md:px-10 py-4">
        <Link to="/" className="font-display text-2xl text-white">
          Portfolio
        </Link>
        <ul className="flex gap-4 md:gap-8 text-label uppercase">
          {links.map(({ to, label }) => (
            <li key={to}>
              <NavLink
                to={to}
                end
                className={({ isActive }) =>
                  isActive ? 'text-terracotta' : 'text-white hover:text-terracotta'
                }
              >
                {label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  )
}
