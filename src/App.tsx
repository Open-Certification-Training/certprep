
import { useEffect, useState } from 'react'

import PracticeQuestion from './components/PracticeQuestion'
import TopicSelection from './components/TopicSelection'
import HomePage from './components/HomePage'
import ProgressPage from './components/ProgressPage'

import {
  getManifest,
  getQuestions,
  type QuestionManifest,
  type QuestionSet
} from './services/questionService'

type Page = 'home' | 'topics' | 'progress'

function App() {
  // -----------------------------------------
  // Application state
  // -----------------------------------------

  const [currentPage, setCurrentPage] =
    useState<Page>('home')

  const [manifest, setManifest] =
    useState<QuestionManifest | null>(null)

  const [selectedTopic, setSelectedTopic] =
    useState<string | null>(null)

  const [questionSet, setQuestionSet] =
    useState<QuestionSet | null>(null)

  const [currentQuestion, setCurrentQuestion] =
    useState(0)

  const [practiceFinished, setPracticeFinished] =
    useState(false)

  const [error, setError] = useState('')

  // -----------------------------------------
  // Load Network+ manifest
  // -----------------------------------------

  useEffect(() => {
    let cancelled = false

    async function loadManifest() {
      try {
        const data = await getManifest()

        if (!cancelled) {
          setManifest(data)
        }
      } catch (err) {
        console.error(err)

        if (!cancelled) {
          setError('Could not load the Network+ topics.')
        }
      }
    }

    loadManifest()

    return () => {
      cancelled = true
    }
  }, [])

  // -----------------------------------------
  // Load questions when a topic is selected
  // -----------------------------------------

  useEffect(() => {
    if (!selectedTopic || currentPage !== 'topics') {
      return
    }

    let cancelled = false

    async function loadQuestions() {
      try {
        setQuestionSet(null)
        setCurrentQuestion(0)
        setPracticeFinished(false)
        setError('')

        const data = await getQuestions(selectedTopic!)

        if (!cancelled) {
          setQuestionSet(data)
        }
      } catch (err) {
        console.error(err)

        if (!cancelled) {
          setError('Could not load the practice questions.')
        }
      }
    }

    loadQuestions()

    return () => {
      cancelled = true
    }
  }, [selectedTopic, currentPage])

  // -----------------------------------------
  // Navigation functions
  // -----------------------------------------

  const handleSelectCertification = (
    certification: string
  ) => {
    if (certification === 'network-plus') {
      setSelectedTopic(null)
      setQuestionSet(null)
      setCurrentQuestion(0)
      setPracticeFinished(false)
      setError('')
      setCurrentPage('topics')
    }
  }

  const handleViewProgress = () => {
    setSelectedTopic(null)
    setQuestionSet(null)
    setCurrentQuestion(0)
    setPracticeFinished(false)
    setCurrentPage('progress')
  }

  const handleBackHome = () => {
    setSelectedTopic(null)
    setQuestionSet(null)
    setCurrentQuestion(0)
    setPracticeFinished(false)
    setError('')
    setCurrentPage('home')
  }

  const handleBackToTopics = () => {
    setSelectedTopic(null)
    setQuestionSet(null)
    setCurrentQuestion(0)
    setPracticeFinished(false)
    setError('')
    setCurrentPage('topics')
  }

  const handleQuit = () => {
    handleBackToTopics()
  }

  // -----------------------------------------
  // Next question
  // -----------------------------------------

  const questionCount = questionSet?.questions.length ?? 0

  const isLastQuestion =
    questionCount > 0 &&
    currentQuestion === questionCount - 1

  const handleNext = () => {
    if (isLastQuestion) {
      setPracticeFinished(true)
      return
    }

    setCurrentQuestion((current) => current + 1)
  }

  // -----------------------------------------
  // Home Page
  // -----------------------------------------

  if (currentPage === 'home') {
    return (
      <HomePage
        onSelectCertification={handleSelectCertification}
        onViewProgress={handleViewProgress}
      />
    )
  }

  // -----------------------------------------
  // Progress Page
  // -----------------------------------------

  if (currentPage === 'progress') {
    if (!manifest) {
      return (
        <div className="practice-page">
          <main className="practice-content">
            <div className="question-card">
              {error ? (
                <>
                  <h2>Error</h2>
                  <p>{error}</p>
                </>
              ) : (
                <h2>Loading progress...</h2>
              )}

              <button onClick={handleBackHome}>
                Back to Home
              </button>
            </div>
          </main>
        </div>
      )
    }

    return (
      <ProgressPage
        manifest={manifest}
        onHome={handleBackHome}
        onCertifications={handleBackToTopics}
        onProgress={handleViewProgress}
      />
    )
  }

  // -----------------------------------------
  // Error handling
  // -----------------------------------------

  if (error) {
    return (
      <div className="practice-page">
        <main className="practice-content">
          <div className="question-card">
            <h2>Error</h2>

            <p>{error}</p>

            <button onClick={handleBackHome}>
              Back to Home
            </button>
          </div>
        </main>
      </div>
    )
  }

  // -----------------------------------------
  // Loading Network+ manifest
  // -----------------------------------------

  if (!manifest) {
    return (
      <div className="practice-page">
        <main className="practice-content">
          <div className="question-card">
            <h2>Loading Network+...</h2>
          </div>
        </main>
      </div>
    )
  }

  // -----------------------------------------
  // Topic Selection Page
  // -----------------------------------------

  if (!selectedTopic) {
    return (
      <TopicSelection
        manifest={manifest}
        onSelectTopic={setSelectedTopic}
        onHome={handleBackHome}
        onCertifications={handleBackToTopics}
        onProgress={handleViewProgress}
      />
    )
  }

  // -----------------------------------------
  // Loading questions
  // -----------------------------------------

  if (!questionSet) {
    return (
      <div className="practice-page">
        <main className="practice-content">
          <div className="question-card">
            <h2>Loading questions...</h2>
          </div>
        </main>
      </div>
    )
  }

  // -----------------------------------------
  // No questions found
  // -----------------------------------------

  if (questionSet.questions.length === 0) {
    return (
      <div className="practice-page">
        <main className="practice-content">
          <div className="question-card">
            <h2>No Questions Found</h2>

            <p>
              This topic does not have any
              practice questions yet.
            </p>

            <button onClick={handleBackToTopics}>
              Back to Topics
            </button>
          </div>
        </main>
      </div>
    )
  }

  // -----------------------------------------
  // Practice completed
  // -----------------------------------------

  if (practiceFinished) {
    return (
      <div className="practice-page">
        <header className="practice-header">
          <div className="topic-label">
            {questionSet.topic}
          </div>
        </header>

        <main className="practice-content">
          <div className="question-card">
            <h2>Practice Complete!</h2>

            <p>
              You completed all{' '}
              {questionSet.questions.length}{' '}
              questions.
            </p>

            <div className="practice-actions">
              <button onClick={handleBackToTopics}>
                Back to Topics
              </button>

              <button onClick={handleBackHome}>
                Back to Home
              </button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  // -----------------------------------------
  // Practice Question Page
  // -----------------------------------------

  return (
    <PracticeQuestion
      key={`${selectedTopic}-${currentQuestion}`}
      question={questionSet.questions[currentQuestion]}
      topic={questionSet.topic}
      isLastQuestion={isLastQuestion}
      onNext={handleNext}
      onQuit={handleQuit}
      onHome={handleBackHome}
      onCertifications={handleBackToTopics}
      onProgress={handleViewProgress}
    />
  )
}

export default App
