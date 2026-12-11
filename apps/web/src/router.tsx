import { createBrowserRouter } from 'react-router';
import { DesignSystemPage } from '@/pages/DesignSystemPage';
import { HomePage } from '@/pages/HomePage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { NewSchoolPage } from '@/pages/superadmin/schools/NewSchoolPage';

/**
 * Rutas de la aplicación. Cada página nueva se registra aquí.
 * Las rutas privadas irán dentro de un `RequireAuth` (HU-13, sprint 1).
 */
export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/design-system', element: <DesignSystemPage /> },
  // TODO(T1.10): mover dentro de RequireAuth y el layout cuando José los publique.
  { path: '/superadmin/schools/new', element: <NewSchoolPage /> },
  { path: '*', element: <NotFoundPage /> },
]);
