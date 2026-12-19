'use client';

import { useModals } from '@post0/frontend/components/layout/new-modal';
import {
  cookieName,
  fallbackLng,
  languages,
} from '@post0/react/translation/i18n.config';
import i18next from 'i18next';
import useCookie from 'react-use-cookie';
import ReactCountryFlag from 'react-country-flag';
import { List, Box, Group, Text } from '@mantine/core';
import React, { useCallback, useState } from 'react';
import {
  SettingsRow,
  SettingsSection,
} from '@post0/frontend/components/design/primitives';
import { SettingsPicker } from '../design/settings-picker';
import countries from 'i18n-iso-countries';

// Register required locales
import countriesEn from 'i18n-iso-countries/langs/en.json';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { ModalWrapperComponent } from '../new-launch/modal.wrapper.component';

import clsx from 'clsx';
countries.registerLocale(countriesEn);

const getCountryCodeForFlag = (languageCode: string) => {
  // For multi-region languages, here are some common defaults
  if (languageCode === 'en') return 'GB';
  if (languageCode === 'es') return 'ES';
  if (languageCode === 'ar') return 'SA';
  if (languageCode === 'zh') return 'CN';
  if (languageCode === 'he') return 'IL';
  if (languageCode === 'ja') return 'JP';
  if (languageCode === 'ko') return 'KR';
  if (languageCode === 'vi') return 'VN';

  // Check if language code itself is a valid country code
  try {
    const countryName = countries.getName(languageCode.toUpperCase(), 'en');
    if (countryName) {
      return languageCode.toUpperCase();
    }
  } catch (e) {
    // Not a valid country code, continue to next approach
  }

  // Try to extract region code if language code has a region component (e.g., en-US)
  const parts = languageCode.split('-');
  if (parts.length > 1) {
    const regionCode = parts[1].toUpperCase();
    try {
      const countryName = countries.getName(regionCode, 'en');
      if (countryName) {
        return regionCode;
      }
    } catch (e) {
      // Not a valid country code, continue to next approach
    }
  }

  // For most language codes that match their primary country
  // Examples: fr->FR, it->IT, de->DE, etc.
  return languageCode.toUpperCase();
};

// Saves the language in the cookie, switches i18next and flips the page
// direction for right-to-left languages.
const useChangeLanguage = () => {
  const currentLanguage = i18next.resolvedLanguage || fallbackLng;
  const [_, setCookie] = useCookie(cookieName, currentLanguage || fallbackLng);
  return useCallback((language: string) => {
    setCookie(language);
    i18next.changeLanguage(language);
    const rtlLanguages = ['he', 'ar'];
    const dir = rtlLanguages.includes(language) ? 'rtl' : 'ltr';
    document.documentElement.setAttribute('dir', dir);
  }, []);
};

// A language's name in its own script
const getLanguageName = (code: string) => {
  try {
    return new Intl.DisplayNames([code], { type: 'language' }).of(code);
  } catch (error) {
    return code;
  }
};

export const ChangeLanguageComponent = () => {
  const currentLanguage = i18next.resolvedLanguage || fallbackLng;
  const availableLanguages = languages;
  const changeLanguage = useChangeLanguage();
  const modals = useModals();

  const handleLanguageChange = (language: string) => {
    changeLanguage(language);
    modals.closeCurrent();
  };

  return (
    <div className="relative">
      <div className="grid grid-cols-4 gap-2">
        {availableLanguages.map((language) => (
          <div
            className={clsx(
              'flex items-center flex-col bg-newTableHeader hover:bg-newTableBorder p-[20px] cursor-pointer gap-2',
              language === currentLanguage ? 'border border-textColor' : ''
            )}
            key={language}
            onClick={() => handleLanguageChange(language)}
          >
            <ReactCountryFlag
              countryCode={getCountryCodeForFlag(language)}
              svg
              style={{
                width: '1.5em',
                height: '1.5em',
              }}
              title={language}
            />
            <Text weight={language === currentLanguage ? 'bold' : 'normal'}>
              {getLanguageName(language)}
            </Text>
          </div>
        ))}
      </div>
    </div>
  );
};
export const LanguageComponent = () => {
  const modal = useModals();
  const currentLanguage = i18next.resolvedLanguage || fallbackLng;
  const t = useT();
  const openModal = () => {
    modal.openModal({
      title: t('change_language', 'Change Language'),
      withCloseButton: true,
      children: <ChangeLanguageComponent />,
    });
  };
  return (
    <div
      onClick={openModal}
      className="rounded-full overflow-hidden h-[22px] w-[22px] relative cursor-pointer"
    >
      <ReactCountryFlag
        countryCode={getCountryCodeForFlag(currentLanguage)}
        svg
        style={{
          width: '22px',
          height: '22px',
          position: 'absolute',
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          objectFit: 'cover',
        }}
        title={currentLanguage}
      />
    </div>
  );
};

const englishLanguageName = (code: string) => {
  try {
    return new Intl.DisplayNames(['en'], { type: 'language' }).of(code.replace('_', '-'));
  } catch {
    return code;
  }
};

export const LanguageSettings = () => {
  const t = useT();
  const changeLanguage = useChangeLanguage();
  const [language, setLanguage] = useState(
    i18next.resolvedLanguage || fallbackLng
  );

  return (
    <SettingsSection title={t('language', 'Language')}>
      <SettingsRow label={t('app_language', 'App language')} stack>
        <SettingsPicker
          label={t('language', 'Language')}
          value={language}
          options={languages.map(code => ({
            value: code,
            label: getLanguageName(code) || code,
            keywords: englishLanguageName(code),
          }))}
          onChange={code => {
            setLanguage(code);
            changeLanguage(code);
          }}
        />
      </SettingsRow>
    </SettingsSection>
  );
};
