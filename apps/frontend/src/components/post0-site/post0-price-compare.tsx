import Image from 'next/image';
import Link from 'next/link';

export type Post0PriceRow = {
  name: string;
  logo: string;
  href: string;
  free: string;
  paidFrom: string;
  sourceHref: string;
  checked: string;
  ours?: boolean;
};

// "$99 per user/month ($69 billed yearly)" shows as the price, then the
// billing note on a quieter second line.
const splitPrice = (paidFrom: string) => {
  const match = paidFrom.match(/^(.*?)(?: \((.*)\)|, (.*))$/);
  return match
    ? { price: match[1], note: match[2] ?? match[3] }
    : { price: paidFrom, note: undefined };
};

const ToolName = ({ row }: { row: Post0PriceRow }) => (
  <span className="flex items-center gap-3">
    <Link
      href={row.href}
      className="flex items-center gap-3 underline-offset-4 hover:underline"
    >
      <Image
        src={row.logo}
        alt=""
        width={32}
        height={32}
        className="h-8 w-8 shrink-0 rounded-[8px] border border-[#ece6dc] bg-white object-contain p-1"
      />
      {row.name}
    </Link>
    {row.ours && (
      <span className="rounded-full bg-[#151515] px-2 py-0.5 text-[11px] font-semibold text-white">
        Flat price
      </span>
    )}
  </span>
);

const Source = ({ row }: { row: Post0PriceRow }) => (
  <a
    href={row.sourceHref}
    rel={row.sourceHref.startsWith('/') ? undefined : 'noopener'}
    aria-label={`${row.name} pricing page, checked ${row.checked}`}
    className="text-[#78716c] underline decoration-[#cfc8bb] underline-offset-4 hover:text-[#151515]"
  >
    {row.checked}
  </a>
);

const Price = ({ row }: { row: Post0PriceRow }) => {
  const { price, note } = splitPrice(row.paidFrom);
  return (
    <>
      <span className="block text-base font-semibold leading-6 text-[#151515]">
        {price}
      </span>
      {note && <span className="block text-[#78716c]">{note}</span>}
    </>
  );
};

export const Post0PriceCompare = ({ rows }: { rows: Post0PriceRow[] }) => (
  <>
    <ul className="mt-8 flex flex-col gap-3 sm:hidden">
      {rows.map((row) => (
        <li
          key={row.name}
          className={`rounded-[16px] border px-4 py-4 text-sm ${
            row.ours
              ? 'border-[#151515] bg-[#f1e9dd]'
              : 'border-[#e5dfd5] bg-white'
          }`}
        >
          <div className="font-semibold">
            <ToolName row={row} />
          </div>
          <div className="mt-3">
            <Price row={row} />
          </div>
          <p className="mt-2 text-[#3f3b35]">Free: {row.free}</p>
          <p className="mt-2 text-xs text-[#78716c]">
            Price checked <Source row={row} />
          </p>
        </li>
      ))}
    </ul>
    <div className="mt-8 hidden overflow-hidden rounded-[20px] border border-[#e5dfd5] bg-white sm:block">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="text-xs uppercase tracking-[0.06em] text-[#78716c]">
            <th scope="col" className="px-6 pb-3 pt-5 font-semibold">
              Tool
            </th>
            <th scope="col" className="px-6 pb-3 pt-5 font-semibold">
              Paid plans from
            </th>
            <th scope="col" className="px-6 pb-3 pt-5 font-semibold">
              Free option
            </th>
            <th scope="col" className="px-6 pb-3 pt-5 text-right font-semibold">
              Price checked
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.name}
              className={
                row.ours
                  ? 'bg-[#f1e9dd]'
                  : 'border-t border-[#efeae2] first:border-0'
              }
            >
              <th
                scope="row"
                className="px-6 py-4 align-top text-base font-semibold leading-6"
              >
                <ToolName row={row} />
              </th>
              <td className="px-6 py-4 align-top">
                <Price row={row} />
              </td>
              <td className="px-6 py-4 align-top leading-6 text-[#3f3b35]">
                {row.free}
              </td>
              <td className="whitespace-nowrap px-6 py-4 text-right align-top leading-6">
                <Source row={row} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </>
);
