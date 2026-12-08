import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useAccount } from '../hooks/useAccount.jsx'
import { useStationCatalog } from '../hooks/useStationCatalog.jsx'
import { validateEmailCredentials } from '../utils/accountValidation.js'
import './CloudBooking.css'
import './Booking.css'

export function AccountGate({ admin = false, children }) {
  const account = useAccount()
  const location = useLocation()
  if (account.loading) return <section className="container page" role="status">Checking account access...</section>
  if (!account.user) return <div className="cloud-card"><h2>Sign in to {admin ? 'manage bookings' : 'book a charging slot'}</h2><p>Bookings are private to your app account. Station discovery is available without signing in.</p><Link className="btn btn-primary" to={'/account?return='+encodeURIComponent(location.pathname+location.search)}>Sign in or create an account</Link>{account.error && <p role="alert">{account.error}</p>}</div>
  if (admin && (!account.admin || !account.user.emailVerified)) return <div className="cloud-card"><h2>Administrator access required</h2><p>Admin access requires a verified account and an active administrator role. Refresh access after the project owner grants your role.</p><button type="button" className="btn btn-secondary" disabled={account.pending} onClick={account.refresh}>Refresh account access</button><Link to="/bookings">My Bookings</Link></div>
  return children
}

export function EmailAccountForm({ account, initialMode = 'signin' }) {
  const [mode,setMode]=useState(['signin','signup','reset'].includes(initialMode)?initialMode:'signin')
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [confirmation,setConfirmation]=useState('')
  const [feedback,setFeedback]=useState(null)
  async function submit(event) {
    event.preventDefault()
    if(account.pending)return
    setFeedback(null)
    try {
      validateEmailCredentials(email,mode==='reset'?'placeholder':password,mode==='signup')
      if(mode==='signup'&&password!==confirmation)throw new Error('The passwords do not match.')
      const result=mode==='signup'?await account.signUpEmail(email,password):mode==='reset'?await account.resetPassword(email):await account.signInEmail(email,password)
      if(result?.ok){setPassword('');setConfirmation('');if(mode==='reset')setFeedback({error:false,text:'If an account can receive password-reset email, a reset link has been sent. Check your inbox.'})}
    } catch(error){setFeedback({error:true,text:error.message})}
  }
  return <div className="cloud-card email-account"><div className="admin-tabs" role="group" aria-label="Account access">{[['signin','Sign in'],['signup','Create account'],['reset','Reset password']].map(([value,label])=><button key={value} className="btn btn-secondary" type="button" disabled={account.pending} aria-pressed={mode===value} onClick={()=>{setMode(value);setPassword('');setConfirmation('');setFeedback(null)}}>{label}</button>)}</div>
    <h2>{mode==='signup'?'Create your app account':mode==='reset'?'Reset your app password':'Sign in with email'}</h2>
    {feedback&&<p className={feedback.error?'booking-error':'cloud-notice'} role={feedback.error?'alert':'status'}>{feedback.text}</p>}
    <form onSubmit={submit} aria-busy={account.pending}><fieldset className="admin-fields" disabled={account.pending}><legend className="visually-hidden">Email account credentials</legend>
      <label className="admin-wide">Email address<input type="email" autoComplete="email" inputMode="email" maxLength={254} required value={email} onChange={e=>setEmail(e.target.value)}/></label>
      {mode!=='reset'&&<label className="admin-wide">Password<input type="password" autoComplete={mode==='signup'?'new-password':'current-password'} minLength={mode==='signup'?8:1} maxLength={128} required value={password} onChange={e=>setPassword(e.target.value)}/></label>}
      {mode==='signup'&&<><label className="admin-wide">Confirm password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label><p className="admin-wide booking-help">Choose 8-128 characters. Passwords are handled by Firebase Authentication and are never saved in station or booking records.</p></>}
    </fieldset><button className="btn btn-primary" disabled={account.pending} type="submit">{account.pending?'Please wait...':mode==='signup'?'Create account':mode==='reset'?'Send reset link':'Sign in with email'}</button></form>
    <div className="email-google-option"><span>Or</span><button className="btn btn-secondary" type="button" onClick={account.signIn} disabled={account.pending}>Continue with Google</button></div>
  </div>
}

function AddPassword({account}) {
  const [password,setPassword]=useState('')
  const [confirmation,setConfirmation]=useState('')
  const [notice,setNotice]=useState('')
  async function submit(event){
    event.preventDefault();setNotice('')
    try{
      validateEmailCredentials(account.user.email,password,true)
      if(password!==confirmation)throw new Error('The passwords do not match.')
      const result=await account.addPassword(password)
      if(result?.ok){setPassword('');setConfirmation('');setNotice('Email/password sign-in is now linked to this same account.');await account.refresh()}
    }catch(error){setNotice(error.message)}
  }
  return <form className="cloud-card" onSubmit={submit}><h3>Add email/password sign-in</h3><p>You can also sign in to this same account with your email and an app password.</p>{notice&&<p role="status">{notice}</p>}<fieldset className="admin-fields" disabled={account.pending}><legend className="visually-hidden">Add an app password</legend><label>New app password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm app password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label></fieldset><button className="btn btn-secondary" type="submit" disabled={account.pending}>Add app password</button></form>
}

export default function AccountPage() {
  const account=useAccount()
  const catalog=useStationCatalog()
  const [params]=useSearchParams()
  const [notice,setNotice]=useState('')
  const requested=params.get('return')
  const returnTo=typeof requested==='string'&&/^\/(?:bookings|reserve|admin)(?:\?|$)/.test(requested)?requested:'/bookings'
  return <section className="container page cloud-page"><Link className="back-link" to="/">Back to discovery</Link><h1>Your account</h1>
    <p>Create an account for this app using any valid email address and your own password, or use Google. This creates an app account, not a new email mailbox.</p>
    {catalog.developmentMode&&<p className="development-notice">Development mode is active. Email verification is optional for test bookings; admin access always requires a verified account.</p>}
    {account.error&&<p className="booking-error" role="alert">{account.error}</p>}{notice&&<p className="cloud-notice" role="status">{notice}</p>}
    {account.loading?<p role="status">Checking sign-in...</p>:account.user?<><div className="cloud-card"><h2>Signed in</h2><p>{account.user.email}</p><p>{account.admin?'Administrator access is active.':'Customer account'}</p>
      {!account.user.emailVerified&&<div><p>{catalog.developmentMode?'You can book development test slots now. Verify your email before using normal booking mode.':'Verify your email before booking. Your existing booking history remains accessible.'}</p><button className="btn btn-secondary" type="button" disabled={account.pending} onClick={async()=>{const result=await account.verifyEmail();if(result?.ok)setNotice('Verification email sent. Open its link, then choose Refresh access.')}}>Send verification email</button></div>}
      <div className="booking-actions"><Link className="btn btn-primary" to={returnTo}>Continue</Link>{account.admin&&<Link className="btn btn-secondary" to="/admin">Admin panel</Link>}<button className="btn btn-secondary" type="button" onClick={account.refresh} disabled={account.pending}>Refresh access</button><button type="button" className="text-button" onClick={account.signOut} disabled={account.pending}>Sign out</button></div>
  </div>{!account.user.providerData?.some(p=>p.providerId==='password')&&<AddPassword account={account}/>}</>:<EmailAccountForm account={account} initialMode={params.get('mode')==='signup'?'signup':'signin'}/>}
  </section>
}
