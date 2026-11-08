
import { useState } from 'react'
import NavigationMenu from './NavigationMenu'
import type {
  QuestionManifest
} from '../services/questionService'

type TopicSelectionProps = {
  manifest: QuestionManifest
  onSelectTopic: (topicId: string) => void
  onHome: () => void
  onCertifications: () => void
  onProgress: () => void
}

function TopicSelection({
  manifest,
  onSelectTopic,
  onHome,
  onCertifications,
  onProgress
}: TopicSelectionProps) {

  const [openChapter, setOpenChapter] =
    useState<string | null>(null)

  const toggleChapter = (
    chapterId: string
  ) => {
    setOpenChapter(
      openChapter === chapterId
        ? null
        : chapterId
    )
  }

  return (
    <div className="topic-page">

      {/* Navigation header */}
      <header className="practice-header">

        <div className="topic-navigation-menu">
          <NavigationMenu
            onHome={onHome}
            onCertifications={onCertifications}
            onProgress={onProgress}
          />
        </div>

        <div className="topic-label">
          {manifest.certification}
        </div>

      </header>

      <main className="topic-content">

        <div className="certification-heading">
          <h1>
            {manifest.certification}
          </h1>

          <p>
            {manifest.exam}
          </p>

          <p>
            Choose a topic to begin practicing.
          </p>
        </div>

        <div className="chapter-list">

          {manifest.chapters.map(
            (chapter) => {

              const isOpen =
                openChapter === chapter.id

              return (
                <div
                  className="chapter-card"
                  key={chapter.id}
                >

                  <button
                    type="button"
                    className="chapter-button"
                    onClick={() =>
                      toggleChapter(chapter.id)
                    }
                    aria-expanded={isOpen}
                  >

                    <span>
                      <strong>
                        {chapter.id}
                      </strong>{' '}
                      {chapter.name}
                    </span>

                    <span>
                      {isOpen ? '▲' : '▼'}
                    </span>

                  </button>

                  {isOpen && (
                    <div className="topic-list">

                      {chapter.topics.map(
                        (topic) => (

                          <button
                            type="button"
                            className="topic-button"
                            key={topic.id}
                            onClick={() =>
                              onSelectTopic(
                                topic.id
                              )
                            }
                          >

                            <div>
                              <strong>
                                {topic.id}
                              </strong>{' '}

                              {topic.name}
                            </div>

                            <span className="question-count">
                              {topic.questionCount}{' '}
                              {topic.questionCount === 1
                                ? 'question'
                                : 'questions'}
                            </span>

                          </button>

                        )
                      )}

                    </div>
                  )}

                </div>
              )
            }
          )}

        </div>

      </main>

    </div>
  )
}

export default TopicSelection
