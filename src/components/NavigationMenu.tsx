
import { useState } from 'react'
import '../App.css'

type NavigationMenuProps = {
  onHome: () => void
  onCertifications: () => void
  onProgress: () => void
}

function NavigationMenu({
  onHome,
  onCertifications,
  onProgress
}: NavigationMenuProps) {

  const [menuOpen, setMenuOpen] = useState(false)

  // Close the menu before navigating
  const handleNavigation = (action: () => void) => {
    setMenuOpen(false)
    action()
  }

  return (
    <div className="home-menu-container">

      <button
        type="button"
        className="home-menu-button"
        aria-label="Toggle navigation menu"
        aria-expanded={menuOpen}
        aria-controls="navigation-options"
        onClick={() => setMenuOpen(!menuOpen)}
      >
        ☰
      </button>

      {menuOpen && (
        <div
          id="navigation-options"
          className="home-dropdown"
        >
          <button onClick={() => handleNavigation(onHome)}>
            Home
          </button>

          <button
            onClick={() => handleNavigation(onCertifications)}
          >
            Certifications
          </button>

          <button
            onClick={() => handleNavigation(onProgress)}
          >
            My Progress
          </button>
        </div>
      )}

    </div>
  )
}

export default NavigationMenu
