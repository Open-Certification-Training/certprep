import {
  useEffect,
  useState
} from 'react'

import PracticeQuestion from './components/PracticeQuestion'
import TopicSelection from './components/TopicSelection'

import {
  getManifest,
  getQuestions,
  type QuestionManifest,
  type QuestionSet
} from './services/questionService'

function App() {

  const [manifest, setManifest] =
    useState<QuestionManifest | null>(null)

  const [selectedTopic, setSelectedTopic] =
    useState<string | null>(null)

  const [questionSet, setQuestionSet] =
    useState<QuestionSet | null>(null)

  const [
    currentQuestion,
    setCurrentQuestion
  ] = useState(0)

  const [
    practiceFinished,
    setPracticeFinished
  ] = useState(false)

  const [error, setError] =
    useState('')

  // -----------------------------------------
  // Load certification/chapter information
  // -----------------------------------------

  useEffect(() => {

    async function loadManifest() {
      try {
        const data =
          await getManifest()

        setManifest(data)
      } catch (err) {
        console.error(err)

        setError(
          'Could not load the Network+ topics.'
        )
      }
    }

    loadManifest()

  }, [])

  // -----------------------------------------
  // Load questions when a topic is selected
  // -----------------------------------------

  useEffect(() => {

    if (!selectedTopic) {
      return
    }

    async function loadQuestions() {

      try {

        setQuestionSet(null)
        setCurrentQuestion(0)
        setPracticeFinished(false)
        setError('')

        const data =
          await getQuestions(
            selectedTopic as string
          )

        setQuestionSet(data)

      } catch (err) {

        console.error(err)

        setError(
          'Could not load the practice questions.'
        )

      }
    }

    loadQuestions()

  }, [selectedTopic])

  // -----------------------------------------
  // Error
  // -----------------------------------------

  if (error) {
    return (
      <div className="practice-page">

        <main className="practice-content">

          <div className="question-card">
            <h2>Error</h2>

            <p>
              {error}
            </p>
          </div>

        </main>

      </div>
    )
  }

  // -----------------------------------------
  // Loading initial manifest
  // -----------------------------------------

  if (!manifest) {
    return (
      <div className="practice-page">

        <main className="practice-content">

          <div className="question-card">
            <h2>
              Loading Network+...
            </h2>
          </div>

        </main>

      </div>
    )
  }

  // -----------------------------------------
  // No topic selected
  // Show topic selection page
  // -----------------------------------------

  if (!selectedTopic) {
    return (
      <TopicSelection
        manifest={manifest}
        onSelectTopic={
          setSelectedTopic
        }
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
            <h2>
              Loading questions...
            </h2>
          </div>

        </main>

      </div>
    )
  }

  // -----------------------------------------
  // No questions
  // -----------------------------------------

  if (
    questionSet.questions.length === 0
  ) {
    return (
      <div className="practice-page">

        <main className="practice-content">

          <div className="question-card">

            <h2>
              No Questions Found
            </h2>

            <button
              onClick={() =>
                setSelectedTopic(null)
              }
            >
              Back to Topics
            </button>

          </div>

        </main>

      </div>
    )
  }

  const isLastQuestion =
    currentQuestion ===
    questionSet.questions.length - 1

  const handleNext = () => {

    if (isLastQuestion) {
      setPracticeFinished(true)
      return
    }

    setCurrentQuestion(
      (current) => current + 1
    )
  }

  const handleQuit = () => {
  setSelectedTopic(null)
  setQuestionSet(null)
  setCurrentQuestion(0)
  setPracticeFinished(false)
  setError('')
}

  // -----------------------------------------
  // Practice finished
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

            <h2>
              Practice Complete!
            </h2>

            <p>
              You completed all{' '}
              {
                questionSet.questions.length
              }{' '}
              questions.
            </p>

            <button
              onClick={() => {
                setSelectedTopic(null)
                setQuestionSet(null)
                setCurrentQuestion(0)
                setPracticeFinished(false)
              }}
            >
              Back to Topics
            </button>

          </div>

        </main>

      </div>
    )
  }

  // -----------------------------------------
  // Practice
  // -----------------------------------------

  return (
    <PracticeQuestion
      key={`${selectedTopic}-${currentQuestion}`}
      question={
        questionSet.questions[
          currentQuestion
        ]
      }
      topic={questionSet.topic}
      isLastQuestion={isLastQuestion}
      onNext={handleNext}
      onQuit={handleQuit}
    />
  )
}

export default App