import PracticeQuestion from './components/PracticeQuestion'

const question = {
  text: "What is Layer 1 of the OSI model?",
  options: [
    "Data Link Layer",
    "Physical Layer",
    "Network Layer",
    "Transport Layer"
  ],
  correctAnswer: "Physical Layer"
}

function App() {
  return (
    <PracticeQuestion
      question={question}
      topic="Network+ 1.1"
    />
  )
}

export default App