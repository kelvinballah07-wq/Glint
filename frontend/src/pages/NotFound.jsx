import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-5 text-center">
      <div>
        <p className="font-display text-8xl font-extrabold text-glint">404</p>
        <p className="mt-3 text-lg">This page doesn't exist or was moved.</p>
        <Link to="/" className="btn-primary mt-6">Go to home</Link>
      </div>
    </div>
  )
}
