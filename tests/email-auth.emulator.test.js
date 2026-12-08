import test from 'node:test'
import assert from 'node:assert/strict'
import { initializeApp, deleteApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signOut } from 'firebase/auth'
import { createEmailActions } from '../src/data/firebaseAuth.js'
import { validateEmailCredentials } from '../src/utils/accountValidation.js'

test('email credentials accept non-Google addresses and validate passwords without storing them',()=>{
  assert.equal(validateEmailCredentials(' tester@example.test ','test-password-123',true),'tester@example.test')
  for(const [email,password] of [['bad','test-password-123'],['test@example.test','short'],['test@example.test','x'.repeat(129)]])assert.throws(()=>validateEmailCredentials(email,password,true))
})

test('email signup, password login and account identity work in the Auth emulator', {skip:!process.env.FIREBASE_AUTH_EMULATOR_HOST},async()=>{
  assert.match(process.env.FIREBASE_AUTH_EMULATOR_HOST,/^(127\.0\.0\.1|localhost):9099$/)
  const app=initializeApp({projectId:'demo-voltgrid',apiKey:'demo-key',authDomain:'demo-voltgrid.firebaseapp.com'},'email-test-'+crypto.randomUUID())
  const auth=getAuth(app)
  connectAuthEmulator(auth,'http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST,{disableWarnings:true})
  const actions=createEmailActions(auth)
  const email='tester-'+crypto.randomUUID()+'@example.test'
  const password='emulator-only-password-123!'
  try{
    const registered=await actions.signUp(email,password)
    const uid=registered.user.uid
    assert.equal(registered.user.email,email)
    assert.equal(registered.user.emailVerified,false)
    await signOut(auth)
    await assert.rejects(actions.signIn(email,'incorrect-password'),e=>['auth/invalid-credential','auth/wrong-password'].includes(e.code))
    const signedIn=await actions.signIn(email,password)
    assert.equal(signedIn.user.uid,uid)
    await assert.rejects(actions.signUp(email,password),e=>e.code==='auth/email-already-in-use')
    assert.throws(()=>actions.signUp('weak@example.test','weak'),/8–128/)
    assert.equal(signedIn.user.providerData[0].providerId,'password')
  }finally{await signOut(auth);await deleteApp(app)}
})
