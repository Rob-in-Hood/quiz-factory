/** The player view: one quiz with its questions and the proof each feedback cites. No Node imports: the player screen reads these types too. */
import type { AdaptationParams } from "./adapt/select";
import type { QuizStrategy } from "./consts";

/** An answer option as the player offers it. */
export type PlayerOption = {
  id: number;
  text: string;
  isCorrect: boolean;
};

/** The source a feedback panel links to. */
export type PlayerSource = {
  title: string;
  url: string;
};

/** A gallery file a question shows: the credit waits for the answer, so the player keeps it here. */
export type PlayerMedia = {
  filePageUrl: string;
  thumbUrl: string;
  caption: string | null;
  author: string | null;
  license: string | null;
};

/** One question of the player: the prompt, the options and the quote the feedback shows. */
export type PlayerQuestion = {
  id: number;
  prompt: string;
  /** The article sentence that proves the answer; null when the question lost its quote. */
  quote: string | null;
  difficulty: number;
  source: PlayerSource | null;
  media: PlayerMedia | null;
  options: PlayerOption[];
};

/** The player page: the quiz, its topic, the player-loop parameters and every question the player may ask. */
export type PlayerQuiz = {
  /** `strategy` picks the scoring rule the result screen prints. */
  quiz: { id: number; title: string; difficulty: number; strategy: QuizStrategy };
  topic: { id: number; title: string };
  /** Read from `adaptation_state`; the screen picks the next question by these values. */
  adaptation: AdaptationParams;
  questions: PlayerQuestion[];
};
