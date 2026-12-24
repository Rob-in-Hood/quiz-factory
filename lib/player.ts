/** Представление плеера: одна викторина с её вопросами и доказательствами, на которые ссылается отклик. Без импортов Node: эти типы читает и экран плеера. */
import type { AdaptationParams } from "./adapt/select";
import type { QuizStrategy } from "./consts";

/** Вариант ответа в том виде, в каком его предлагает плеер. */
export type PlayerOption = {
  id: number;
  text: string;
  isCorrect: boolean;
};

/** Источник, на который ссылается панель отклика. */
export type PlayerSource = {
  title: string;
  url: string;
};

/** Файл галереи, который показывает вопрос: подпись об авторстве ждёт ответа, поэтому плеер хранит его здесь. */
export type PlayerMedia = {
  filePageUrl: string;
  thumbUrl: string;
  caption: string | null;
  author: string | null;
  license: string | null;
};

/** Один вопрос плеера: формулировка, варианты и цитата, которую показывает отклик. */
export type PlayerQuestion = {
  id: number;
  prompt: string;
  /** Предложение статьи, которое подтверждает ответ; null, если вопрос остался без цитаты. */
  quote: string | null;
  difficulty: number;
  source: PlayerSource | null;
  media: PlayerMedia | null;
  options: PlayerOption[];
};

/** Страница плеера: викторина, её тема, параметры цикла игрока и все вопросы, которые плеер может задать. */
export type PlayerQuiz = {
  /** `strategy` выбирает правило начисления, которое печатает экран результата. */
  quiz: { id: number; title: string; difficulty: number; strategy: QuizStrategy };
  topic: { id: number; title: string };
  /** Читаются из `adaptation_state`; по этим значениям экран выбирает следующий вопрос. */
  adaptation: AdaptationParams;
  questions: PlayerQuestion[];
};
