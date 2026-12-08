import { connectAuthEmulator, createUserWithEmailAndPassword, EmailAuthProvider, getAuth, getIdTokenResult, GoogleAuthProvider, linkWithCredential, onIdTokenChanged, reload, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut } from 'firebase/auth'
import { getFirebaseApp, usingEmulators } from './firebaseClient.js'
import { validateEmailCredentials } from '../utils/accountValidation.js'
let auth
function client() {
  if (!auth) {
    auth = getAuth(getFirebaseApp())
    if (usingEmulators) connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  }
  return auth
}
export const observeAccount = (callback) => onIdTokenChanged(client(), callback)
export const accountClaims = (user, refresh = false) => getIdTokenResult(user, refresh)
export async function refreshAccount(user) {await reload(user);return getIdTokenResult(user,true)}
export const signOutAccount = () => signOut(client())
export function createEmailActions(authClient) {
  return {
    signIn:(email,password)=>signInWithEmailAndPassword(authClient,validateEmailCredentials(email,password),password),
    signUp:(email,password)=>createUserWithEmailAndPassword(authClient,validateEmailCredentials(email,password,true),password),
    async reset(email) {
      const clean=validateEmailCredentials(email,'placeholder')
      try {await sendPasswordResetEmail(authClient,clean)} catch(error) {if(error.code!=='auth/user-not-found')throw error}
    },
    verify:()=>sendEmailVerification(authClient.currentUser),
    addPassword:(password)=>{const user=authClient.currentUser;if(!user?.email)throw new Error('Sign in first.');validateEmailCredentials(user.email,password,true);return linkWithCredential(user,EmailAuthProvider.credential(user.email,password))},
  }
}
export const signInEmail=(email,password)=>createEmailActions(client()).signIn(email,password)
export const signUpEmail=(email,password)=>createEmailActions(client()).signUp(email,password)
export const resetPassword=(email)=>createEmailActions(client()).reset(email)
export const verifyEmail=()=>createEmailActions(client()).verify()
export const addAccountPassword=(password)=>createEmailActions(client()).addPassword(password)
export async function signInAccount() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  return signInWithPopup(client(), provider)
}
export function authError(error) {
  return ({ 'auth/popup-blocked': 'Your browser blocked sign-in. Allow the sign-in popup and try again.',
    'auth/invalid-email':'Enter a valid email address.',
    'auth/weak-password':'Choose a stronger password with at least 8 characters.',
    'auth/password-does-not-meet-requirements':'This password does not meet the account password requirements.',
    'auth/invalid-credential':'The email or password is incorrect. Try again or reset your password.',
    'auth/wrong-password':'The email or password is incorrect. Try again or reset your password.',
    'auth/user-not-found':'The email or password is incorrect. Try again or create an account.',
    'auth/email-already-in-use':'An account already uses this email. Sign in with its existing method or reset its password.',
    'auth/requires-recent-login':'Sign out and sign in again before changing your password.',
    'auth/too-many-requests':'Too many attempts. Please wait a little before trying again.',
    'auth/popup-closed-by-user': 'Sign-in was closed. You can try again when ready.',
    'auth/unauthorized-domain': 'Sign-in is not configured for this website address. Please contact the administrator.',
    'auth/operation-not-allowed': 'This sign-in method is unavailable. Please contact the administrator.',
    'auth/network-request-failed': 'Sign-in could not connect. Check your connection and try again.',
    'auth/configuration-not-found': 'Account sign-in is not available yet. Please contact the administrator.' })[error?.code] || 'Account access is unavailable. Please retry or contact the administrator.'
}
