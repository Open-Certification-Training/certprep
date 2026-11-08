export type QuestionProgress = {
  questionId: string
  domain: string
  topic: string
  correctAttempts: number
  incorrectAttempts: number
  lastAttemptCorrect: boolean
  lastAttemptAt: string
}

export type ProgressData = Record<string, QuestionProgress>