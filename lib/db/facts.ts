import { FACT_SECTIONS, FACT_TYPES, type FactType } from "../consts";
import type { FactCandidate } from "../types";
import { getDb } from "./client";
import { asNullableNumber, asNumber, asText, requireRow, transaction } from "./sql";

const FACT_COLUMNS = "id, topic_id, source_id, text, snippet, section, fact_type, difficulty_hint";

/** Сохранённый факт: кандидат вместе с выданной ему строкой и источником, на который он ссылается. */
export type Fact = FactCandidate & {
  id: number;
  topicId: number;
  sourceId: number;
};

/** Факты сохраняют порядок статьи. */
export function listFacts(topicId: number): Fact[] {
  return getDb()
    .prepare(`SELECT ${FACT_COLUMNS} FROM facts WHERE topic_id = ? ORDER BY id`)
    .all(topicId)
    .map(mapFact);
}

/**
 * Заменяет факты темы. У факта нет собственной личности — вопросы указывают на источник,
 * а не на факт, — поэтому новое извлечение записывает весь набор заново.
 */
export function saveFacts(
  topicId: number,
  sourceId: number,
  facts: readonly FactCandidate[],
): Fact[] {
  return transaction(() => {
    const db = getDb();
    db.prepare("DELETE FROM facts WHERE topic_id = ?").run(topicId);

    if (facts.length === 0) return [];

    const statement = db.prepare(
      `INSERT INTO facts (topic_id, source_id, text, snippet, section, fact_type, difficulty_hint)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       RETURNING ${FACT_COLUMNS}`,
    );

    return facts.map((fact) =>
      mapFact(
        requireRow(
          statement.get(
            topicId,
            sourceId,
            fact.text,
            fact.snippet,
            fact.section,
            fact.factType,
            fact.difficultyHint,
          ),
          `Fact was not saved: ${fact.snippet}`,
        ),
      ),
    );
  });
}

function mapFact(row: Record<string, unknown>): Fact {
  const section = asText(row.section);
  if (section !== FACT_SECTIONS.lead && section !== FACT_SECTIONS.body) {
    throw new TypeError(`Unknown fact section: ${section}`);
  }

  return {
    id: asNumber(row.id),
    topicId: asNumber(row.topic_id),
    sourceId: asNumber(row.source_id),
    text: asText(row.text),
    snippet: asText(row.snippet),
    section,
    factType: asFactType(row.fact_type),
    difficultyHint: asNullableNumber(row.difficulty_hint),
  };
}

function asFactType(value: unknown): FactType {
  const type = asText(value);
  if (
    type !== FACT_TYPES.date &&
    type !== FACT_TYPES.number &&
    type !== FACT_TYPES.entity &&
    type !== FACT_TYPES.statement
  ) {
    throw new TypeError(`Unknown fact type: ${type}`);
  }
  return type;
}
