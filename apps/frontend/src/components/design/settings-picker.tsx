'use client';

import { Select } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { SettingsSelect } from './primitives';

type Choice = { value: string; label: string; keywords?: string };

// `fill` makes the picker as wide as its container instead of a settings row's
// fixed width, for a toolbar.
export function SettingsPicker({ label, value, options, onChange, disabled, fill }: {
  label: string;
  value: string;
  options: Choice[];
  onChange: (next: string) => void;
  disabled?: boolean;
  fill?: boolean;
}) {
  const t = useT();
  const mobile = useMediaQuery('(max-width: 1025px) and (pointer: coarse)');
  if (mobile) {
    return (
      <SettingsSelect label={label} value={value} disabled={disabled}
        className={fill ? '!w-full' : undefined}
        onChange={event => onChange(event.target.value)}>
        {options.map(option => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </SettingsSelect>
    );
  }

  return (
    <Select
      aria-label={label}
      className={fill ? 'w-full' : 'w-[280px] mobile:w-full'}
      data={options}
      value={value}
      disabled={disabled}
      onChange={next => {
        if (next !== null && next !== value) onChange(next);
      }}
      searchable
      allowDeselect={false}
      hoverOnSearchChange
      onFocus={event => event.currentTarget.select()}
      filter={(query, item) =>
        [item.label, item.value, item.keywords].join(' ').replace(/_/g, ' ')
          .toLowerCase().includes(query.trim().replace(/_/g, ' ').toLowerCase())
      }
      nothingFound={t('no_matches', 'No matches')}
      withinPortal
      dropdownPosition="flip"
      maxDropdownHeight={280}
      radius={10}
      styles={{
        input: {
          color: 'var(--post0-ink)', background: 'var(--post0-canvas)',
          borderColor: 'var(--post0-line)', fontFamily: 'inherit', textOverflow: 'ellipsis',
          '&:focus': { borderColor: 'var(--post0-ink)' },
        },
        dropdown: { borderColor: 'var(--post0-line)', boxShadow: '0 8px 26px #242b2e1a' },
        item: {
          color: 'var(--post0-ink)', borderRadius: 7,
          '&[data-hovered]': { background: 'var(--post0-fill)' },
          '&[data-selected], &[data-selected]:hover': {
            color: 'var(--post0-ink)', background: 'var(--post0-fill-strong)', fontWeight: 600,
          },
        },
      }}
    />
  );
}
