import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'
import { applyChargerSettings, developmentChargerSetting, settingIdFor, validateChargerSetting } from '../src/utils/cloudBookings.js'

test('cloud booking and admin pages render secure account gates and accessible request controls', async (t) => {
  const now=Date.now()
  const setting={...validateChargerSetting({stationId:'test:station',chargerId:'group:one',ratedPowerKw:60,pricePerKwh:20,connectorType:'CCS2',operationalStatus:'operational',note:'Synthetic test equipment',equipmentReference:'TEST-01',equipmentVerified:true,bookingEnabled:true}),schemaVersion:1,revision:1,id:settingIdFor('test:station','group:one')}
  const stations=applyChargerSettings([{id:'test:station',name:'Synthetic station',address:'Test address',isDemoData:false,chargers:[{id:'group:one',recordKind:'aggregate',quantity:2,ratedPowerKw:60,connectorType:'CCS2'}]}],[setting])
  const booking={id:'test-request',stationId:'test:station',ownerUid:'customer',ownerEmail:'customer@example.test',snapshot:{stationName:'Synthetic station',equipmentReference:'TEST-01',ratedPowerKw:60,pricePerKwh:20,connectorType:'CCS2'},startAtMs:now+86400000,endAtMs:now+90000000,status:'confirmed',developmentOnly:false,decisionNote:''}
  const vite=await createServer({cacheDir:`${process.cwd()}/.local/test-cache/${process.pid}`,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,ws:false},appType:'custom',logLevel:'error',plugins:[{
    name:'account-and-reservation-fixtures',enforce:'pre',
    resolveId(id){ for(const name of ['useAccount.jsx','useStationCatalog.jsx','useReservations.js','useBookingClock.js','useSlotAvailability.js'])if(id.endsWith('/'+name))return '\0cloud-test-'+name },
    load(id){
      if(id==='\0cloud-test-useAccount.jsx')return `let value={user:null,admin:false,loading:false,pending:false,error:''};export function setTestAccount(next){value={...next,signIn(){},signOut(){},refresh(){}}}export function useAccount(){return value}`
      if(id==='\0cloud-test-useStationCatalog.jsx')return `let developmentMode=false; const normal=${JSON.stringify(stations)}; const dev=${JSON.stringify(applyChargerSettings(stations,[{...developmentChargerSetting(stations[0],stations[0].chargers[0]),schemaVersion:1,revision:1,id:settingIdFor('test:station','group:one')}],true))}; export function setTestDevelopmentMode(value){developmentMode=value} export function useStationCatalog(){return {developmentMode,stations:developmentMode?dev:normal,knownStations:normal,status:'cloud',error:'',refresh(){}}}`
      if(id==='\0cloud-test-useReservations.js')return `export function useReservations(){return {records:[${JSON.stringify(booking)}],loading:false,error:'',hasMore:false,refresh(){},loadMore(){}}}`
      if(id==='\0cloud-test-useSlotAvailability.js')return `export function useSlotAvailability(){return {busy:[],ready:true,error:'',refresh(){}}}`
      if(id==='\0cloud-test-useBookingClock.js')return `export function useBookingClock(){return ${now}}`
    },
  }]})
  const render=(component,props={},path='/')=>renderToStaticMarkup(h(MemoryRouter,{initialEntries:[path]},h(component,props)))
  try {
    const {setTestAccount}=await vite.ssrLoadModule('/src/hooks/useAccount.jsx')
    const {default:Admin,ChargerEditor}=await vite.ssrLoadModule('/src/pages/Admin.jsx')
    const {default:Request}=await vite.ssrLoadModule('/src/pages/RequestSlot.jsx')
    const {default:Bookings}=await vite.ssrLoadModule('/src/pages/BookingCenter.jsx')
    const {default:AccountPage,EmailAccountForm}=await vite.ssrLoadModule('/src/pages/Account.jsx')
    const {setTestDevelopmentMode}=await vite.ssrLoadModule('/src/hooks/useStationCatalog.jsx')
    const {default:ChargerList}=await vite.ssrLoadModule('/src/components/ChargerList.jsx')
    const user={uid:'customer',email:'customer@example.test',emailVerified:true}
    await t.test('guests and ordinary users cannot render the admin queue or customer data',()=>{
      setTestAccount({user:null,admin:false,loading:false})
      const guest=render(Admin,{},'/admin')
      assert.ok(guest.includes('Sign in to'))
      assert.ok(!guest.includes('customer@example.test'))
      assert.ok(!guest.includes('Approve request'))
      setTestAccount({user,admin:false,loading:false})
      assert.ok(render(Admin,{},'/admin').includes('Administrator access required'))
      assert.ok(!render(Admin,{},'/admin').includes('Approve request'))
    })
    await t.test('verified customers see the booking form and keep the selected charger through sign-in',()=>{
      setTestAccount({user:null,admin:false,loading:false})
      const path='/reserve?station=test%3Astation&charger=group%3Aone'
      assert.ok(render(Request,{},path).includes('return=%2Freserve%3F'))
      setTestAccount({user,admin:false,loading:false})
      const html=render(Request,{},path)
      for(const text of ['Choose an available slot','Date (IST)','Start time (IST)','30 minutes','120 minutes','Confirm booking','TEST-01','No payment is collected'])assert.ok(html.includes(text),text)
      assert.ok(!html.includes('Demo reservation'))
      assert.ok(render(Request,{},'/reserve?station=test%3Astation&charger=missing').includes('Booking is not enabled'))
    })
    await t.test('My Bookings shows instant confirmations and keeps demo history accessible',()=>{
      const html=render(Bookings,{demoCount:2},'/bookings')
      assert.ok(html.includes('Confirmed in app'))
      assert.ok(html.includes('Cancel booking'))
      assert.ok(html.includes('/demo-bookings'))
      assert.ok(html.includes('demo booking history (2)'))
    })
    await t.test('active admins see reschedule/cancel controls and explicit equipment-enablement fields',()=>{
      setTestAccount({user:{...user,uid:'admin'},admin:true,loading:false})
      const queue=render(Admin,{},'/admin')
      assert.ok(queue.includes('Change slot')&&queue.includes('Cancel booking'))
      assert.ok(queue.includes('customer@example.test'))
      const editor=render(ChargerEditor,{station:stations[0],charger:stations[0].chargers[0],onSaved(){}})
      for(const label of ['Physical equipment reference','Enable instant bookings','verified this exact equipment','Energy price','Save charger settings'])assert.ok(editor.includes(label),label)
      assert.ok(editor.match(/<input[^>]*value="TEST-01"[^>]*>/)?.[0].includes('disabled=""'))
      const chargers=render(ChargerList,{stationId:'test:station',chargers:stations[0].chargers})
      assert.ok(chargers.includes('/reserve?station=test%3Astation&amp;charger=group%3Aone'))
      assert.ok(chargers.includes('Individual units unknown'))
    })
    await t.test('unverified email accounts can use test schedules but not normal booking',()=>{
      setTestAccount({user:{...user,emailVerified:false},admin:false,loading:false})
      const path='/reserve?station=test%3Astation&charger=group%3Aone'
      assert.ok(render(Request,{},path).includes('Verify your email to book'))
      setTestDevelopmentMode(true)
      const html=render(Request,{},path)
      assert.ok(html.includes('Development booking')&&html.includes('Confirm booking'))
      assert.ok(render(AccountPage,{},'/account').includes('Email verification is optional'))
      assert.ok(render(Admin,{},'/admin').includes('Administrator access required'))
      setTestDevelopmentMode(false)
    })
    await t.test('email signup has separate passwords and Google remains optional',()=>{
      const html=render(EmailAccountForm,{account:{pending:false},initialMode:'signup'})
      for(const label of ['Create your app account','Email address','Confirm password','new-password','Continue with Google'])assert.ok(html.includes(label),label)
      assert.equal((html.match(/type="password"/g)||[]).length,2)
      assert.ok(html.includes('minLength="8"'))
    })
  } finally {await vite.close()}
})
