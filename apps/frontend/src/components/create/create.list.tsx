'use client';

import { FC, ReactNode } from 'react';
import clsx from 'clsx';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useT } from '@post0/react/translation/get.transation.service.client';
import {
  LIST_COLUMNS,
  LIST_ROWS,
  LIST_THINGS,
  ROW_LENGTH,
  THING_LENGTH,
  VIDEO_LINE_LENGTH,
  withoutEmojis,
} from '@post0/nestjs-libraries/dtos/video-projects/video.project.dto';
import { pillOutlineClassName } from '@post0/frontend/components/design/primitives';
import { px, Words } from '@post0/frontend/components/create/create.preview';
import {
  CAPTION_LOOK,
  Draft,
  Recording,
} from '@post0/frontend/components/create/create.types';

// The same places and sizes as renderList in app.recording.renderer.ts, in
// pixels of its 1080x1350 slide
const LIST = {
  left: 40,
  top: 236,
  bottom: 1160,
  tall: 1300,
  row: 110,
  cell: 210,
};
const LIST_COLORS = ['#ff7a66', '#ffce54', '#8ec5f4'];
const LIST_ENDING = { top: 1188, height: 112, width: 950 };
const THING = { picture: 200, name: 74 };
const HOOK_THINGS = [0, 5, 10, 3];
const HOOK_PICTURE = { top: 640, size: 300, gap: 36 };
const INK = 'text-[#242b2e]';

const Thing: FC<{ sheet: Recording; cell: number; size: number }> = ({
  sheet,
  cell,
  size,
}) => (
  <div
    className="shrink-0 bg-white"
    style={{
      width: px(size),
      height: px(size),
      backgroundImage: `url(${JSON.stringify(sheet.path)})`,
      backgroundSize: `${LIST_COLUMNS * 100}% ${LIST_ROWS * 100}%`,
      backgroundPosition: `${
        ((cell % LIST_COLUMNS) / (LIST_COLUMNS - 1)) * 100
      }% ${(Math.floor(cell / LIST_COLUMNS) / (LIST_ROWS - 1)) * 100}%`,
    }}
  />
);

const Place: FC<{
  left: number;
  top: number;
  width: number;
  height: number;
  className?: string;
  children: ReactNode;
}> = ({ left, top, width, height, className, children }) => (
  <div
    className={clsx('absolute flex items-center justify-center', className)}
    style={{
      left: px(left),
      top: px(top),
      width: px(width),
      height: px(height),
    }}
  >
    {children}
  </div>
);

export const ListSlide: FC<{ draft: Draft; index: number }> = ({
  draft,
  index,
}) => {
  const { rows, things, ending } = draft.list!;
  const sheet = draft.pictures?.[0];
  const kind = sheet ? 'picture' : 'words';
  if (index === 0) {
    const { top, size, gap } = HOOK_PICTURE;
    return (
      <>
        <Place left={0} top={90} width={1080} height={sheet ? 510 : 1130}>
          <Words
            key={kind}
            text={draft.lines[0]}
            look={CAPTION_LOOK[draft.captionStyle].text}
            kind={sheet ? 'hookPicture' : 'hook'}
          />
        </Place>
        {sheet &&
          HOOK_THINGS.map((place, i) => (
            <Place
              key={place}
              left={(1080 - gap) / 2 - size + (i % 2) * (size + gap)}
              top={top + Math.floor(i / 2) * (size + gap)}
              width={size}
              height={size}
              className="overflow-hidden rounded-[14.6%]"
            >
              <Thing sheet={sheet} cell={things[place].cell} size={size} />
            </Place>
          ))}
      </>
    );
  }

  const height =
    ((ending.trim() ? LIST.bottom : LIST.tall) - LIST.top) / LIST_ROWS;
  return (
    <>
      <Place left={0} top={44} width={1080} height={172}>
        <Words text={draft.lines[1]} look={INK} kind="listTitle" />
      </Place>
      {rows.map((name, row) => (
        <div
          key={row}
          className="absolute flex bg-white border-[#242b2e]"
          style={{
            left: px(LIST.left),
            top: px(LIST.top + row * height),
            width: px(LIST.row + LIST.cell * LIST_COLUMNS),
            height: px(height),
            borderWidth: px(4),
            borderTopWidth: row ? 0 : px(4),
          }}
        >
          <div
            className="shrink-0 flex items-center justify-center border-e-[#242b2e]"
            style={{
              width: px(LIST.row),
              background: LIST_COLORS[row],
              borderInlineEndWidth: px(4),
            }}
          >
            <Words text={name} look={INK} kind="row" />
          </div>
          {things
            .slice(row * LIST_COLUMNS, (row + 1) * LIST_COLUMNS)
            .map((thing) => (
              <div
                key={thing.cell}
                className="flex-1 min-w-0 flex flex-col items-center justify-center"
              >
                {sheet && (
                  <Thing sheet={sheet} cell={thing.cell} size={THING.picture} />
                )}
                <div
                  className="shrink-0 flex items-center justify-center"
                  style={{ height: sheet ? px(THING.name) : 'auto' }}
                >
                  <Words
                    key={kind}
                    text={thing.name}
                    look={INK}
                    kind={sheet ? 'thingPicture' : 'thing'}
                  />
                </div>
              </div>
            ))}
        </div>
      ))}
      {ending.trim() && (
        <Place
          left={LIST.left}
          {...LIST_ENDING}
          className="bg-[#242b2e] rounded-[3.4%/28.6%]"
        >
          <Words text={ending} look="text-white" kind="listEnding" />
        </Place>
      )}
    </>
  );
};

export const CreateTopics: FC<{
  draft: Draft;
  disabled: boolean;
  onTopic: (topic: number) => void;
}> = ({ draft, disabled, onTopic }) => {
  const t = useT();
  return (
    <section>
      <h3 className="text-[16px] font-[600]">{t('create_topics', 'Topic')}</h3>
      <p className="mt-[2px] mb-[12px] text-[14px] text-post0-muted">
        {t(
          'create_topics_hint',
          'Same design, different lists. Make the others later as new posts.'
        )}
      </p>
      <div className="flex flex-col gap-[8px]">
        {draft.topics!.map((topic, index) => {
          const picked = index === draft.topic;
          // the open one is edited in the draft
          const [hook, title] = picked ? draft.lines : topic.lines;
          return (
            <button
              key={index}
              type="button"
              disabled={disabled}
              aria-pressed={picked}
              onClick={() => onTopic(index)}
              className={clsx(
                'min-h-[44px] px-[14px] py-[10px] rounded-[10px] border-2 bg-white text-start text-[14px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-post0-ink disabled:opacity-60 [overflow-wrap:anywhere]',
                picked
                  ? 'border-post0-accent'
                  : 'border-post0-line hover:bg-post0-hover'
              )}
            >
              <span className="block font-[600]">{hook}</span>
              <span className="block text-[13px] text-post0-muted">
                {title}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

const fieldClassName =
  'block w-full min-w-0 h-[44px] px-[12px] rounded-[8px] border border-post0-line bg-white text-[14px] mobile:text-[16px] text-post0-ink outline-none focus-visible:border-post0-ink disabled:opacity-60';

export const CreateListFields: FC<{
  draft: Draft;
  onDraft: (draft: Draft) => void;
  disabled: boolean;
  onScene: (scene: number) => void;
}> = ({ draft, onDraft, disabled, onScene }) => {
  const t = useT();
  const list = draft.list!;
  const { rows, things, ending } = list;
  const change = (part: Partial<typeof list>) =>
    onDraft({ ...draft, list: { ...list, ...part } });
  const setLine = (index: number, text: string) =>
    onDraft({
      ...draft,
      lines: draft.lines.map((line, i) => (i === index ? text : line)),
    });
  // it changes places with the thing above or under it, picture and all
  const move = (from: number, to: number) => {
    onScene(1);
    change({
      things: things.map((thing, index) =>
        index === from ? things[to] : index === to ? things[from] : thing
      ),
    });
  };

  const field = (
    label: string,
    value: string,
    maxLength: number,
    scene: number,
    onText: (text: string) => void
  ) => (
    <label className="block text-[13px] text-post0-muted">
      {label}
      <input
        type="text"
        maxLength={maxLength}
        disabled={disabled}
        value={value}
        onFocus={() => onScene(scene)}
        onChange={(event) => onText(withoutEmojis(event.target.value))}
        className={`mt-[4px] ${fieldClassName}`}
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-[14px]">
      {field(
        t('create_list_hook', 'Slide 1: the hook, 1 to 5 words'),
        draft.lines[0],
        VIDEO_LINE_LENGTH,
        0,
        (text) => setLine(0, text)
      )}
      {field(
        t('create_list_title', 'Slide 2: what is ranked'),
        draft.lines[1],
        VIDEO_LINE_LENGTH,
        1,
        (text) => setLine(1, text)
      )}
      <p className="text-[13px] leading-[1.4] text-post0-muted">
        {t(
          'create_list_hint',
          'Put one thing where some people will disagree. That is what they comment on.'
        )}
      </p>
      {rows.map((name, row) => (
        <fieldset
          key={row}
          className="min-w-0 p-[12px] rounded-[12px] bg-post0-tint flex flex-col gap-[8px]"
        >
          <div className="flex items-end gap-[10px]">
            <span
              aria-hidden
              className="shrink-0 w-[10px] h-[44px] rounded-[5px]"
              style={{ background: LIST_COLORS[row] }}
            />
            <div className="flex-1 min-w-0">
              {field(
                t('create_list_row', 'Name of row {{number}}', {
                  number: row + 1,
                }),
                name,
                ROW_LENGTH,
                1,
                (text) =>
                  change({ rows: rows.map((r, i) => (i === row ? text : r)) })
              )}
            </div>
          </div>
          {things
            .slice(row * LIST_COLUMNS, (row + 1) * LIST_COLUMNS)
            .map((thing, column) => {
              const index = row * LIST_COLUMNS + column;
              return (
                <div key={thing.cell} className="flex items-center gap-[4px]">
                  <input
                    type="text"
                    aria-label={t(
                      'create_list_thing',
                      'Row {{row}}, thing {{number}}',
                      { row: row + 1, number: column + 1 }
                    )}
                    maxLength={THING_LENGTH}
                    disabled={disabled}
                    value={thing.name}
                    onFocus={() => onScene(1)}
                    onChange={(event) => {
                      const text = withoutEmojis(event.target.value);
                      change({
                        things: things.map((other) =>
                          other === thing
                            ? { ...thing, name: text, shows: text }
                            : other
                        ),
                      });
                    }}
                    className={fieldClassName}
                  />
                  {[
                    {
                      to: index - LIST_COLUMNS,
                      label: t('create_list_up', 'Move {{name}} up', {
                        name: thing.name,
                      }),
                      Icon: ArrowUp,
                    },
                    {
                      to: index + LIST_COLUMNS,
                      label: t('create_list_down', 'Move {{name}} down', {
                        name: thing.name,
                      }),
                      Icon: ArrowDown,
                    },
                  ].map(({ to, label, Icon }) => (
                    <button
                      key={to}
                      type="button"
                      disabled={disabled || to < 0 || to >= LIST_THINGS}
                      onClick={() => move(index, to)}
                      aria-label={label}
                      className="shrink-0 w-[44px] h-[44px] rounded-full flex items-center justify-center outline-none hover:bg-post0-hover disabled:opacity-30 focus-visible:ring-2 focus-visible:ring-post0-ink"
                    >
                      <Icon size={16} aria-hidden />
                    </button>
                  ))}
                </div>
              );
            })}
        </fieldset>
      ))}
      {field(
        t('create_list_ending', 'Your line under the list, or leave it empty'),
        ending,
        VIDEO_LINE_LENGTH,
        1,
        (text) => change({ ending: text })
      )}
    </div>
  );
};

// All the pictures of a list are made at once
export const CreateSheet: FC<{
  picture?: Recording | null;
  cost: number;
  // not enough credits
  short: boolean;
  disabled: boolean;
  drawing: boolean;
  onDraw: () => void;
  onRemove: () => void;
}> = ({ picture, cost, short, disabled, drawing, onDraw, onRemove }) => {
  const t = useT();
  return (
    <>
      <div className="flex flex-wrap items-center gap-[8px]">
        <button
          type="button"
          disabled={disabled || short}
          onClick={onDraw}
          className={`${pillOutlineClassName} inline-flex h-[44px] px-[18px] text-[14px]`}
        >
          {drawing
            ? t('create_sheet_making', 'Making your pictures')
            : picture
            ? t('create_sheet_again', 'Make new ones, {{cost}} credits', {
                cost,
              })
            : t('create_sheet_make', 'Make 12 AI pictures, {{cost}} credits', {
                cost,
              })}
        </button>
        {picture && !drawing && (
          <button
            type="button"
            disabled={disabled}
            onClick={onRemove}
            className={`${pillOutlineClassName} inline-flex h-[44px] px-[18px] text-[14px]`}
          >
            {t('create_sheet_remove', 'Only words')}
          </button>
        )}
      </div>
      <p role="status" className="mt-[8px] text-[13px] text-post0-muted">
        {drawing
          ? t('create_picture_wait', 'This takes up to a minute.')
          : short
          ? t('create_sheet_short', 'Not enough credits for AI pictures.')
          : t(
              'create_sheet_hint',
              'One small picture for each thing in the list. Without them the list has only words.'
            )}
      </p>
    </>
  );
};
