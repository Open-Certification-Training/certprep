
import NavigationMenu from './NavigationMenu'
import '../App.css'

type HomePageProps = {
  onSelectCertification: (certification: string) => void
  onViewProgress: () => void
}

function HomePage({
  onSelectCertification,
  onViewProgress
}: HomePageProps) {

  const goToCertifications = () => {
    document.getElementById('certifications')?.scrollIntoView({
      behavior: 'smooth'
    })
  }

  return (
    <div className="home-page">
      <header className="home-header">
        <nav className="home-navbar">
         <NavigationMenu
             onHome={() => {
                window.scrollTo({
                top: 0,
                behavior: 'smooth'
            })
        }}
        onCertifications={goToCertifications}
        onProgress={onViewProgress}
        />

        <div className="home-logo">
            <span>Open Certification Training</span>
        </div>
       </nav>
        

        <div className="home-hero">
          <h1>Your IT Certification Journey Starts Here</h1>

          <p>
            Practice certification questions, learn new concepts,
            and track your progress—all in one place.
          </p>
        </div>
      </header>

      <main className="home-main">
        <section
          id="certifications"
          className="home-section"
        >
          <h2>Explore Certifications</h2>

          <p className="home-section-description">
            Choose a certification to begin studying.
          </p>

          <div className="certification-grid">
            <div className="certification-card">

              <h3>CompTIA Network+</h3>
              <p className="certification-exam">N10-009</p>

              <p>
                Practice networking concepts, implementation,
                operations, security, and troubleshooting.
              </p>

              <button
                className="certification-button"
                onClick={() =>
                  onSelectCertification('network-plus')
                }
              >
                Start Practicing
              </button>
            </div>
            
            <div className="certification-card">

              <h3>CompTIA Security+</h3>
              <p className="certification-exam">Future Exam</p>

              <p>
                Build cybersecurity knowledge and prepare
                for security certification exams.
              </p>

              <button
                className="certification-button"
                disabled
              >
                Coming Soon
              </button>
            </div>

            <div className="certification-card">

              <h3>CompTIA A+</h3>
              <p className="certification-exam">Future Exam</p>

              <p>
                Practice computer hardware, software,
                operating systems, and troubleshooting.
              </p>

              <button
                className="certification-button"
                disabled
              >
                Coming Soon
              </button>
            </div>
          </div>
        </section>

        <section className="home-progress-section">
          <h2>Your Learning Progress</h2>

          <p>
            Track your correct and incorrect answers,
            monitor your accuracy, and see how you're improving.
          </p>

          <button
            className="progress-button"
            onClick={onViewProgress}
          >
            View My Progress →
          </button>
        </section>
      </main>
    </div>
  )
}

export default HomePage
