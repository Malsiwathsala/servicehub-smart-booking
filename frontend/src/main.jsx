import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'

function App() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 px-6 text-slate-100">
      <div className="w-full max-w-xl border-l-4 border-teal-400 pl-6 sm:pl-8">
        <h1 className="text-5xl font-bold tracking-tight sm:text-6xl">Serviva</h1>
        <p className="mt-4 text-lg text-slate-300">Smart service booking platform</p>
      </div>
    </main>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
