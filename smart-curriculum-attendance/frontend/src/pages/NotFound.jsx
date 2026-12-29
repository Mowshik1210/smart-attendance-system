import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function NotFound() {
  const { isAuthenticated, role } = useAuth()
  const home = isAuthenticated ? `/${role}` : '/login'

  return (
    <div className="state-block" style={{ minHeight: '100vh' }}>
      <div className="state-icon">
        <Compass size={22} />
      </div>
      <h4>Page not found</h4>
      <p>The page you are looking for does not exist or you no longer have access to it.</p>
      <Link className="btn" to={home}>
        Go back
      </Link>
    </div>
  )
}
