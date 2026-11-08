
import { useEffect, useState } from 'react'
import '../App.css'

import NavigationMenu from './NavigationMenu'

import {
  getProgressStats,
  getDomainProgress
} from '../services/progressService'

import type {
  QuestionManifest
} from '../services/questionService'

// -----------------------------------------
// Component properties
// -----------------------------------------

type ProgressPageProps = {
  manifest: QuestionManifest
  onHome: () => void
  onCertifications: () => void
  onProgress: () => void
}

// -----------------------------------------
// Progress page
// -----------------------------------------

function ProgressPage({
  manifest,
  onHome,
  onCertifications,
  onProgress
}: ProgressPageProps) {

  const [stats, setStats] = useState(
    () => getProgressStats()
  )

  // Refresh statistics when the page opens.
  useEffect(() => {
    setStats(getProgressStats())
  }, [])

  // Calculate progress for each domain.
  // Each chapter represents one Network+ domain.
  const domains = manifest.chapters.map(chapter => {

    const totalQuestions = chapter.topics.reduce(
      (total, topic) =>
        total + topic.questionCount,
      0
    )

    const progress = getDomainProgress(
      chapter.id,
      totalQuestions
    )

    return {
      id: chapter.id,
      name: chapter.name,
      ...progress
    }
  })

  return (
    <div className="progress-page">

      {/* Navigation header */}
      <header className="progress-header">
        <NavigationMenu
          onHome={onHome}
          onCertifications={onCertifications}
          onProgress={onProgress}
        />

        <div className="progress-header-title">
          My Learning Progress
        </div>
      </header>

      <main className="progress-content">

        {/* Certification heading */}
        <section className="progress-certification">
          <h1>{manifest.certification}</h1>

          <p>
            {manifest.exam} • Your practice performance
          </p>
        </section>

        {/* Statistics */}
        <section className="progress-stats">

          <div className="progress-stat-card">
            <h2>Questions Practiced</h2>

            <span className="progress-stat-number">
              {stats.questionsAttempted}
            </span>
          </div>

          <div className="progress-stat-card">
            <h2>Correct Answers</h2>

            <span className="progress-stat-number correct">
              {stats.correct}
            </span>
          </div>

          <div className="progress-stat-card">
            <h2>Incorrect Answers</h2>

            <span className="progress-stat-number incorrect">
              {stats.incorrect}
            </span>
          </div>

        </section>

        {/* Domain mastery */}
        <section className="progress-domains">

          <h2>Progress by Domain</h2>

          <p className="progress-description">
            Progress increases as you correctly answer
            questions in each domain.
          </p>

          {domains.map(domain => (
            <div
              className="progress-domain"
              key={domain.id}
            >

              <div className="progress-domain-heading">

                <span>
                  {domain.id} {domain.name}
                </span>

                <span>
                  {domain.percentage}%
                </span>

              </div>

              <div
                className="progress-bar"
                role="progressbar"
                aria-label={`${domain.name} mastery`}
                aria-valuenow={domain.percentage}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="progress-bar-fill"
                  style={{
                    width: `${Math.min(
                      100,
                      domain.percentage
                    )}%`
                  }}
                />
              </div>

              <p className="progress-domain-details">
                {domain.mastered} of{' '}
                {domain.totalQuestions} questions mastered
              </p>

            </div>
          ))}

        </section>

      </main>
    </div>
  )
}

export default ProgressPage
