import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabasePublishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en .env.local'
  )
}

const supabase = createClient(supabaseUrl, supabasePublishableKey)

const loginForm = document.querySelector('#login-form')
const emailInput = document.querySelector('#email')
const passwordInput = document.querySelector('#password')
const logoutButton = document.querySelector('#logout-button')
const sessionInfo = document.querySelector('#session-info')
const message = document.querySelector('#message')

function showMessage(text, isError = false) {
  message.textContent = text
  message.classList.toggle('error', isError)
}

function renderSession(session) {
  if (session?.user) {
    sessionInfo.textContent = `Sesión iniciada como ${session.user.email}`
    logoutButton.hidden = false
    loginForm.hidden = true
  } else {
    sessionInfo.textContent = 'No has iniciado sesión.'
    logoutButton.hidden = true
    loginForm.hidden = false
  }
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault()
  showMessage('Conectando…')

  const email = emailInput.value.trim()
  const password = passwordInput.value

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    showMessage(error.message, true)
    return
  }

  passwordInput.value = ''
  showMessage('Sesión iniciada correctamente.')
})

document.querySelector('#signup-button').addEventListener('click', async () => {
  showMessage('Creando cuenta…')

  const email = emailInput.value.trim()
  const password = passwordInput.value

  if (!email || !password) {
    showMessage('Introduce un correo y una contraseña.', true)
    return
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  })

  if (error) {
    showMessage(error.message, true)
    return
  }

  if (!data.session) {
    showMessage('Cuenta creada. Revisa tu correo para confirmar el registro.')
  } else {
    showMessage('Cuenta creada y sesión iniciada.')
  }
})

logoutButton.addEventListener('click', async () => {
  showMessage('Cerrando sesión…')

  const { error } = await supabase.auth.signOut()

  if (error) {
    showMessage(error.message, true)
    return
  }

  showMessage('Sesión cerrada.')
})

supabase.auth.onAuthStateChange((_event, session) => {
  renderSession(session)
})

const { data, error } = await supabase.auth.getSession()

if (error) {
  showMessage(error.message, true)
} else {
  renderSession(data.session)
}