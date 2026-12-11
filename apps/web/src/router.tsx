import { createBrowserRouter } from 'react-router';
import { AppLayout } from '@/layouts/AppLayout';
import { StudentsPage } from '@/pages/admin/students/StudentsPage';
import { DesignSystemPage } from '@/pages/DesignSystemPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { LoginPage } from '@/pages/public/LoginPage';
import { ProfilePage } from '@/pages/student/profile/ProfilePage';
import { NewSchoolPage } from '@/pages/superadmin/schools/NewSchoolPage';
import { SchoolsPage } from '@/pages/superadmin/schools/SchoolsPage';
import { RequireAuth } from '@/routes/RequireAuth';
import { RootRedirect } from '@/routes/RootRedirect';

/**
 * Rutas de la aplicación. Cada página nueva se registra aquí.
 * Las privadas van dentro de RequireAuth → AppLayout; su menú está en nav-items.ts.
 */
export const router = createBrowserRouter([
  { path: '/', element: <RootRedirect /> },
  { path: '/login', element: <LoginPage /> },
  { path: '/design-system', element: <DesignSystemPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/superadmin/schools', element: <SchoolsPage /> },
          { path: '/superadmin/schools/new', element: <NewSchoolPage /> },
          { path: '/admin/students', element: <StudentsPage /> },
          { path: '/student/profile', element: <ProfilePage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
