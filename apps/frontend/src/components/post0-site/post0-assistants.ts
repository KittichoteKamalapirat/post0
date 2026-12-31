import {
  POST0_FREE,
  POST0_SITE,
  type Post0Faq,
} from '@post0/frontend/components/post0-site/post0-site.config';

// Setup facts for /mcp and the per-assistant guides under /mcp/<slug>.
// Backticks in steps mark text shown as code, such as a command or path.
// Update ASSISTANTS_CHECKED_ON when a client's menus change.

export const POST0_MCP_URL = `${POST0_SITE.url}/api/mcp-oauth-dynamic`;
export const ASSISTANTS_CHECKED_ON = '2026-12-23';

export type Post0Assistant = {
  slug: string;
  name: string;
  // Heading on /mcp, e.g. "Claude (web, desktop and mobile)".
  client: string;
  title: string;
  description: string;
  answer: string;
  steps: string[];
  codeLabel?: string;
  code?: string;
  // Text to paste into a coding agent so it sets Post0 up by itself.
  agentPrompt?: string;
  prompts: string[];
  troubleshooting: { problem: string; fix: string }[];
  faq: Post0Faq[];
};

const freeNote = `Post0 is free for ${POST0_FREE.videosPerMonth} videos a month; drafts are always free.`;

const sharedPrompts = [
  'List my Post0 channels.',
  'Schedule this video to my TikTok, Instagram and YouTube for tomorrow at 6 pm my time, with this caption: …',
  'Save this as a draft on TikTok instead of posting it.',
  'Write a YouTube title under 60 characters and a short caption for each platform, then show me before posting.',
];

const signInTrouble = {
  problem: 'It posts to the wrong account or cannot find a channel',
  fix: 'The connection belongs to the Post0 workspace you signed in to. Ask the assistant to run getPost0Profile to see which one, then sign out of the connection and sign in to the right workspace.',
};

const mediaTrouble = {
  problem: 'The video is rejected',
  fix: 'Use an MP4 file up to 1 GB, or up to 300 MB for Instagram. iPhone .mov files that are really QuickTime need converting to MP4 first.',
};

export const POST0_ASSISTANTS: Post0Assistant[] = [
  {
    slug: 'chatgpt',
    name: 'ChatGPT',
    client: 'ChatGPT',
    title:
      'Schedule Social Media Posts from ChatGPT (TikTok, Instagram, YouTube)',
    description:
      'Use ChatGPT to post and schedule videos to TikTok, Instagram, YouTube and more with the Post0 app. Setup takes a minute: connect the app and sign in.',
    answer:
      'Connect the Post0 app in ChatGPT, sign in with your Post0 account, then ask ChatGPT to post or schedule a video to your channels. ChatGPT writes the captions, Post0 checks each platform’s settings and does the posting.',
    steps: [
      'In ChatGPT, open the app directory from the sidebar or Settings, Apps, and search for Post0.',
      'Choose Connect and sign in to Post0 in the window that opens.',
      'In a chat, attach your video and ask ChatGPT to post or schedule it with Post0.',
      'Using ChatGPT developer mode instead? Choose Create app, paste the URL above and pick OAuth as the authentication.',
    ],
    prompts: sharedPrompts,
    troubleshooting: [
      {
        problem: 'Post0 does not show up in the chat',
        fix: 'Start a new chat, open the + menu and pick Post0, or mention Post0 by name in your message.',
      },
      mediaTrouble,
      signInTrouble,
    ],
    faq: [
      {
        question: 'Can ChatGPT post to TikTok and Instagram?',
        answer:
          'Not by itself. With the Post0 app connected, ChatGPT can post and schedule videos to TikTok, Instagram, YouTube, Facebook and other channels you connected in Post0.',
      },
      {
        question: 'Is the Post0 ChatGPT app free?',
        answer: `The app is free to connect. ${freeNote}`,
      },
      {
        question: 'Does ChatGPT see my social media passwords?',
        answer:
          'No. You connect each social account in Post0 with the platform’s own sign-in. ChatGPT only gets access to your Post0 workspace, which you can revoke in Post0 Settings, Apps.',
      },
    ],
  },
  {
    slug: 'claude',
    name: 'Claude',
    client: 'Claude (web, desktop and mobile)',
    title: 'Post to Social Media from Claude: Post0 Connector Setup',
    description:
      'Connect Post0 to Claude to draft, schedule and publish posts to TikTok, Instagram, YouTube, LinkedIn and more from chat. One URL and a Post0 sign-in.',
    answer:
      'Add Post0 as a custom connector in Claude with one URL, sign in to Post0, and Claude can draft, schedule and publish posts to your connected channels, including photo carousels and TikTok inbox drafts.',
    steps: [
      'Open Settings, then Connectors, and choose Add custom connector.',
      'Name it Post0 and paste the URL above.',
      'Choose Connect and sign in to Post0 in the window that opens.',
    ],
    prompts: [
      ...sharedPrompts,
      'Turn these 6 images into a TikTok photo slideshow and send it to my TikTok inbox as a draft.',
    ],
    troubleshooting: [
      {
        problem: 'Claude does not use Post0',
        fix: 'Check that the Post0 connector is turned on for the chat in the tools menu, then mention Post0 in your message.',
      },
      {
        problem: 'Claude cannot pass the video I attached',
        fix: 'Files attached in chat cannot be handed to connectors directly. Claude will show an upload box: drop the same file there.',
      },
      signInTrouble,
    ],
    faq: [
      {
        question: 'Can Claude post to social media?',
        answer:
          'Yes, with a connector. Post0 adds tools to Claude for posting and scheduling to TikTok, Instagram, YouTube, Facebook, Threads, LinkedIn, X and Pinterest.',
      },
      {
        question: 'Does it work on the Claude mobile app?',
        answer:
          'Yes. Add the connector once on claude.ai or the desktop app and it is available on your phone too.',
      },
      {
        question: 'Is the Post0 connector free?',
        answer: `The connector is free. ${freeNote}`,
      },
    ],
  },
  {
    slug: 'claude-code',
    name: 'Claude Code',
    client: 'Claude Code',
    title: 'Claude Code Social Media MCP: Post and Schedule from the Terminal',
    description:
      'Add the Post0 MCP server to Claude Code to post images and videos from your computer to TikTok, Instagram, YouTube and more, or automate a posting routine.',
    answer:
      'Run one command to add the Post0 MCP server to Claude Code, sign in with /mcp, and Claude Code can upload files from your computer and post or schedule them to your channels. It is handy for posting routines, like a weekly batch of clips.',
    steps: [
      'Run the command below, then run `/mcp` in Claude Code and pick post0 to sign in.',
    ],
    codeLabel: 'Terminal',
    code: `claude mcp add --transport http post0 ${POST0_MCP_URL}`,
    agentPrompt: `Add the Post0 MCP server to this machine: run \`claude mcp add --transport http post0 ${POST0_MCP_URL}\`, then tell me to run /mcp and sign in to post0. After I sign in, call listPost0Channels and show me my channels.`,
    prompts: [
      'Post every video in ./exports to my TikTok and YouTube, one a day at 9 am starting tomorrow.',
      'Upload ./slides/*.png as an Instagram carousel draft, in file name order.',
      ...sharedPrompts.slice(0, 2),
    ],
    troubleshooting: [
      {
        problem: '/mcp shows post0 as failed',
        fix: 'Run `claude mcp remove post0`, add it again with the command above, then sign in from /mcp.',
      },
      {
        problem: 'Local files do not upload',
        fix: 'Claude Code uses createPost0UploadUrl to get a temporary upload link. Make sure it can run curl, or allow the upload when asked.',
      },
      signInTrouble,
    ],
    faq: [
      {
        question: 'Can I use an API key instead of signing in?',
        answer:
          'Yes. The same URL accepts your Post0 workspace API key as a Bearer token, which suits scheduled jobs. Add it as an Authorization header when you add the server.',
      },
      {
        question: 'Can Claude Code post files from my computer?',
        answer:
          'Yes. It asks Post0 for a temporary upload link, uploads the file, and attaches it to the post. Links expire after 3 hours.',
      },
    ],
  },
  {
    slug: 'codex',
    name: 'Codex',
    client: 'Codex',
    title: 'Codex Social Media MCP: Post to TikTok, Instagram and YouTube',
    description:
      'Connect the Post0 MCP server to OpenAI Codex to post and schedule images and videos to TikTok, Instagram, YouTube and more, including automated runs.',
    answer:
      'In the Codex app, add Post0 under Settings, MCP servers. In the Codex CLI, add two lines to your config and run codex mcp login post0. Codex can then upload files and post or schedule them to your Post0 channels. Use a workspace API key instead of signing in for unattended automations.',
    steps: [
      'In the Codex app, open Settings, then MCP servers, and select Add server.',
      'Name it Post0, choose Streamable HTTP, paste the MCP server URL above and save.',
      'Select Restart, then Authenticate next to Post0, and select Authorize on the Post0 page.',
      'Using the Codex CLI instead? Add the lines below to `~/.codex/config.toml`.',
      'Run `codex mcp login post0` and sign in to Post0 in the browser.',
    ],
    codeLabel: 'config.toml',
    code: `[mcp_servers.post0]\nurl = "${POST0_MCP_URL}"`,
    agentPrompt: `Add this to ~/.codex/config.toml:\n\n[mcp_servers.post0]\nurl = "${POST0_MCP_URL}"\n\nThen tell me to run \`codex mcp login post0\`. After I sign in, call listPost0Channels and show me my channels.`,
    prompts: [
      'Every morning, take the newest image set in ./slideshows and send it to my TikTok inbox as a draft.',
      'Schedule ./video.mp4 to YouTube Shorts and Instagram Reels for Friday 5 pm.',
      ...sharedPrompts.slice(0, 1),
    ],
    troubleshooting: [
      {
        problem: 'Codex says a channel is not found',
        fix: 'Codex signed in to a different Post0 workspace. Run `codex mcp logout post0`, then log in again and pick the right workspace, or use that workspace’s API key.',
      },
      {
        problem: 'Unattended runs ask you to sign in again',
        fix: 'Sign-in tokens refresh on their own, but unattended runs are more reliable with an API key. Put it in an environment variable such as POST0_API_KEY and add `bearer_token_env_var = "POST0_API_KEY"` under [mcp_servers.post0].',
      },
      mediaTrouble,
    ],
    faq: [
      {
        question: 'Can Codex run a posting routine on a schedule?',
        answer:
          'Yes. Codex automations can call Post0 on a schedule, for example to send a slideshow to your TikTok inbox every morning for you to finish and publish.',
      },
      {
        question: 'Where do I find my Post0 API key?',
        answer:
          'In the Post0 app, under Settings. Keep it secret; it can post to every channel in that workspace.',
      },
    ],
  },
  {
    slug: 'cursor',
    name: 'Cursor',
    client: 'Cursor',
    title: 'Cursor Social Media MCP: Post from Your Editor with Post0',
    description:
      'Add the Post0 MCP server to Cursor to post release videos and screenshots to TikTok, Instagram, YouTube, LinkedIn and X without leaving your editor.',
    answer:
      'Add the Post0 server to your Cursor mcp.json, connect it in Cursor Settings, and the agent can post or schedule images and videos from your project to your channels, such as a launch clip or a changelog screenshot.',
    steps: [
      'Add the server below to `~/.cursor/mcp.json` (or `.cursor/mcp.json` in a project).',
      'Open Cursor Settings, then MCP, and choose Connect next to post0 to sign in.',
    ],
    codeLabel: 'mcp.json',
    code: JSON.stringify(
      { mcpServers: { post0: { url: POST0_MCP_URL } } },
      null,
      2
    ),
    agentPrompt: `Add a server named post0 with url ${POST0_MCP_URL} to ~/.cursor/mcp.json, keeping any servers already there. Then tell me to open Cursor Settings, MCP, and choose Connect next to post0.`,
    prompts: [
      'Post ./demo.mp4 to LinkedIn and X with a short changelog caption, scheduled for 10 am tomorrow.',
      'Draft an Instagram carousel from the screenshots in ./marketing.',
      ...sharedPrompts.slice(0, 1),
    ],
    troubleshooting: [
      {
        problem: 'post0 shows a red dot in Cursor Settings',
        fix: 'Check the JSON is valid, then choose Connect again and finish the Post0 sign-in in the browser.',
      },
      signInTrouble,
    ],
    faq: [
      {
        question: 'Does the Post0 MCP server need an API key in Cursor?',
        answer:
          'No. Cursor registers itself and you sign in with your Post0 account. An API key in an Authorization header also works if you prefer.',
      },
    ],
  },
];

export const findPost0Assistant = (slug: string) =>
  POST0_ASSISTANTS.find((item) => item.slug === slug);

export const POST0_MCP_TOOLS: { name: string; description: string }[] = [
  {
    name: 'getPost0Profile',
    description: 'Shows which Post0 workspace the connection belongs to.',
  },
  {
    name: 'listPost0Channels',
    description:
      'Lists your connected channels, such as TikTok, Instagram, YouTube, Facebook, Threads, LinkedIn, X and Pinterest where enabled.',
  },
  {
    name: 'inspectPost0Channel',
    description:
      'Reads one channel’s posting rules and settings, so the assistant fills them in correctly.',
  },
  {
    name: 'createPost0VideoPost',
    description:
      'Creates a draft, a scheduled post or an immediate post with one video on one channel (not Pinterest).',
  },
  {
    name: 'createPost0PhotoPost',
    description:
      'Creates a photo post or carousel of up to 35 images, in order, on one channel. On TikTok, the "UPLOAD" posting method sends the slideshow to your TikTok inbox as a draft instead of publishing it.',
  },
  {
    name: 'createPost0PinterestPin',
    description:
      'Creates an image or video Pin on a Pinterest board, as a draft, scheduled or right away.',
  },
  {
    name: 'listPost0Posts',
    description:
      'Lists your posts from a date range (the last 30 days by default), so the assistant can find one to check.',
  },
  {
    name: 'getPost0PostInsights',
    description:
      'Reads a published post’s live numbers from its platform: views, likes, comments, shares and saves, plus watch time and 3-second hold rate for Instagram Reels, retention for YouTube and video stats for Pinterest.',
  },
  {
    name: 'createPost0TextPost',
    description:
      'Posts text with no image or video to LinkedIn, X, Threads or Facebook, as a draft, scheduled or right away.',
  },
  {
    name: 'updatePost0Post',
    description:
      'Changes the caption of a draft or scheduled post, or moves it to another time.',
  },
  {
    name: 'deletePost0Post',
    description:
      'Deletes a draft, scheduled or published post from Post0. A scheduled post is then never published; a published one stays live on its platform.',
  },
  {
    name: 'createPost0UploadUrl',
    description:
      'Gives the assistant a temporary upload link for a file on your computer, so tools like Codex and Claude Code can post local images and videos. The link expires after 3 hours.',
  },
  {
    name: 'listPost0Inspiration',
    description:
      'Reads the Instagram, TikTok and YouTube links you saved in Inspiration, with your notes, so the assistant can suggest video ideas from them.',
  },
  {
    name: 'savePost0Inspiration',
    description: 'Saves a video link to Inspiration, with a note and channels.',
  },
  {
    name: 'updatePost0Inspiration',
    description:
      'Changes the note or channels of a saved link, or marks it as used.',
  },
];

// The SEO tools of the public URL, which /mcp lists only while every workspace
// has them. Held to the server's by post0-mcp-tools.seo.spec.ts
export const POST0_MCP_SEO_TOOLS: { name: string; description: string }[] = [
  {
    name: 'checkPost0AiSearch',
    description:
      'Asks ChatGPT, Gemini and Google AI Overviews the questions a buyer would ask, to see whether they recommend your brand and who they name instead. Uses SEO credits.',
  },
  {
    name: 'getPost0AiSearchCheck',
    description:
      'Reads the result of an AI search check, with how often the answers name your brand, who else they recommend, their sources and a to-do list. Free.',
  },
  {
    name: 'getPost0SeoScore',
    description:
      'Shows how your brand is doing in AI search and on Google, your latest AI search checks and the SEO credits you have left. Free.',
  },
  {
    name: 'findPost0Keywords',
    description:
      'Finds what people search for on Google about a topic, with searches a month, difficulty and intent. Uses SEO credits.',
  },
  {
    name: 'checkPost0GoogleRank',
    description:
      'Shows where your website ranks on Google for the search terms you give, and which sites are in the top 3. Uses SEO credits.',
  },
  {
    name: 'getPost0SeoLookups',
    description:
      'Reads your past keyword searches and Google rank checks. Free.',
  },
  {
    name: 'checkPost0Site',
    description:
      'Checks whether AI assistants can read a website’s home page, and what to fix. Free, with a daily limit.',
  },
  {
    name: 'auditPost0Site',
    description:
      'Starts a check of a website’s pages for broken links, missing titles and other problems that keep people from finding it. Free, a few times a day.',
  },
  {
    name: 'getPost0SiteAudit',
    description:
      'Reads a check started with auditPost0Site, with a score out of 100 and the biggest problems. Free.',
  },
];
