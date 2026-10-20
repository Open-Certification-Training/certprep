export type Question = {
  text: string
  options: string[]
  correctAnswers: string[]
}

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

type RawQuestion = {
  text: string
  options: string[]
  correctAnswer?: string
  correctAnswers?: string[]
}

type QuestionFile = {
  meta?: {
    topic?: string
    difficulty?: string
    description?: string
    questionType?: string
  }

  question: RawQuestion[]
}

// -----------------------------------------
// Load the entire manifest
// -----------------------------------------

export async function getManifest():
  Promise<QuestionManifest> {

  const response = await fetch(
    '/questions/manifest.json'
  )

  if (!response.ok) {
    throw new Error(
      'Could not load question manifest.'
    )
  }

  return response.json()
}

// -----------------------------------------
// Load questions for a topic
// -----------------------------------------

export async function getQuestions(
  section: string
): Promise<QuestionSet> {

  const manifest = await getManifest()

  let selectedTopic: Topic | undefined

  for (const chapter of manifest.chapters) {
    const topic = chapter.topics.find(
      (topic) => topic.id === section
    )

    if (topic) {
      selectedTopic = topic
      break
    }
  }

  if (!selectedTopic) {
    throw new Error(
      `No questions found for section ${section}.`
    )
  }

  const questionData = await Promise.all(
    selectedTopic.files.map(
      async (file) => {
        const response = await fetch(file)

        if (!response.ok) {
          throw new Error(
            `Could not load question file: ${file}`
          )
        }

        return response.json() as Promise<QuestionFile>
      }
    )
  )

  // Normalize both repository formats:
  //
  // correctAnswer: "answer"
  //
  // AND
  //
  // correctAnswers: ["answer"]

  const questions: Question[] =
    questionData.flatMap((file) =>
      file.question.map((question) => {
        let correctAnswers: string[] = []

        if (
          Array.isArray(question.correctAnswers)
        ) {
          correctAnswers =
            question.correctAnswers
        } else if (question.correctAnswer) {
          correctAnswers = [
            question.correctAnswer
          ]
        }

        return {
          text: question.text,
          options: question.options,
          correctAnswers
        }
      })
    )

  return {
    topic: selectedTopic.name,
    questions
  }
}