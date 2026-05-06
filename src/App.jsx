import { useEffect, useMemo, useState } from 'react'

const API_URL = 'https://api.freeapi.app/api/v1/public/randomjokes'
const PAGE_SIZE = 10
const STORAGE_KEY = 'random-jokes-favorites'

function formatCount(value) {
  return new Intl.NumberFormat('en-US').format(value)
}

function extractPayload(payload) {
  const root = payload?.data ?? payload
  const jokes = Array.isArray(root?.data) ? root.data : []

  return {
    jokes,
    page: root?.page ?? 1,
    limit: root?.limit ?? PAGE_SIZE,
    totalPages: root?.totalPages ?? 1,
    totalItems: root?.totalItems ?? jokes.length,
    currentPageItems: root?.currentPageItems ?? jokes.length,
    nextPage: Boolean(root?.nextPage),
    previousPage: Boolean(root?.previousPage),
  }
}

function readFavorites() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
}

function JokeCard({ joke, isFavorite, isSpotlight, onSpotlight, onCopy, onToggleFavorite, copiedId }) {
  const categories = Array.isArray(joke.categories) ? joke.categories : []
  const isCopied = copiedId === joke.id

  return (
    <article className={`joke-card ${isSpotlight ? 'joke-card--spotlight' : ''}`}>
      <div className="joke-card__top">
        <span className="joke-card__id">#{formatCount(joke.id)}</span>
        <div className="joke-card__tags">
          {isFavorite ? <span className="tag tag--saved">saved</span> : null}
          {categories.includes('explicit') ? <span className="tag tag--warning">explicit</span> : null}
        </div>
      </div>

      <p className="joke-card__content">{joke.content}</p>

      <div className="joke-card__actions">
        <button type="button" className="button button--ghost" onClick={onSpotlight}>
          Spotlight
        </button>
        <button type="button" className="button button--ghost" onClick={onCopy}>
          {isCopied ? 'Copied' : 'Copy'}
        </button>
        <button type="button" className="button button--ghost" onClick={onToggleFavorite}>
          {isFavorite ? 'Unsave' : 'Save'}
        </button>
      </div>
    </article>
  )
}

export default function App() {
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [hideExplicit, setHideExplicit] = useState(false)
  const [featuredId, setFeaturedId] = useState(null)
  const [copiedId, setCopiedId] = useState(null)
  const [favorites, setFavorites] = useState(() => readFavorites())
  const [state, setState] = useState({
    jokes: [],
    page: 1,
    limit: PAGE_SIZE,
    totalPages: 1,
    totalItems: 0,
    currentPageItems: 0,
    nextPage: false,
    previousPage: false,
  })
  const [status, setStatus] = useState({ type: 'loading', message: 'Loading jokes...' })

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(favorites)))
    } catch {
      // Ignore storage errors.
    }
  }, [favorites])

  useEffect(() => {
    const controller = new AbortController()

    async function loadJokes() {
      setStatus({ type: 'loading', message: 'Fetching jokes...' })

      try {
        const response = await fetch(`${API_URL}?page=${page}&limit=${PAGE_SIZE}`, {
          signal: controller.signal,
        })

        if (!response.ok) {
          throw new Error(`Request failed with status ${response.status}`)
        }

        const payload = await response.json()
        const nextState = extractPayload(payload)

        setState(nextState)
        setFeaturedId((current) => {
          if (nextState.jokes.some((joke) => joke.id === current)) {
            return current
          }
          return nextState.jokes[0]?.id ?? null
        })
        setStatus({
          type: 'ready',
          message: `Loaded page ${nextState.page} of ${formatCount(nextState.totalPages)}.`,
        })
      } catch (error) {
        if (error?.name === 'AbortError') return

        setStatus({
          type: 'error',
          message: error instanceof Error ? error.message : 'Unable to load jokes.',
        })
      }
    }

    loadJokes()

    return () => controller.abort()
  }, [page])

  const visibleJokes = useMemo(() => {
    const term = query.trim().toLowerCase()

    return state.jokes.filter((joke) => {
      const categories = Array.isArray(joke.categories) ? joke.categories : []
      const matchesText = !term || joke.content.toLowerCase().includes(term)
      const matchesExplicit = !hideExplicit || !categories.includes('explicit')

      return matchesText && matchesExplicit
    })
  }, [hideExplicit, query, state.jokes])

  const featuredJoke = useMemo(
    () => visibleJokes.find((joke) => joke.id === featuredId) ?? visibleJokes[0] ?? null,
    [featuredId, visibleJokes],
  )

  const explicitCount = useMemo(
    () => state.jokes.filter((joke) => (joke.categories || []).includes('explicit')).length,
    [state.jokes],
  )

  const favoriteCount = favorites.size

  const copyJoke = async (content, id) => {
    try {
      await navigator.clipboard.writeText(content)
      setCopiedId(id)
      window.setTimeout(() => setCopiedId(null), 1200)
    } catch {
      setCopiedId(null)
    }
  }

  const toggleFavorite = (id) => {
    setFavorites((current) => {
      const next = new Set(current)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const goToPage = (delta) => {
    setPage((current) => Math.min(Math.max(1, current + delta), state.totalPages || 1))
  }

  const surpriseMe = () => {
    const randomPage = Math.max(1, Math.ceil(Math.random() * (state.totalPages || 1)))
    setPage(randomPage)
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Random Jokes API</p>
        </div>
      </header>

      <section className="hero">
        <div className="hero__left">
          <p className="eyebrow">Browse comfortably</p>
          <h2>Read jokes in a layout that stays out of the way.</h2>
          <p className="hero__copy">
            Jump between pages, narrow the current list with search, and keep the jokes you like in
            one place.
          </p>

          <div className="hero__actions">
            <button type="button" className="button button--primary" onClick={surpriseMe}>
              Surprise Me
            </button>
            <button type="button" className="button button--secondary" onClick={() => goToPage(-1)} disabled={!state.previousPage}>
              Previous
            </button>
            <button type="button" className="button button--secondary" onClick={() => goToPage(1)} disabled={!state.nextPage}>
              Next
            </button>
          </div>
        </div>

        <aside className="hero__right">
          <div className="hero__panel hero__panel--dark">
            <span className="hero__label">Featured joke</span>
            <strong>{featuredJoke ? `#${formatCount(featuredJoke.id)}` : 'None'}</strong>
            <p>{featuredJoke ? 'The current spotlight item.' : 'No joke loaded yet.'}</p>
          </div>

          <div className="hero__grid">
            <div className="mini-card">
              <span>Total pages</span>
              <strong>{formatCount(state.totalPages)}</strong>
            </div>
            <div className="mini-card">
              <span>Page items</span>
              <strong>{formatCount(state.currentPageItems)}</strong>
            </div>
            <div className="mini-card">
              <span>Explicit</span>
              <strong>{formatCount(explicitCount)}</strong>
            </div>
            <div className="mini-card">
              <span>Saved</span>
              <strong>{formatCount(favoriteCount)}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="toolbar">
        <div className="search">
          <label htmlFor="search">Search current page</label>
          <input
            id="search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search jokes..."
          />
        </div>

        <label className="toggle">
          <input
            type="checkbox"
            checked={hideExplicit}
            onChange={(event) => setHideExplicit(event.target.checked)}
          />
          <span>Hide explicit jokes</span>
        </label>

        <div className={`status status--${status.type}`} role="status" aria-live="polite">
          {status.message}
        </div>
      </section>

      <section className="content">
        <article className="gallery">
          <div className="section-head">
            <div>
              <p className="eyebrow">Joke list</p>
              <h2>Browse the page</h2>
            </div>
            <span className="pill">{formatCount(visibleJokes.length)} shown</span>
          </div>

          <div className="gallery__grid">
            {visibleJokes.map((joke) => {
              const isFavorite = favorites.has(joke.id)
              const isSpotlight = joke.id === featuredJoke?.id

              return (
                <JokeCard
                  key={joke.id}
                  joke={joke}
                  isFavorite={isFavorite}
                  isSpotlight={isSpotlight}
                  copiedId={copiedId}
                  onSpotlight={() => setFeaturedId(joke.id)}
                  onCopy={() => copyJoke(joke.content, joke.id)}
                  onToggleFavorite={() => toggleFavorite(joke.id)}
                />
              )
            })}
          </div>
        </article>
      </section>
    </main>
  )
}
