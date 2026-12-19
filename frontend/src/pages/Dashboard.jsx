import React from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Sidebar from '../components/Sidebar'
import ModernNavbar from '../components/ModernNavbar'
import Feed from './Feed'

// Simple Error Boundary to prevent the app from crashing to a white screen
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  componentDidCatch(error, info) {
    // Log error to console or a monitoring service
    console.error('ErrorBoundary caught:', error, info)
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 40, color: '#fff', background: '#0b0b0b', minHeight: '100vh' }}>
          <h2 style={{ color: '#f87171' }}>Something went wrong.</h2>
          <p>Please refresh the page or try again later.</p>
        </div>
      )
    }
    return this.props.children
  }
}

const ProtectedRoute = ({ children }) => {
  const auth = useAuth() || {}
  const currentUser = auth.currentUser
  const loading = auth.loading

  if (loading) {
    return (
      <div style={styles.loading}>
        <div style={styles.spinner}></div>
      </div>
    )
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />
  }

  return children
}

const Dashboard = () => {
  return (
    <ProtectedRoute>
      <ErrorBoundary>
        <div style={styles.appLayout}>
          <Sidebar />

          <div className="novarix-content-area dashboard-content" style={styles.contentArea}>
            <ModernNavbar />

            <main className="dashboard-grid" style={styles.gridLayout}>
              <section className="dashboard-left" style={styles.leftColumn} aria-label="Home feed">
                <Feed embedded />
              </section>
            </main>
          </div>
        </div>
      </ErrorBoundary>
    </ProtectedRoute>
  )
}

const styles = {
  appLayout: {
    display: 'flex',
    minHeight: '100vh',
    background: '#05060a',
    color: '#e6e6ef',
  },
  contentArea: {
    flex: 1,
    marginLeft: '240px',
    display: 'flex',
    flexDirection: 'column',
  },
  gridLayout: { width: '100%', maxWidth: 900, margin: '0 auto', padding: '8px 16px 80px' },
  leftColumn: { minWidth: 0, width: '100%' },
  loading: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spinner: {
    width: 40,
    height: 40,
    border: '4px solid rgba(255,255,255,0.04)',
    borderTopColor: '#0891b2',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
  },

}

export default Dashboard
