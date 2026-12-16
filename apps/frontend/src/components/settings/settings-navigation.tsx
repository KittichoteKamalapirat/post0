'use client';

import { useState } from 'react';
import { Settings2, CreditCard, Users, Rss, Layers, PenTool, Grid, Zap, Code, Webhook, Search } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import { ListRow } from '../design/primitives';

const icons = {
  global_settings: Settings2, plan: CreditCard, teams: Users,
  autopost: Rss, sets: Layers, signatures: PenTool,
  apps: Grid, plugs: Zap, agents: Code, webhooks: Webhook,
};

export function SettingsNavigation({ list, tab, select }: {
  list: { tab: string; label: string }[];
  tab: string;
  select: (tab: string) => void;
}) {
  const t = useT();
  const [query, setQuery] = useState('');
  const groups = [
    { label: t('settings_workspace', 'Workspace'), keys: ['global_settings', 'plan', 'teams'] },
    { label: t('settings_publishing', 'Publishing'), keys: ['sets', 'signatures'] },
    { label: t('settings_automations', 'Automations'), keys: ['autopost', 'plugs'] },
    { label: t('settings_connections', 'Connections'), keys: ['apps'] },
    { label: t('settings_developer', 'Developer'), keys: ['agents', 'webhooks'] },
  ];
  const filter = query.trim().toLowerCase();
  const sections = groups.map(({ label, keys }) => ({
    label,
    items: keys.flatMap(key => {
      const item = list.find(entry => entry.tab === key);
      if (!item) return [];
      const synonyms = key === 'plan' ? 'subscription invoice payment upgrade pricing billing' :
        key === 'global_settings' ? 'name rename' :
        key === 'apps' ? 'integrations access revoke' :
        key === 'agents' ? 'mcp chatgpt claude' :
        key === 'autopost' ? 'feed' :
        key === 'plugs' ? 'reply repost likes' : '';
      return [item.label, label, key, synonyms].join(' ').toLowerCase().includes(filter) ? [item] : [];
    }),
  })).filter(section => section.items.length);
  return (
    <nav aria-label={t('settings', 'Settings')} className="w-[212px] shrink-0 flex flex-col gap-[18px] mobile:w-full mobile:gap-[10px]">
      <label className="flex items-center gap-[8px] px-[12px] h-[38px] bg-white rounded-[10px] border border-post0-line focus-within:ring-2 focus-within:ring-post0-ink">
        <Search size={16} aria-hidden />
        <input type="search" aria-label={t('find_setting', 'Find a setting')} placeholder={t('find_setting', 'Find a setting')}
          className="min-w-0 flex-1 bg-transparent outline-none text-[14px]" value={query}
          onChange={event => setQuery(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter' && sections.length) select(sections[0].items[0].tab);
          }} />
      </label>
      <div className="flex flex-col gap-[18px] mobile:flex-row mobile:gap-[6px] mobile:overflow-x-auto mobile:pb-[4px]">
        {sections.map(section => (
          <section key={section.label} className="flex flex-col gap-[2px] mobile:flex-row mobile:gap-[6px] mobile:shrink-0 mobile:[&_button]:w-auto mobile:[&_button]:h-[42px]">
            <h2 className="px-[10px] mb-[4px] text-[12px] font-[600] text-post0-muted mobile:hidden">{section.label}</h2>
            {section.items.map(item => {
              const Icon = icons[item.tab as keyof typeof icons];
              return <ListRow key={item.tab} icon={<Icon size={17} aria-hidden />} label={item.label}
                active={item.tab === tab} onClick={() => select(item.tab)} />;
            })}
          </section>
        ))}
        {!sections.length && <p role="status" className="text-[14px] text-post0-muted">{t('no_settings', 'No settings found')}</p>}
      </div>
    </nav>
  );
}
