import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/client'
import {
  askQuestion,
  describeQuota,
  getQuota,
  MAX_QUESTION_LENGTH,
  type Answer,
} from '../api/questions'
import { useAuth } from '../auth/useAuth'
import { AnswerView } from '../components/AnswerView'
import { FormErrors } from '../components/FormErrors'

/** Questions the demo's sample documents can answer, to start with. */
const DEMO_QUESTIONS = [
  'How many days of paid leave do I get?',
  'What hotel price is allowed in Paris?',
  'What should I do if my laptop is stolen?',
]

type Turn = {
  id: number
  question: string
  answer?: Answer
  error?: unknown
}

export function AskPage() {
  // The conversation lives only on this page: each question is answered
  // on its own, and leaving the page starts a new conversation.
  const [turns, setTurns] = useState<Turn[]>([])
  const [question, setQuestion] = useState('')
  const nextId = useRef(1)
  const bottom = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()
  const auth = useAuth()
  const isDemo = auth.status === 'signedIn' && auth.user.demo

  const quota = useQuery({ queryKey: ['questions', 'quota'], queryFn: getQuota })

  const ask = useMutation({
    mutationFn: ({ question }: { id: number; question: string }) =>
      askQuestion(question),
    onSuccess: (answer, { id }) => {
      setTurns((current) =>
        current.map((turn) => (turn.id === id ? { ...turn, answer } : turn)),
      )
      // Every answer says how many questions are left.
      queryClient.setQueryData(['questions', 'quota'], answer.quota)
    },
    onError: (error, { id }) => {
      setTurns((current) =>
        current.map((turn) => (turn.id === id ? { ...turn, error } : turn)),
      )
      if (error instanceof ApiError && error.status === 429) {
        void queryClient.invalidateQueries({ queryKey: ['questions', 'quota'] })
      }
    },
  })

  // Keeps the newest question and its answer in view.
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [turns])

  const trimmed = question.trim()
  const outOfQuestions = quota.data?.remaining === 0
  const canAsk = trimmed !== '' && !ask.isPending && !outOfQuestions

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (canAsk) {
      send(trimmed)
    }
  }

  function send(text: string) {
    const id = nextId.current++
    setTurns((current) => [...current, { id, question: text }])
    setQuestion('')
    ask.mutate({ id, question: text })
  }

  // Enter sends; Shift+Enter starts a new line.
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      submit(event)
    }
  }

  return (
    <section className="page ask">
      <header className="page__header">
        <h1>Ask your documents</h1>
        <p className="muted">
          Answers come only from your <Link to="/">indexed documents</Link>, with
          the passages they are based on.
        </p>
      </header>

      {turns.length === 0 && isDemo ? (
        <div className="suggestions">
          <p className="muted">Try one of these:</p>
          {DEMO_QUESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="button button--quiet"
              disabled={ask.isPending || outOfQuestions}
              onClick={() => send(suggestion)}
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : turns.length === 0 ? (
        <p className="empty muted">
          Try a question like “How many days of paid leave do I get?”
        </p>
      ) : (
        <ol className="turns">
          {turns.map((turn) => (
            <li key={turn.id} className="turn">
              <p className="turn__question">{turn.question}</p>
              <div className="card turn__answer" aria-live="polite">
                {turn.answer ? (
                  <AnswerView answer={turn.answer} />
                ) : turn.error ? (
                  <FormErrors error={turn.error} />
                ) : (
                  <p className="muted thinking">Reading your documents…</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      <div ref={bottom} />

      <div className="ask__composer">
        <form className="card ask__form" onSubmit={submit}>
          <label htmlFor="question" className="visually-hidden">
            Your question
          </label>
          <textarea
            id="question"
            rows={2}
            maxLength={MAX_QUESTION_LENGTH}
            placeholder="Ask a question about your documents"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={onKeyDown}
          />
          <button type="submit" className="button" disabled={!canAsk}>
            {ask.isPending ? 'Answering…' : 'Ask'}
          </button>
        </form>
        {quota.data && (
          <p className={outOfQuestions ? 'ask__quota ask__quota--out' : 'ask__quota muted'}>
            {describeQuota(quota.data)}
          </p>
        )}
      </div>
    </section>
  )
}
