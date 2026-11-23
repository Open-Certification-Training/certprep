import { InfoTip } from "@/components/ui/info-tip";
import type { Question } from "@/lib/content/types";
import styles from "./question-meta.module.css";

const difficultyLabels = { easy: "Easy", medium: "Medium", hard: "Hard" };
const difficultySteps = { easy: 1, medium: 2, hard: 3 };
const workshop = process.env.NEXT_PUBLIC_QUESTION_WORKSHOP_URL?.replace(/\/$/, "");

/** The Question Workshop page for a published bank question, when the workshop is configured. */
export function workshopUrl(question: Question) {
  return workshop && /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(question.id) && !question.generation
    ? `${workshop}/questions/${question.id}` : undefined;
}

/** A single line: difficulty, source, and an optional contributor link. */
export function QuestionMeta({ question, contributorUrl }: { question: Question; contributorUrl?: string }) {
  const generated = question.generation;
  const difficulty = question.difficulty ? difficultyLabels[question.difficulty] : "Unrated";
  const steps = question.difficulty ? difficultySteps[question.difficulty] : 0;
  const source = generated ? "AI-generated" : "Question bank";
  const estimated = Boolean(generated && question.difficulty);

  return <p className={styles.meta}>
    <span className={styles.difficulty}>
      <span className={`signal-bars ${styles.bars}`} aria-hidden="true">{[1, 2, 3].map(step => <span key={step} className={step <= steps ? styles.active : undefined} />)}</span>
      <span>
        {question.difficulty ? <><span className="sr-only">Difficulty: </span>{difficulty}</> : "Unrated"}
        {estimated && <span className={styles.estimate} title="Difficulty estimated by AI"> (est.)<span className="sr-only">, estimated by AI</span></span>}
      </span>
    </span>
    <span className={styles.divider} aria-hidden="true">·</span>
    <span className={styles.source}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {generated ? <path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3Z" /> : <><path d="M12 6c-3-2-7-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-2-1-6-1-9 1Z" /><path d="M12 6v14" /></>}
      </svg>
      {source}
      <InfoTip label={generated ? "About AI-generated questions" : "About question bank questions"}>
        {generated ? "This question was generated with AI, just for you." : "This question has been reviewed by experts from the community via the Open Certification Training Project."}
      </InfoTip>
    </span>
    {contributorUrl && <>
      <span className={styles.divider} aria-hidden="true">·</span>
      <a className={styles.contribute} href={contributorUrl}>Improve this question</a>
    </>}
  </p>;
}
