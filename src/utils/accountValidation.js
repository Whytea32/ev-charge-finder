export function validateEmailCredentials(email,password,creating=false) {
  const clean=typeof email==='string'?email.trim():''
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)||clean.length>254)throw new Error('Enter a valid email address for your app account.')
  if(typeof password!=='string'||password.length>(128)||password.length<(creating?8:1))throw new Error(creating?'Choose a password with 8–128 characters.':'Enter your password.')
  return clean
}
