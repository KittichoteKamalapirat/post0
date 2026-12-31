// The drawings of the launch site. They say nothing, so a screen reader skips
// them

export const LaunchpadCoco = () => (
  <svg width="32" height="36" viewBox="96 84 320 356" aria-hidden="true">
    <path
      d="M256 96c-66 0-106 50-106 116v130h212V212c0-66-40-116-106-116Z"
      fill="#fff"
    />
    <g fill="#23282D">
      <circle cx="212" cy="206" r="15" />
      <circle cx="300" cy="206" r="15" />
    </g>
    <path
      d="M232 228h48l-24 32Z"
      fill="#FFB02E"
      stroke="#FFB02E"
      strokeWidth="16"
      strokeLinejoin="round"
    />
    <path
      d="M112 308 160 288 208 314 256 290 304 314 352 288 400 308C396 388 336 430 256 430S116 388 112 308Z"
      fill="#6E4129"
      stroke="#6E4129"
      strokeWidth="14"
      strokeLinejoin="round"
    />
  </svg>
);

// Behind the title of the home page. The white cards cover the palm's foot
export const LaunchpadScene = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none absolute inset-x-0 top-0 h-[260px] overflow-hidden"
  >
    <span className="absolute end-[22px] top-[10px] h-[74px] w-[74px] rounded-full bg-[#ffd84d] shadow-[0_0_0_12px_#ffe88a88] lg:end-[max(200px,calc(50vw-340px))]" />
    <svg
      viewBox="-40 0 280 420"
      className="absolute end-[-44px] top-[28px] h-[225px] w-[150px] lg:end-[max(0px,calc(50vw-560px))] lg:h-[300px] lg:w-[200px]"
    >
      <path
        d="M58 130c8 90 4 190-10 290h44c4-100 2-200-14-290z"
        fill="#a87246"
      />
      <path
        d="M58 175h26M61 215h26M61 255h27M59 295h30M56 335h33M53 375h36"
        stroke="#7f5030"
        strokeWidth="6"
      />
      <g fill="#1f8a5b">
        <path d="M70 120C40 60-10 60-40 96c40-14 76-2 110 24z" />
        <path d="M70 120C120 40 190 40 236 92 176 66 122 82 70 120z" />
        <path d="M70 120C60 50 90 10 150 2 112 34 92 70 70 120z" />
      </g>
      <g fill="#2fae70">
        <path d="M70 120C30 100-10 120-24 164c26-32 58-42 94-44z" />
        <path d="M70 120C120 92 176 110 196 160 160 122 118 116 70 120z" />
        <path d="M70 120C54 70 24 36-20 30c44 22 66 50 90 90z" />
      </g>
      <g fill="#6E4129">
        <circle cx="52" cy="134" r="16" />
        <circle cx="88" cy="136" r="16" />
      </g>
      <circle cx="70" cy="146" r="17" fill="#835136" />
    </svg>
  </div>
);

export const LaunchpadSea = () => (
  <svg
    viewBox="0 0 400 60"
    preserveAspectRatio="none"
    aria-hidden="true"
    className="block h-[48px] w-full border-b-[16px] border-[#1c93a8] box-content"
  >
    <path d="M0 24q50-24 100 0t100 0 100 0 100 0v36H0z" fill="#35b5c4" />
    <path d="M0 40q50-18 100 0t100 0 100 0 100 0v20H0z" fill="#1c93a8" />
  </svg>
);
