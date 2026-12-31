import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { LoginSweep } from '@/components/auth/LoginSweep';
import { Toaster } from '@/components/ui/sonner';
import { AppQueryProvider } from '@/lib/api/query-client';
import { SessionProvider } from '@/lib/auth/session';
import './index.css';
import { router } from '@/router';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppQueryProvider>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
      <Toaster />
      <LoginSweep />
    </AppQueryProvider>
  </StrictMode>,
);
