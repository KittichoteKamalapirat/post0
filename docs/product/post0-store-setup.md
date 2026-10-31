# Post0 store setup

## Created on 2026-10-27

| System | Resource |
| --- | --- |
| App Store Connect | Post0, Apple app ID `6827444886`, bundle `com.kittishane.post0` |
| App Store Connect subscription group | Post0 Pro, group ID `22518210`; English (U.S.) display name `Post0 Pro`; all three plans at level 1 |
| RevenueCat | Post0 dashboard project `7d609120` (API v2 project ID `proj7d609120`), iOS app `app31196872ca` |
| RevenueCat entitlement | `pro` (`entl1de99a8914`) |
| RevenueCat current offering | `default` (`ofrng8b21f08961`) |
| RevenueCat products | `post0_pro_weekly`, `post0_pro_monthly`, `post0_pro_yearly` |
| Offering packages | `$rc_weekly`, `$rc_monthly`, `$rc_annual` |

## App Store subscriptions

Configured 2026-10-27 after the Account Holder accepted the Paid Apps Agreement. All three products are in **Prepare for Submission** and have English (U.S.) purchase copy, availability in 175 countries or regions (including future regions), and Apple-calculated local prices. The annual plan uses **1 Year Upfront**; the separate monthly-with-12-month-commitment option is unset.

| Product ID | Apple ID | US price | Introductory free trial |
| --- | --- | --- | --- |
| `post0_pro_weekly` | `6827451558` | $4.99/week | 3 days |
| `post0_pro_monthly` | `6827450341` | $14.99/month | 1 week |
| `post0_pro_yearly` | `6827451860` | $99.99/year | 1 week |

The introductory offers start 2026-10-27, have no end date, and cover the 175 selected regions. Apple permits only one redeemed introductory offer per customer within the subscription group. The app must continue checking actual StoreKit offer eligibility and displaying local prices.

The public iOS SDK key is configured in the app. The three RevenueCat products are attached to `pro` and mapped to the current offering. A custom native iOS paywall reads available packages and verified introductory-offer eligibility. It lets a creator continue to the first free cross-post without a trial.

## Remaining store setup

1. The owner approved attaching existing App Store Connect API key `4X22XFW6G6` to the Post0 RevenueCat app. RevenueCat saved it and shows **Valid credentials**. Its separate In-App Purchase key also shows **Valid credentials**. RevenueCat now reads all three products from Apple and reports **Missing Metadata** rather than **Could not check**. This confirms the connection works; it does not mean the products are ready for sale.
2. Add a review screenshot to each App Store subscription. The yearly subscription detail currently has an empty **Review Information → Screenshot** field. Complete any other review metadata, then submit the first subscription group with a new app version when ready. No subscription or app was submitted for review in this setup pass.
3. Test eligible and ineligible offers, purchase, restore, and anonymous purchase followed by sign-in with sandbox accounts.
4. The local checkout now has a Post0 batch endpoint, one free-claim record per workspace, server-side RevenueCat subscription checks, and a separate Temporal workflow that checks Pro before dispatch. An active Pro batch does not consume the free batch. iOS sends one idempotent request for up to three destinations and can choose a future publish time. These changes are not deployed; `POST0_ENABLED` remains off. Apply migration `20261027120000_post0_batches`, deploy the updated image, then enable the feature. Until deployed and tested, the iOS paywall is an offer flow, not a secure production Pro gate.
5. On 2026-10-27, a RevenueCat v2 secret key named **Post0 server subscription read** was created with only `customer_information:subscriptions:read`. The key and `POST0_REVENUECAT_PROJECT_ID=proj7d609120`, `POST0_REVENUECAT_ENTITLEMENT_ID=entl1de99a8914`, `POST0_REVENUECAT_ENVIRONMENT=production`, and `POST0_ENABLED=false` are active on Railway's single Postiz service, which runs both backend and orchestrator. Railway deployment `9ac30359-c31e-44eb-b3e9-d137a297111b` became **Active** and **Deployment successful**; `https://post0.ai/` returned HTTP 200. This restarted the previous image; it did not deploy the local Post0 batch code or database migration. The key is not stored in this repository.

RevenueCat dashboard: <https://app.revenuecat.com/projects/7d609120/overview>. App Store Connect: <https://appstoreconnect.apple.com/apps/6827444886/distribution>.
