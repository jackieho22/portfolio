import { createContext, useContext, useState } from 'react'

// Lets the landing page tell the nav when the project cards are on screen ("work" selected).
const NavSelectionContext = createContext({ workInView: false, setWorkInView: () => {} })

export function NavSelectionProvider({ children }) {
  const [workInView, setWorkInView] = useState(false)
  return (
    <NavSelectionContext.Provider value={{ workInView, setWorkInView }}>{children}</NavSelectionContext.Provider>
  )
}

export const useNavSelection = () => useContext(NavSelectionContext)
