
import { useEffect, useState } from 'react'
import '../App.css'

import { checkAnswer } from '../services/questionService'
import { recordAnswer } from '../services/progressService'
import type { Question } from '../types/question'
import NavigationMenu from './NavigationMenu'

// -----------------------------------------
// Component properties
// -----------------------------------------

type PracticeQuestionProps = {
  question: Question
  topic: string
  isLastQuestion: boolean
  onNext: () => void
  onQuit: () => void
  onHome: () => void
  onCertifications: () => void
  onProgress: () => void
}

// -----------------------------------------
// Practice Question Component
// -----------------------------------------

function PracticeQuestion({
  question,
  topic,
  isLastQuestion,
  onNext,
  onQuit,
  onHome,
  onCertifications,
  onProgress
}: PracticeQuestionProps) {

  // Selected answer indexes
  const [selectedAnswers, setSelectedAnswers] =
    useState<number[]>([])

  // Correct / incorrect feedback
  const [feedback, setFeedback] =
    useState('')

  // Whether the question was answered correctly
  const [isCorrect, setIsCorrect] =
    useState(false)

  // -----------------------------------------
  // Determine question type
  // -----------------------------------------

  // More than one correct answer means
  // the question uses checkboxes.
  const isMultipleAnswer =
    question.correctAnswers.length > 1

  // -----------------------------------------
  // Reset when a new question loads
  // -----------------------------------------

  useEffect(() => {
    setSelectedAnswers([])
    setFeedback('')
    setIsCorrect(false)
  }, [question.id])

  // -----------------------------------------
  // Handle answer selection
  // -----------------------------------------

  const handleAnswerChange = (index: number) => {

    // Prevent changes after a correct answer.
    if (isCorrect) {
      return
    }

    if (isMultipleAnswer) {

      // Multiple-answer question
      // Add or remove selected checkbox.
      setSelectedAnswers(previous =>
        previous.includes(index)
          ? previous.filter(answer => answer !== index)
          : [...previous, index]
      )

    } else {

      // Single-answer question
      // Only one radio option can be selected.
      setSelectedAnswers([index])

    }

    // Clear old feedback when changing answers.
    setFeedback('')
  }

  // -----------------------------------------
  // Check answer and save progress
  // -----------------------------------------

  const handleButtonClick = () => {

    // If correct, advance to the next question.
    if (isCorrect) {
      onNext()
      return
    }

    // Require an answer before checking.
    if (selectedAnswers.length === 0) {
      setFeedback('Please select an answer.')
      return
    }

    // Compare selected answers with correct answers.
    const correct = checkAnswer(
      selectedAnswers,
      question.correctAnswers
    )

    // Save attempt to localStorage.
    recordAnswer(
      question.id,
      question.domain,
      question.topic,
      correct
    )

    if (correct) {
      setFeedback('Correct!')
      setIsCorrect(true)
    } else {
      setFeedback('Incorrect. Try again.')
    }
  }

  // -----------------------------------------
  // Render practice page
  // -----------------------------------------

  return (
    <div className="practice-page">

      {/* =====================================
          HEADER / NAVIGATION
      ===================================== */}

      <header className="practice-header">

        <div className="topic-navigation-menu">
          <NavigationMenu
            onHome={onHome}
            onCertifications={onCertifications}
            onProgress={onProgress}
          />
        </div>

        <div className="topic-label">
          {topic}
        </div>

      </header>

      {/* =====================================
          QUESTION CONTENT
      ===================================== */}

      <main className="practice-content">

        <div className="question-card">

          <h2>Question</h2>

          <p>
            {question.questionText}
          </p>

          {/* Show instructions for multiple answers */}
          {isMultipleAnswer && (
            <p className="question-instructions">
              Select {question.correctAnswers.length} answers.
            </p>
          )}

        </div>

        {/* =====================================
            ANSWER OPTIONS
        ===================================== */}

        <div className="answer-list">

          {question.answerOptions.map(
            (option: string, index: number) => (

              <label
                className="answer-choice"
                key={index}
              >

                <input
                  type={
                    isMultipleAnswer
                      ? 'checkbox'
                      : 'radio'
                  }
                  name="answer"
                  value={index}
                  checked={
                    selectedAnswers.includes(index)
                  }
                  onChange={() =>
                    handleAnswerChange(index)
                  }
                  disabled={isCorrect}
                />

                <span>
                  {option}
                </span>

              </label>

            )
          )}

        </div>

        {/* =====================================
            ANSWER FEEDBACK
        ===================================== */}

        {feedback && (
          <div className="feedback">
            {feedback}
          </div>
        )}

        {/* =====================================
            ACTION BUTTONS
        ===================================== */}

        <div className="practice-actions">

          <button
            type="button"
            onClick={onQuit}
          >
            Quit
          </button>

          <button
            type="button"
            onClick={handleButtonClick}
          >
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
