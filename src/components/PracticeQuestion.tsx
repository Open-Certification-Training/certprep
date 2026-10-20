import { useState } from 'react'
import '../App.css'

type Question = {
  text: string
  options: string[]
  correctAnswers: string[]
}

type PracticeQuestionProps = {
  question: Question
  topic: string
  isLastQuestion: boolean
  onNext: () => void
  onQuit: () => void
}

function PracticeQuestion({
  question,
  topic,
  isLastQuestion,
  onNext,
  onQuit
}: PracticeQuestionProps) {
  const [selectedAnswer, setSelectedAnswer] = useState('')
  const [feedback, setFeedback] = useState('')
  const [isCorrect, setIsCorrect] = useState(false)

  const handleButtonClick = () => {
    // If the current question was already answered correctly,
    // move to the next question.
    if (isCorrect) {
      onNext()
      return
    }

    // Make sure the user selected an answer.
    if (!selectedAnswer) {
      setFeedback('Please select an answer.')
      return
    }

    // Check whether the selected answer is correct.
    if (question.correctAnswers.includes(selectedAnswer)) {
      setFeedback('Correct!')
      setIsCorrect(true)
    } else {
      setFeedback('Incorrect. Try again.')
    }
  }

  return (
    <div className="practice-page">
      <header className="practice-header">
        <button
          className="menu-button"
          aria-label="Open menu"
        >
          ☰
        </button>

        <div className="topic-label">
          {topic}
        </div>
      </header>

      <main className="practice-content">
        <div className="question-card">
          <h2>Question</h2>

          <p>{question.text}</p>
        </div>

        <div className="answer-list">
          {question.options.map((option) => (
            <label
              className="answer-choice"
              key={option}
            >
              <input
                type="radio"
                name="answer"
                value={option}
                checked={selectedAnswer === option}
                onChange={() => {
                  setSelectedAnswer(option)
                  setFeedback('')
                }}
                disabled={isCorrect}
              />

              <span>{option}</span>
            </label>
          ))}
        </div>

        {feedback && (
          <div className="feedback">
            {feedback}
          </div>
        )}

        <div className="practice-actions">
          <button onClick={onQuit}>
            Quit
          </button>

          <button onClick={handleButtonClick}>
            {isCorrect
              ? isLastQuestion
                ? 'Finish Practice'
                : 'Next Question'
              : 'Check Answer'}
          </button>
        </div>
      </main>
    </div>
  )
}

export default PracticeQuestion