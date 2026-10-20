import { useState } from 'react'
import type {
  QuestionManifest
} from '../services/questionService'

type TopicSelectionProps = {
  manifest: QuestionManifest
  onSelectTopic: (topicId: string) => void
}

function TopicSelection({
  manifest,
  onSelectTopic
}: TopicSelectionProps) {

  const [openChapter, setOpenChapter] =
    useState<string | null>('1.0')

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

      <header className="practice-header">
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
                    className="chapter-button"
                    onClick={() =>
                      toggleChapter(chapter.id)
                    }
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