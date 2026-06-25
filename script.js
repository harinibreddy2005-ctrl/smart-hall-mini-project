/**
 * Login page only. Dashboard logic is in js/dashboard.js
 */
document.addEventListener("DOMContentLoaded", () => {
  if (location.pathname.endsWith("login.html") || location.pathname.endsWith("/")) {
    setupLoginPage()
  }
})

function setupLoginPage() {
  const form = document.getElementById("loginForm")
  const message = document.getElementById("loginMessage")
  if (!form) return

  form.addEventListener("submit", (event) => {
    event.preventDefault()
    const username = form.username.value.trim()
    const password = form.password.value.trim()

    if (!username || !password) {
      message.textContent = "Please enter both username and password."
      return
    }

    localStorage.setItem("smartHallAuth", "true")
    localStorage.setItem("smartHallUser", username)
    message.style.color = "#34d399"
    message.textContent = "Login successful. Redirecting..."
    setTimeout(() => {
      window.location.href = "dashboard.html"
    }, 500)
  })
}
