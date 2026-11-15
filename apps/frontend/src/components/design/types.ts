import { ReactNode } from 'react';

// View props for the Post0 design components. Behaviour (data, form state,
// navigation) stays in the caller and arrives through props.

export interface AppShellUtilities {
  streak: ReactNode;
  organization: ReactNode;
  invoices: ReactNode;
  language: ReactNode;
  extension: ReactNode;
  feedback: ReactNode;
  notifications: ReactNode;
}

// The shell reads navigation with useVisibleMenu() from layout/top.menu.
export interface AppShellProps {
  title: ReactNode;
  utilities: AppShellUtilities;
  children: ReactNode;
}

export interface ModalHeaderProps {
  title: ReactNode;
  showClose: boolean;
  onClose: () => void;
}
