import { useState } from 'react'
import '../App.css'

type Question = {
  text: string
  options: string[]
  correctAnswer: string
}

type PracticeQuestionProps = {
  question: Question
  topic: string
}

function PracticeQuestion({ question, topic }: PracticeQuestionProps) {
  const [selectedAnswer, setSelectedAnswer] = useState('')
  const [feedback, setFeedback] = useState('')
  return (
    <div className="practice-page">
      <header className="practice-header">
        <button className="menu-button" aria-label="Open menu">
          ☰
        </button>

        <div className="topic-label">
          {topic}
        </div>
      </header>

      <main className="practice-content">
        <div className="question-card">
          <h2>Question</h2>

          <p>
            {question.text}
          </p>
        </div>

        <div className="answer-list">
        {question.options.map((option) => (
            <label className="answer-choice" key={option}>
            <input
                type="radio"
                name="answer"
                value={option}
                onChange={() => setSelectedAnswer(option)}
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
          <button>Quit</button>
          <button
            onClick={() => {
                if (!selectedAnswer) {
                    setFeedback('Please select an answer.');
                } else if (selectedAnswer === question.correctAnswer) {
                  setFeedback('Correct!');
                } else {
                  setFeedback('Incorrect. Try again.');
                }
              }}
             >
                Check Answer
          </button>
        </div>
      </main>
    </div>
  )
}

export default PracticeQuestion