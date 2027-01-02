---
name: review-results
description: Read how the user's published social posts did and say what to repeat or stop. Use when the user asks which posts worked, how a post is doing, or what to make next.
---

# Review post results

Needs the Post0 connector. If its tools are missing, ask the user to connect Post0 under Connectors on this plugin's page.

1. Call `listPost0Posts` for the dates the user means, or the last 30 days. Keep to one channel if they named one.
2. Call `getPost0PostInsights` for the published posts. If there are more than 15, take the newest 15 and say so.
3. Compare posts only with others on the same platform, because platforms count views in different ways. Posts under two days old are still growing, and Instagram numbers can lag up to 48 hours, so mark those as early.
4. Answer in this order:
   - the best and the weakest post, with their numbers
   - one thing to repeat, and one thing to change
   - one idea for the next post, built on the best one

Look at what the good posts share, such as the first line, the topic, the length or the time. Call it a guess unless at least five posts show it.

If a number is missing, say that it is missing. Never fill it in. If there are fewer than three published posts, say it is too early to compare, and give the numbers only.
