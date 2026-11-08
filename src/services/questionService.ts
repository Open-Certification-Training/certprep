
import type { Question } from '../types/question'

export type QuestionSet = {
  topic: string
  questions: Question[]
}

export type Topic = {
  id: string
  name: string
  questionCount: number
  files: string[]
}

export type Chapter = {
  id: string
  name: string
  topics: Topic[]
}

export type QuestionManifest = {
  certification: string
  exam: string
  chapters: Chapter[]
}

// Supports the updated dataset and older files.
type RawQuestion = {
  questionText?: string
  answerOptions?: string[]
  text?: string
  options?: string[]
  correctAnswer?: string
  correctAnswers?: number[] | string[]
  difficulty?: string
}

type QuestionFile =
  | RawQuestion[]
  | {
      meta?: {
        topic?: string
        difficulty?: string
        description?: string
        questionType?: string
      }
      question: RawQuestion[]
    }

// Load the entire manifest.
export async function getManifest(): Promise<QuestionManifest> {
  const response = await fetch('/questions/manifest.json')

  if (!response.ok) {
    throw new Error('Could not load question manifest.')
  }

  return response.json()
}

// Load all questions belonging to a topic.
export async function getQuestions(
  section: string
): Promise<QuestionSet> {
  const manifest = await getManifest()

  let selectedTopic: Topic | undefined
  let selectedChapter: Chapter | undefined

  for (const chapter of manifest.chapters) {
    const topic = chapter.topics.find(
      topic => topic.id === section
    )

    if (topic) {
      selectedTopic = topic
      selectedChapter = chapter
      break
    }
  }

  if (!selectedTopic || !selectedChapter) {
    throw new Error(
      `No questions found for section ${section}.`
    )
  }

  const questionData = await Promise.all(
    selectedTopic.files.map(async filePath => {
      const response = await fetch(filePath)

      if (!response.ok) {
        throw new Error(
          `Could not load question file: ${filePath}`
        )
      }

      const data = await response.json() as QuestionFile

      return { filePath, data }
    })
  )

  const questions: Question[] = questionData.flatMap(
    ({ filePath, data }) => {
      const rawQuestions = Array.isArray(data)
        ? data
        : data.question

      const meta = Array.isArray(data)
        ? undefined
        : data.meta

      if (!Array.isArray(rawQuestions)) {
        throw new Error(
          `Invalid question format: ${filePath}`
        )
      }

      // Use the path to prevent duplicate filename IDs.
      const questionId = filePath
        .replace(/^\/questions\//, '')
        .replace(/\.json$/i, '')

      return rawQuestions.map((raw) => {
        const answerOptions =
          raw.answerOptions ?? raw.options ?? []

        const rawCorrectAnswers =
          raw.correctAnswers ??
          (raw.correctAnswer !== undefined
            ? [raw.correctAnswer]
            : [])

        // Convert old string answers to numeric indexes.
        const correctAnswers = rawCorrectAnswers.map(
          answer => {
            if (typeof answer === 'number') {
              return answer
            }

            return answerOptions.indexOf(answer)
          }
        )

        if (
          !answerOptions.length ||
          !correctAnswers.length ||
          correctAnswers.some(
            answer =>
              !Number.isInteger(answer) ||
              answer < 0 ||
              answer >= answerOptions.length
          )
        ) {
          throw new Error(
            `Invalid answer data: ${filePath}`
          )
        }

        // Each file currently contains one question.
        // Reject multiple questions to prevent ID collisions.
        if (rawQuestions.length !== 1) {
          throw new Error(
            `Expected one question in ${filePath}, found ${rawQuestions.length}`
          )
        }

        const questionText =
          raw.questionText ?? raw.text

        if (!questionText) {
          throw new Error(
            `Missing question text: ${filePath}`
          )
        }

        return {
          id: questionId,
          domain: selectedChapter.id,
          topic: selectedTopic.id,
          questionText,
          answerOptions,
          correctAnswers,
          difficulty:
            raw.difficulty ?? meta?.difficulty ?? 'medium'
        }
      })
    }
  )

  return {
    topic: selectedTopic.name,
    questions
  }
}

// Works for single-choice and multiple-answer questions.
export function checkAnswer(
  selectedAnswers: number[],
  correctAnswers: number[]
): boolean {
  const selected = new Set(selectedAnswers)
  const correct = new Set(correctAnswers)

  return (
    selected.size === correct.size &&
    [...selected].every(answer => correct.has(answer))
  )
}
