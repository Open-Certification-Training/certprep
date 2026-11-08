export type QuestionData = {
  questionText: string
  answerOptions: string[]
  correctAnswers: number[]
  difficulty: string
}

export type Question = QuestionData & {
  id: string
  domain: string
  topic: string
}