import { useEffect, useRef, useState } from 'react'
import { describeSource, splitAnswer, splitPassage, type Answer } from '../api/questions'

/**
 * An answer with its citations. Clicking a [n] marker or a source opens
 * the passage the answer is based on, scrolled to the highlighted words
 * that support it; clicking it again closes it.
 */
export function AnswerView({ answer }: { answer: Answer }) {
  const [open, setOpen] = useState<number | null>(null)
  const selected = answer.citations.find((c) => c.number === open)
  const toggle = (number: number) =>
    setOpen((current) => (current === number ? null : number))
  const parts = selected ? splitPassage(selected) : null
  const quoteBox = useRef<HTMLQuoteElement>(null)
  const mark = useRef<HTMLElement>(null)

  // Passages can be long, so bring the highlight into view. Only the
  // passage box scrolls, never the page.
  useEffect(() => {
    if (quoteBox.current) {
      quoteBox.current.scrollTop = mark.current ? Math.max(0, mark.current.offsetTop - 8) : 0
    }
  }, [open])

  return (
    <div className="answer">
      <p className="answer__text">
        {splitAnswer(answer.answer, answer.citations).map((part, i) =>
          part.kind === 'text' ? (
            <span key={i}>{part.text}</span>
          ) : (
            <button
              key={i}
              type="button"
              className={`cite${open === part.citation.number ? ' cite--open' : ''}`}
              aria-expanded={open === part.citation.number}
              aria-label={`Source ${part.citation.number}: ${describeSource(part.citation)}`}
              onClick={() => toggle(part.citation.number)}
            >
              {part.citation.number}
            </button>
          ),
        )}
      </p>

      {answer.citations.length > 0 && (
        <ol className="sources" aria-label="Sources">
          {answer.citations.map((citation) => (
            <li key={citation.number}>
              <button
                type="button"
                className={`source${open === citation.number ? ' source--open' : ''}`}
                aria-expanded={open === citation.number}
                onClick={() => toggle(citation.number)}
              >
                <span className="source__number">{citation.number}</span>
                {describeSource(citation)}
              </button>
            </li>
          ))}
        </ol>
      )}

      {selected && (
        <figure className="passage">
          <figcaption className="muted">
            Source {selected.number} · {describeSource(selected)}
          </figcaption>
          <blockquote ref={quoteBox}>
            {parts?.before}
            {parts?.highlighted && <mark ref={mark}>{parts.highlighted}</mark>}
            {parts?.after}
          </blockquote>
        </figure>
      )}
    </div>
  )
}
