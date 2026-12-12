import i18next from '@post0/react/translation/i18next';
import { areYouSure } from '@post0/frontend/components/layout/new-modal';

// A confirm dialog. With no custom confirm label it is a plain "Delete", so it
// is red unless the caller says otherwise; a custom label is only red when the
// caller passes destructive.
export const deleteDialog = async (
  message: string,
  confirmButton?: string,
  title?: string,
  cancelButton?: string,
  destructive?: boolean
) => {
  return areYouSure({
    title: title || i18next.t('are_you_sure', 'Are you sure?'),
    description: message,
    approveLabel: confirmButton || i18next.t('delete', 'Delete'),
    cancelLabel: cancelButton || i18next.t('cancel', 'Cancel'),
    destructive: destructive ?? !confirmButton,
  });
};
