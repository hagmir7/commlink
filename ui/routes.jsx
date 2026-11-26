import { lazy } from 'react'
import { createHashRouter } from 'react-router-dom'

import ErrorPage from './pages/error-page'
import MainLayout from './layouts/MainLayout'
// import RootLayout from './layouts/RootLayout'
import CreateDocument from './pages/create-document'
import MinimizedDocumentBar from './components/MinimizedDocumentBar'
import Login from './pages/login'
import Familles from './components/Familles'
import TitleBarLayout from './layouts/TitleBarLayout'
import Articles from './components/Articles'
import Clients from './components/Clients'
import Fournisseurs from './components/Fournisseurs'
import ShowArticle from './components/ShowArticle'
import ShowClient from './components/ShowClient'
import ValorisationWindow from './components/ValorisationWindow'

const Home = lazy(() => import('./pages/Home'))
const DocumentsVent = lazy(() => import('./pages/DocumentsVent'))
const DocumentsAchat = lazy(() => import('./pages/DocumentsAchat'))

export const router = createHashRouter([
  {
    // element: <RootLayout />,
    errorElement: <ErrorPage />,
    children: [
      {
        path: '/',
        element: <MainLayout />,
        errorElement: <ErrorPage />,
        children: [
          {
            index: true,
            element: <Home />
          },
          {
            path: 'documents-vente',
            element: <DocumentsVent />
          },
          {
            path: 'documents-achat',
            element: <DocumentsAchat />
          },
          {
            path: '*',
            element: <ErrorPage />
          },
          {
            path: 'layout/create-document',
            element: <CreateDocument />
          },
          {
            path: 'layout/documents/:piece',
            element: <CreateDocument />
          }
        ]
      },
      {
        element: <TitleBarLayout />,
        errorElement: <ErrorPage />,
        children: [
          {
            path: '/familles',
            element: <Familles />
          },
          {
            path: '/articles',
            element: <Articles />
          },
          {
            path: '/clients',
            element: <Clients />
          },
          {
            path: '/fournisseurs',
            element: <Fournisseurs />
          },

          {
            path: '/articles/:ref',
            element: <ShowArticle />
          },

          {
            path: '/clients/new',
            element: <ShowClient />
          },
          {
            path: '/clients/:num',
            element: <ShowClient />
          }
        ]
      },
      {
        path: '/create-document',
        element: <CreateDocument />
      },
      {
        path: '/documents/:piece',
        element: <CreateDocument />
      },
      {
        path: '/documents/valorisation/:piece',
        element: <ValorisationWindow />
      },
      {
        path: '/minimized-document',
        element: <MinimizedDocumentBar />
      },
      {
        path: 'login',
        element: <Login />
      }
    ]
  }
])
