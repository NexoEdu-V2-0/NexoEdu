import { Role } from '@nexoedu/shared';
import { createBrowserRouter } from 'react-router';
import { AppLayout } from '@/layouts/AppLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { CampaignDetailPage } from '@/pages/admin/campaigns/CampaignDetailPage';
import { CampaignFormPage } from '@/pages/admin/campaigns/CampaignFormPage';
import { CampaignsPage } from '@/pages/admin/campaigns/CampaignsPage';
import { SchoolDistrictCampaignPage } from '@/pages/admin/campaigns/SchoolDistrictCampaignPage';
import { DashboardPage } from '@/pages/admin/DashboardPage';
import { ConsentPolicyPage } from '@/pages/admin/ConsentPolicyPage';
import { MySchoolPage } from '@/pages/admin/MySchoolPage';
import { ExitRequestsPage } from '@/pages/admin/exit-requests/ExitRequestsPage';
import { ImportDetailPage } from '@/pages/admin/imports/ImportDetailPage';
import { ImportNewPage } from '@/pages/admin/imports/ImportNewPage';
import { ImportsPage } from '@/pages/admin/imports/ImportsPage';
import { StudentDetailPage } from '@/pages/admin/students/StudentDetailPage';
import { StudentNewPage } from '@/pages/admin/students/StudentNewPage';
import { StudentsPage } from '@/pages/admin/students/StudentsPage';
import { DesignSystemPage } from '@/pages/DesignSystemPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ChangePasswordPage } from '@/pages/account/ChangePasswordPage';
import { MfaPage } from '@/pages/account/MfaPage';
import { MfaSetupPage } from '@/pages/account/MfaSetupPage';
import { ActivatePage } from '@/pages/public/ActivatePage';
import { ForgotPasswordPage } from '@/pages/public/ForgotPasswordPage';
import { LoginPage } from '@/pages/public/LoginPage';
import { MfaLoginPage } from '@/pages/public/MfaLoginPage';
import { ResetPasswordPage } from '@/pages/public/ResetPasswordPage';
import { ConsentPage } from '@/pages/student/ConsentPage';
import { MyCampaignsPage } from '@/pages/student/MyCampaignsPage';
import { MyEnrollmentPage } from '@/pages/student/MyEnrollmentPage';
import { MyRequestsPage } from '@/pages/student/MyRequestsPage';
import { ProfilePage } from '@/pages/student/ProfilePage';
import { StudentSchoolPage } from '@/pages/student/StudentSchoolPage';
import { AuditPage } from '@/pages/superadmin/audit/AuditPage';
import { DistrictCampaignDetailPage } from '@/pages/superadmin/campaigns/DistrictCampaignDetailPage';
import { DistrictCampaignFormPage } from '@/pages/superadmin/campaigns/DistrictCampaignFormPage';
import { DistrictCampaignsPage } from '@/pages/superadmin/campaigns/DistrictCampaignsPage';
import { DistrictDashboardPage } from '@/pages/superadmin/DistrictDashboardPage';
import { SchoolDetailPage } from '@/pages/superadmin/schools/SchoolDetailPage';
import { NewSchoolPage } from '@/pages/superadmin/schools/NewSchoolPage';
import { SchoolsPage } from '@/pages/superadmin/schools/SchoolsPage';
import { RequireAuth } from '@/routes/RequireAuth';
import { RequireRole } from '@/routes/RequireRole';
import { RequireWriteAccess } from '@/routes/RequireWriteAccess';
import { RootRedirect } from '@/routes/RootRedirect';

/**
 * Rutas de la aplicación. Cada página nueva se registra aquí.
 * Las públicas de cuenta comparten AuthLayout (fotos de fondo).
 * Las privadas van dentro de RequireAuth → AppLayout → RequireRole (una sección
 * por rol); su menú está en nav-items.ts.
 */
export const router = createBrowserRouter([
  { path: '/', element: <RootRedirect /> },
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/login/mfa', element: <MfaLoginPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
      { path: '/reset-password/:token', element: <ResetPasswordPage /> },
      { path: '/activate/:token', element: <ActivatePage /> },
      {
        // Pide sesión, pero va sobre las fotos: es la continuación del login.
        element: <RequireAuth />,
        children: [
          {
            element: <RequireRole role={Role.SUPER_ADMIN} />,
            children: [{ path: '/account/mfa/setup', element: <MfaSetupPage /> }],
          },
        ],
      },
    ],
  },
  { path: '/design-system', element: <DesignSystemPage /> },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          // Sin RequireRole: cualquier persona con sesión puede cambiar su contraseña.
          { path: '/account/password', element: <ChangePasswordPage /> },
          {
            element: <RequireRole role={Role.SUPER_ADMIN} />,
            children: [
              { path: '/superadmin/dashboard', element: <DistrictDashboardPage /> },
              { path: '/superadmin/schools', element: <SchoolsPage /> },
              { path: '/superadmin/schools/new', element: <NewSchoolPage /> },
              { path: '/superadmin/schools/:id', element: <SchoolDetailPage /> },
              { path: '/superadmin/campaigns', element: <DistrictCampaignsPage /> },
              { path: '/superadmin/campaigns/new', element: <DistrictCampaignFormPage /> },
              { path: '/superadmin/campaigns/:id/edit', element: <DistrictCampaignFormPage /> },
              { path: '/superadmin/campaigns/:id', element: <DistrictCampaignDetailPage /> },
              { path: '/superadmin/audit', element: <AuditPage /> },
              { path: '/account/mfa', element: <MfaPage /> },
            ],
          },
          {
            element: <RequireRole role={Role.INSTITUTION_ADMIN} />,
            children: [
              { path: '/admin/dashboard', element: <DashboardPage /> },
              { path: '/admin/students', element: <StudentsPage /> },
              { path: '/admin/students/:id', element: <StudentDetailPage /> },
              { path: '/admin/imports', element: <ImportsPage /> },
              { path: '/admin/imports/:id', element: <ImportDetailPage /> },
              { path: '/admin/campaigns', element: <CampaignsPage /> },
              { path: '/admin/campaigns/:id', element: <CampaignDetailPage /> },
              { path: '/admin/campaigns/district/:id', element: <SchoolDistrictCampaignPage /> },
              {
                element: <RequireWriteAccess />,
                children: [
                  { path: '/admin/students/new', element: <StudentNewPage /> },
                  { path: '/admin/exit-requests', element: <ExitRequestsPage /> },
                  { path: '/admin/imports/new', element: <ImportNewPage /> },
                  { path: '/admin/campaigns/new', element: <CampaignFormPage /> },
                  { path: '/admin/campaigns/:id/edit', element: <CampaignFormPage /> },
                ],
              },
              { path: '/admin/consent-policy', element: <ConsentPolicyPage /> },
              { path: '/admin/school', element: <MySchoolPage /> },
            ],
          },
          {
            element: <RequireRole role={Role.STUDENT} />,
            children: [
              { path: '/student/profile', element: <ProfilePage /> },
              { path: '/student/campaigns', element: <MyCampaignsPage /> },
              {
                path: '/student/campaigns/enrollments/:origin/:id',
                element: <MyEnrollmentPage />,
              },
              { path: '/student/requests', element: <MyRequestsPage /> },
              { path: '/student/school', element: <StudentSchoolPage /> },
              { path: '/consent', element: <ConsentPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
