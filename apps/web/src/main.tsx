import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { Toaster } from '@/components/ui/Toaster';
import { AppQueryProvider } from '@/lib/api/query-client';
import './index.css';
import { router } from '@/router';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppQueryProvider>
      <RouterProvider router={router} />
      <Toaster />
    </AppQueryProvider>
  </StrictMode>,
);
