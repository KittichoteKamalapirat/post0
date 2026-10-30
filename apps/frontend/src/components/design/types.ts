import { ReactNode } from 'react';

// View props for the Post0 design components. Behaviour (data, form state,
// navigation) stays in the caller and arrives through props.

export interface AuthShellProps {
  children: ReactNode;
}

export interface LoginViewProps {
  providers: ReactNode;
  loading: boolean;
  notActivated: boolean;
}

export interface ProviderPickerItem {
  identifier: string;
  name: string;
  toolTip?: string;
  onSelect: () => void;
}

export interface ProviderPickerProps {
  items: ProviderPickerItem[];
  isMobile: boolean;
  onboarding?: boolean;
}

export interface AppShellUtilities {
  streak: ReactNode;
  organization: ReactNode;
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

// One numbered step of the composer ("1 Publish to", "2 Post", "3 When").
export interface ComposerSection {
  label: ReactNode;
  accessory?: ReactNode;
  children: ReactNode;
}

// The create-post sheet. Sections are numbered in order: `sections` share the
// scrolling column (the last one grows to fill it) and `pinned` stays under it,
// so its pickers open upward over the editor. `settings` is the per-channel
// settings drawer; while `showSettings` is on it replaces the scrolling column.
export interface ComposerLayoutProps {
  title: ReactNode;
  onClose: () => void;
  sections: ComposerSection[];
  pinned?: ComposerSection;
  settings: ReactNode;
  showSettings: boolean;
  preview: ReactNode;
  footerStart?: ReactNode;
  footerEnd: ReactNode;
}
