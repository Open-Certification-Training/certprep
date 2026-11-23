export function QuestionText({ text }: { text: string }) {
  return text.split(/`([^`\n]+)`/).map((part, index) =>
    index % 2 === 0 ? part : <code key={index}>{part}</code>
  );
}
