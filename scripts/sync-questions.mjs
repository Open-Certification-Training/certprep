import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// -----------------------------------------
// Locations
// -----------------------------------------

const sourceDirectory = path.resolve(
  __dirname,
  '../../network-plus/N10-009/en'
)

const destinationDirectory = path.resolve(
  __dirname,
  '../public/questions'
)

// -----------------------------------------
// Make sure question repo exists
// -----------------------------------------

if (!fs.existsSync(sourceDirectory)) {
  console.error('❌ Could not find the Network+ question repository.')
  console.error(`Expected location: ${sourceDirectory}`)
  process.exit(1)
}

// -----------------------------------------
// Clear old synchronized questions
// -----------------------------------------

if (fs.existsSync(destinationDirectory)) {
  fs.rmSync(destinationDirectory, {
    recursive: true,
    force: true
  })
}

fs.mkdirSync(destinationDirectory, {
  recursive: true
})

// -----------------------------------------
// Copy questions
// -----------------------------------------

fs.cpSync(
  sourceDirectory,
  destinationDirectory,
  {
    recursive: true
  }
)

// -----------------------------------------
// Helpers
// -----------------------------------------

function formatName(folderName) {
  return folderName
    .replace(/^\d+\.\d+-/, '')
    .replace(/-/g, ' ')
}

function getJsonFiles(directory) {
  if (!fs.existsSync(directory)) {
    return []
  }

  return fs
    .readdirSync(directory, {
      withFileTypes: true
    })
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith('.json')
    )
    .map((entry) => entry.name)
}

// -----------------------------------------
// Build manifest
// -----------------------------------------

const manifest = {
  certification: 'CompTIA Network+',
  exam: 'N10-009',
  chapters: []
}

const chapterFolders = fs
  .readdirSync(destinationDirectory, {
    withFileTypes: true
  })
  .filter((entry) => entry.isDirectory())
  .sort((a, b) =>
    a.name.localeCompare(
      b.name,
      undefined,
      { numeric: true }
    )
  )

for (const chapterFolder of chapterFolders) {
  const chapterMatch =
    chapterFolder.name.match(/^(\d+\.0)-(.+)/)

  if (!chapterMatch) {
    continue
  }

  const chapterId = chapterMatch[1]

  const chapterName = chapterMatch[2]
    .replace(/-/g, ' ')

  const chapterPath = path.join(
    destinationDirectory,
    chapterFolder.name
  )

  const topicFolders = fs
    .readdirSync(chapterPath, {
      withFileTypes: true
    })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) =>
      a.name.localeCompare(
        b.name,
        undefined,
        { numeric: true }
      )
    )

  const topics = []

  for (const topicFolder of topicFolders) {
    const topicMatch =
      topicFolder.name.match(/^(\d+\.\d+)-(.+)/)

    if (!topicMatch) {
      continue
    }

    const topicId = topicMatch[1]

    const topicName =
      formatName(topicFolder.name)

    const topicPath = path.join(
      chapterPath,
      topicFolder.name
    )

    const jsonFiles =
      getJsonFiles(topicPath)

    const files = jsonFiles.map(
      (fileName) =>
        `/questions/${chapterFolder.name}/${topicFolder.name}/${fileName}`
    )

    topics.push({
      id: topicId,
      name: topicName,
      questionCount: files.length,
      files
    })
  }

  manifest.chapters.push({
    id: chapterId,
    name: chapterName,
    topics
  })
}

// -----------------------------------------
// Write manifest
// -----------------------------------------

const manifestPath = path.join(
  destinationDirectory,
  'manifest.json'
)

fs.writeFileSync(
  manifestPath,
  JSON.stringify(manifest, null, 2)
)

console.log('✅ Network+ questions synchronized successfully.')
console.log(`From: ${sourceDirectory}`)
console.log(`To:   ${destinationDirectory}`)
console.log('✅ Chapter/topic manifest generated successfully.')