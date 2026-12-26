'use client';

import { FC, useCallback, useEffect, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useModals } from '@post0/frontend/components/layout/new-modal';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { OnboardingModal } from '@post0/frontend/components/onboarding/onboarding.modal';

export const Onboarding: FC = () => {
  const query = useSearchParams();
  const modal = useModals();
  const router = useRouter();
  const modalOpen = useRef(false);
  const t = useT();

  const handleClose = useCallback(() => {
    modal.closeAll();
    router.push('/launches');
  }, [modal, router]);

  const handleFirstPost = useCallback(() => {
    modal.closeAll();
    router.push('/launches?newPost=true');
  }, [modal, router]);

  useEffect(() => {
    const onboarding = query.get('onboarding');
    if (!onboarding) {
      if (modalOpen.current) {
        modalOpen.current = false;
        modal.closeAll();
      }
      return;
    }
    if (modalOpen.current) {
      return;
    }
    modalOpen.current = true;
    modal.openModal({
      // title: t('onboarding', 'Welcome to Post0'),
      withCloseButton: true,
      closeOnEscape: false,
      removeLayout: true,
      askClose: 'neutral',
      fullScreen: true,
      onClose: handleClose,
      children: (
        <OnboardingModal
          onClose={handleClose}
          onFirstPost={handleFirstPost}
        />
      ),
    });
  }, [query, handleClose, handleFirstPost, t]);
  
  return null;
};
