import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

const Account = createContext({ user: null, admin: false, loading: true, pending: false, error: '' })
export function AccountProvider({ children }) {
  const [state, setState] = useState({ user: null, admin: false, loading: true, pending: false, error: '' })
  const identity = useRef({ sequence: 0 })
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    let alive = true
    const version = identity.current
    let stop
    import('../data/firebaseAuth.js').then((api) => {
      if (!alive) return
      stop = api.observeAccount(async (user) => {
        const sequence = ++version.sequence
        setState({ user: null, admin: false, loading: Boolean(user), pending: false, error: '' })
        if (!user) return
        try {
          const token = await api.accountClaims(user)
          let admin = false
          if (token.claims.admin === true && user.emailVerified) {
            const { getReservationStore } = await import('../data/reservationClient.js')
            admin = await getReservationStore().hasAdminRole(user.uid)
          }
          if (alive && sequence === version.sequence) setState({ user, admin, loading: false, pending: false, error: '' })
        } catch {
          if (alive && sequence === version.sequence) setState({ user, admin: false, loading: false, pending: false, error: 'Could not verify account permissions. Refresh account access and retry.' })
        }
      })
    }).catch(() => { if (alive) setState({ user: null, admin: false, loading: false, pending: false, error: 'Account service could not load. Retry account access.' }) })
    return () => { alive = false; mounted.current = false; version.sequence++; stop?.() }
  }, [])
  const perform = useCallback(async (action) => {
    setState((s) => ({ ...s, pending: true, error: '' }))
    let api
    try {
      api = await import('../data/firebaseAuth.js')
      await action(api)
      return {ok:true}
    } catch (error) {
      if (mounted.current) setState((s) => ({ ...s, error: api?.authError(error) || 'The account service could not load. Please retry.' }))
      return {ok:false}
    } finally { if (mounted.current) setState((s) => ({ ...s, pending: false })) }
  }, [])
  return <Account.Provider value={{ ...state, signIn: () => perform((api) => api.signInAccount()), signOut: () => perform((api) => api.signOutAccount()),
    signInEmail:(email,password)=>perform(api=>api.signInEmail(email,password)), signUpEmail:(email,password)=>perform(api=>api.signUpEmail(email,password)),
    resetPassword:email=>perform(api=>api.resetPassword(email)), verifyEmail:()=>perform(api=>api.verifyEmail()), addPassword:password=>perform(api=>api.addAccountPassword(password)),
    refresh: () => perform(async (api) => {
      if (!state.user) return api.signInAccount()
      await api.refreshAccount(state.user)
    }) }}>{children}</Account.Provider>
}
// A matching provider/hook share this module intentionally.
// oxlint-disable-next-line react/only-export-components
export const useAccount = () => useContext(Account)
