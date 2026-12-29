import { useCallback, useEffect, useRef, useState } from 'react'
import { readError } from '../services/api'

/**
 * Runs an API call and exposes loading / error / data states so every screen
 * can render proper loading, empty and error UI.
 */
export function useApi(requestFn, dependencies = [], { immediate = true } = {}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(immediate)
  const [error, setError] = useState(null)
  const mounted = useRef(true)
  const requestRef = useRef(requestFn)
  requestRef.current = requestFn

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const execute = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await requestRef.current()
      if (mounted.current) setData(response?.data ?? null)
      return response?.data ?? null
    } catch (err) {
      if (mounted.current) setError(readError(err))
      return null
    } finally {
      if (mounted.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (immediate) execute()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies)

  return { data, loading, error, refetch: execute, setData }
}

/** Debounce a rapidly changing value (used by search inputs). */
export function useDebounced(value, delay = 350) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}
