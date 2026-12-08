import { applicationDefault, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

try {
  const credential=applicationDefault()
  const app=initializeApp({projectId:'voltgrid-82e86',credential})
  const {access_token}=await credential.getAccessToken()
  const url='https://identitytoolkit.googleapis.com/admin/v2/projects/voltgrid-82e86/config'
  const headers={Authorization:'Bearer '+access_token,'Content-Type':'application/json','x-goog-user-project':'voltgrid-82e86'}
  const beforeResponse=await fetch(url,{headers,signal:AbortSignal.timeout(20000)})
  if(!beforeResponse.ok){console.error('Authentication configuration read returned HTTP '+beforeResponse.status);throw new Error('Config read failed')}
  const before=await beforeResponse.json()
  let enabled=before.signIn?.email?.enabled===true
  if(process.argv.includes('--apply')){
    const response=await fetch(url+'?updateMask=signIn.email.enabled,signIn.email.passwordRequired',{method:'PATCH',headers,body:JSON.stringify({name:'projects/voltgrid-82e86/config',signIn:{email:{enabled:true,passwordRequired:true}}}),signal:AbortSignal.timeout(20000)})
    if(!response.ok){console.error('Authentication configuration update returned HTTP '+response.status);throw new Error('Config update failed')}
    enabled=(await response.json()).signIn?.email?.enabled===true
    const manager=getAuth(app).projectConfigManager()
    const current=await manager.getProjectConfig()
    const constraints=current.passwordPolicyConfig?.constraints||{}
    await manager.updateProjectConfig({passwordPolicyConfig:{...current.passwordPolicyConfig,enforcementState:'ENFORCE',constraints:{...constraints,minLength:Math.max(8,constraints.minLength||0)}}})
  }
  console.log(JSON.stringify({project:'voltgrid-82e86',applied:process.argv.includes('--apply'),emailPasswordEnabled:enabled,minimumNewPasswordLength:process.argv.includes('--apply')?8:'unchanged',googleProvider:'unchanged'}))
}catch{console.error('Email/password configuration could not be completed. No credentials are included. Check project permissions and Authentication settings.');process.exitCode=1}
