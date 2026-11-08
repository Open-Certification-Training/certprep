
import type {
  ProgressData,
  QuestionProgress
} from '../types/progress'

const STORAGE_KEY = 'network-plus-progress-v1'

// -----------------------------------------
// Load all saved progress
// -----------------------------------------

export function getProgress(): ProgressData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)

    return saved
      ? JSON.parse(saved) as ProgressData
      : {}
  } catch {
    return {}
  }
}

// -----------------------------------------
// Save all progress
// -----------------------------------------

function saveProgress(progress: ProgressData): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(progress)
    )
  } catch (error) {
    console.error('Could not save progress:', error)
  }
}

// -----------------------------------------
// Record a correct or incorrect answer
// -----------------------------------------

export function recordAnswer(
  questionId: string,
  domain: string,
  topic: string,
  isCorrect: boolean
): QuestionProgress {
  const progress = getProgress()

  const previous = progress[questionId]

  const updated: QuestionProgress = {
    questionId,
    domain,
    topic,

    correctAttempts:
      (previous?.correctAttempts ?? 0) +
      (isCorrect ? 1 : 0),

    incorrectAttempts:
      (previous?.incorrectAttempts ?? 0) +
      (isCorrect ? 0 : 1),

    lastAttemptCorrect: isCorrect,
    lastAttemptAt: new Date().toISOString()
  }

  progress[questionId] = updated

  saveProgress(progress)

  return updated
}

// -----------------------------------------
// Get progress for one question
// -----------------------------------------

export function getQuestionProgress(
  questionId: string
): QuestionProgress | undefined {
  return getProgress()[questionId]
}

// -----------------------------------------
// Check whether a question is mastered
// -----------------------------------------

export function isQuestionMastered(
  questionId: string
): boolean {
  const question = getQuestionProgress(questionId)

  return (question?.correctAttempts ?? 0) > 0
}

// -----------------------------------------
// Calculate overall statistics
// -----------------------------------------

export function getProgressStats() {
  const questions = Object.values(getProgress())

  const correct = questions.reduce(
    (total, question) =>
      total + question.correctAttempts,
    0
  )

  const incorrect = questions.reduce(
    (total, question) =>
      total + question.incorrectAttempts,
    0
  )

  const mastered = questions.filter(
    question => question.correctAttempts > 0
  ).length

  return {
    questionsAttempted: questions.length,
    questionsMastered: mastered,
    correct,
    incorrect,
    total: correct + incorrect
  }
}

// -----------------------------------------
// Calculate progress for one domain
// -----------------------------------------

export function getDomainProgress(
  domain: string,
  totalQuestions: number
) {
  const questions = Object.values(getProgress())

  const domainQuestions = questions.filter(
    question => question.domain === domain
  )

  const mastered = domainQuestions.filter(
    question => question.correctAttempts > 0
  ).length

  const attempted = domainQuestions.length

  const percentage = totalQuestions > 0
    ? Math.round((mastered / totalQuestions) * 100)
    : 0

  return {
    domain,
    totalQuestions,
    attempted,
    mastered,
    percentage
  }
}

// -----------------------------------------
// Reset all saved progress
// -----------------------------------------

export function resetProgress(): void {
  localStorage.removeItem(STORAGE_KEY)
}
