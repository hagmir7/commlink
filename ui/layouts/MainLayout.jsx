import { useEffect } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { listenForHomeEscape } from '../utils/homeNavigation'

export default function MainLayout() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  useEffect(() => listenForHomeEscape({ pathname, navigate }), [pathname, navigate])
  useEffect(
    () =>
      window.api?.onNavigate?.((route) => {
        if (['/documents-vente', '/documents-achat'].includes(route)) navigate(route)
      }),
    [navigate]
  )
  return (
    <div>
      <Outlet />
    </div>
  )
}
