# Publish KompleteFlow to TestFlight and the App Store

This guide covers the iOS release path for KompleteFlow. The primary flow uses the committed native iOS workspace at `mobile/ios/KompleteFlow.xcworkspace` and uploads through Xcode/App Store Connect. The repo also includes `mobile/eas.json` for Expo credentials and cloud build support required by push notifications.

## 1. Preflight

1. Confirm Apple access.
   - Join the Apple Developer Program.
   - Sign in to the [Apple Developer account](https://developer.apple.com/account/) for the team that will own the app.
   - Sign in to [App Store Connect](https://appstoreconnect.apple.com/).
   - Make sure the Account Holder has accepted any pending agreements in App Store Connect.
   - Registering the App ID requires `Account Holder` or `Admin`.
   - Use an account with `Account Holder`, `Admin`, `App Manager`, or `Developer` access for build upload. App Store review submission needs `Account Holder`, `Admin`, or `App Manager`.

2. Register the explicit App ID in Apple Developer before creating the App Store Connect app record.
   - Go to [Apple Developer](https://developer.apple.com/account/) > `Certificates, Identifiers & Profiles` > `Identifiers`.
   - Click `+`.
   - Select `App IDs`, then click `Continue`.
   - Confirm the type is `App`, then click `Continue`.
   - On `Register an App ID`, enter:
     - Description: `KompleteFlow`
     - Bundle ID: `Explicit`
     - Bundle ID value: `com.monkeyt3ch.kompleteflow`
   - The App ID prefix is the selected Apple Developer team ID. Do not type the prefix into the Bundle ID field.
   - Leave capabilities unchecked for the current app unless the repo adds a matching Xcode entitlement. Camera, photo library, localization, HTTPS, and custom URL scheme support do not require App ID capabilities here.
   - Click `Continue`, review the values, then click `Register`.

3. Create the App Store Connect app record before uploading the first build.
   - Go to `Apps` > `+` > `New App`.
   - Platform: `iOS`.
   - Name: `KompleteFlow`.
   - Primary language: choose the release language, usually `English (U.S.)`.
   - Bundle ID: `com.monkeyt3ch.kompleteflow`.
   - SKU: use a stable internal value such as `com.monkeyt3ch.kompleteflow`.
   - User access: choose the team visibility you want, usually `Full Access`.
   - If `com.monkeyt3ch.kompleteflow` does not appear in the Bundle ID dropdown, finish App ID registration first, then refresh App Store Connect.

4. Prepare app payment and pricing.
   - Decide the monetization model before filling App Store metadata. The current app has no StoreKit, IAP, Apple Pay, or external-purchase implementation.

   - Option A: Free iOS app plus Clerk Billing for B2B company subscriptions. This is the recommended KompleteFlow model.
     - Use this when businesses pay for company or organization access outside the iOS app, and iOS users only sign in to an existing workspace.
     - This can avoid Apple In-App Purchase only when the subscription is sold directly to organizations or groups for their employees, or when the iOS app is a free companion to a paid web-based tool.
     - From the App Store Connect home page, click `Apps`, select `KompleteFlow`, then use the app record sidebar. Set `Pricing and Availability` to `Free`, then select the countries or regions where the app should be available.
     - Keep the iOS binary limited to sign-in and workspace access. Do not add Clerk checkout, pricing tables, upgrade buttons, or external purchase calls to action inside the iOS app unless the release intentionally uses Apple's current external-purchase-link rules for the target storefronts.
     - Add App Review notes that KompleteFlow is a business workspace app and paid company subscriptions are purchased outside the iOS app by business account owners.
     - Current native entitlement state: `mobile/ios/KompleteFlow/KompleteFlow.entitlements` exists and is referenced by Xcode, but its plist is empty. That is correct for the no-in-app-checkout B2B release path.
     - The project does not currently have `com.apple.developer.storekit.external-purchase`, `com.apple.developer.storekit.external-purchase-link`, `com.apple.developer.storekit.external-link.account`, `SKExternalPurchase`, `SKExternalPurchaseLink`, or `SKExternalLinkAccount` configured. Do not add these unless Apple grants the entitlement and the app intentionally implements the matching StoreKit external-purchase flow.
     - Clerk Billing is still Beta. Pin Clerk SDK versions before implementing and expect API changes.
     - Use B2B organization plans for company subscriptions and entitlement checks.
     - Clerk supports organization plan seat limits, but Clerk's own changelog says exact per-seat checkout pricing is still a future seat-based billing feature. For `$N / user` pricing today, use fixed seat tiers or custom contracts until Clerk ships true per-seat billing.
     - This repo currently uses `@clerk/clerk-expo` `^2.19.31`; Clerk's seat-limit docs require `@clerk/expo` `v3.1.6` or higher for Expo. Confirm the migration path before implementing seat-limit enforcement in the mobile app.
     - Use a separate production Stripe account. Clerk uses Stripe for payment processing, but Clerk Billing is not Stripe Billing and plans/subscriptions do not sync to Stripe Billing.
     - Clerk is not the merchant of record, currently supports USD only, does not currently support tax/VAT handling, and does not support refunds inside Clerk Billing. Handle tax, VAT, refunds, invoicing, and accounting outside Clerk as needed.

   - Option B: Charge about `$1` to download the iOS app from the App Store.
     - Use this only when the App Store purchase itself is the product entry fee. It charges the customer's Apple Account before install.
     - This does not require StoreKit code, In-App Purchase products, or additional entitlements in this repo.
     - The Account Holder must accept the Paid Apps Agreement, then banking and tax information must be completed in App Store Connect before Apple can sell the app.
     - Money flow: Apple charges the customer, deducts applicable taxes and Apple's commission, then pays the remaining proceeds to the primary bank account configured for the legal entity in App Store Connect.
     - Apple does not send each `$1` sale immediately. Proceeds are consolidated by fiscal month and paid by direct deposit or electronic funds transfer when payment requirements are met.
     - Payments are sent to one primary bank account only. Split payouts to multiple banks are not supported.
     - Apple says payments are made within 45 days after the last day of the fiscal month in which the transaction completed, assuming the Paid Apps Agreement, banking, tax, invoicing, and minimum payment threshold requirements are satisfied.
     - To set up the bank account from the App Store Connect home page:
       - Click `Business`.
       - Accept the latest `Paid Apps Agreement` if it is not already active.
       - On the `Agreements` tab, find `Bank Accounts`, then click `Add Bank Account`.
       - Select the bank country or region.
       - Enter bank details, bank account currency, account type, account number or IBAN if applicable, and account holder details.
       - Enter the account holder information exactly as it appears on the bank account.
       - Complete the required tax forms under the paid agreement. Apple will not process paid-contract banking information until required tax forms are submitted.
       - If an `Admin` or `Finance` user adds or changes bank information, the Account Holder may need to approve the change before Apple processes it.
     - After setup, use the `Payments and Financial Reports` tile to view estimated proceeds, paid amounts, applied exchange rates, payment dates, transaction IDs, and returned-payment alerts.
     - For a New Zealand-based individual or business, do not submit a `U.S. Form W-9` unless you are actually a U.S. taxpayer. Apple requires every developer to submit a U.S. tax form, but non-U.S.-based developers are usually routed to `W-8BEN`, `W-8BEN-E`, or `W-8ECI`.
     - If App Store Connect shows only `U.S. Form W-9`, go back to `Business` > `Agreements` > `Tax Forms`. If there is a `+` next to `Tax Forms`, click it, choose `Paid Apps`, and add the appropriate W-8 form. If the W-8 form is not available, contact Apple Developer Support before submitting; Apple says the forms shown depend on where the developer account is based, and some tax forms cannot be changed in App Store Connect after submission.
     - From the App Store Connect home page, click `Apps`, select `KompleteFlow`, then use the app record sidebar. Open `Pricing and Availability`, add pricing, choose the base country or region, and choose the closest App Store price point such as `USD 0.99` or `USD 1.00` if available for the selected storefront.
     - Apple generates comparable prices across other storefronts unless you manually override individual countries or regions.
     - This does not create business seat billing. Every purchase belongs to the Apple Account that downloaded the app, not to a KompleteFlow company, workspace, or Clerk organization.
     - Refunds, purchase history, taxes, family/organization purchase behavior, and Apple commission are handled by Apple rather than Clerk or the backend.
     - If company subscriptions still exist outside iOS, keep the in-app experience clear: the paid download only grants app access, while company workspace entitlements are still controlled by the business subscription.
     - Update screenshots, description, and review notes so App Review understands why the app is paid and what the user gets after paying.

   - Option C: Free iOS app plus a `$1` in-app unlock, upgrade, or subscription.
     - Use this when the iOS app unlocks digital features, premium functionality, a full version, or user-level access from inside the app.
     - This must use Apple In-App Purchase. Do not use Clerk Billing, Stripe, license keys, QR codes, manual activation, or external checkout as a replacement for IAP for consumer, single-user, or family purchases.
     - Choose the IAP type deliberately:
       - `Non-Consumable` for a one-time lifetime unlock.
       - `Auto-Renewable Subscription` for recurring access.
       - `Non-Renewing Subscription` only when the app manages expiry and renewal itself.
       - Avoid `Consumable` for account access because consumables are depleted and purchased repeatedly.
     - From the App Store Connect home page, click `Apps`, select `KompleteFlow`, then use the app record sidebar. App Store Connect setup requires creating the IAP product under `In-App Purchases`, assigning a stable product ID, adding localized display metadata, setting availability, setting the price, and submitting the IAP for review.
     - Code setup requires StoreKit purchase UI, product loading, purchase handling, transaction finishing, restore purchases, error/cancel states, and sandbox/TestFlight testing.
     - Backend setup should verify Apple transactions or App Store Server API data before granting server-side entitlements. Do not trust only a client-side flag.
     - The app must let users restore purchases on new devices and after reinstalling.
     - App Review notes must include a test account and clear instructions for finding and testing the IAP flow.
     - This repo does not currently implement any of this StoreKit/IAP flow, so do not choose this option without a separate implementation task.

   - Practical decision for this release:
     - Choose Option A for normal KompleteFlow B2B launch.
     - Choose Option B only if the product strategy intentionally adds a low-friction paid download.
     - Choose Option C only if the app will sell user-level digital access inside iOS.

5. Confirm the repo release identity.
   - `mobile/app.json` uses:
     - App name: `KompleteFlow`
     - iOS bundle identifier: `com.monkeyt3ch.kompleteflow`
     - User-facing version: the current `expo.version` value in `mobile/app.json`
   - `mobile/ios/KompleteFlow.xcodeproj/project.pbxproj` currently targets iPhone only with `TARGETED_DEVICE_FAMILY = 1`. Keep screenshots and App Store metadata iPhone-focused unless this changes.

6. Prepare production services.
   - `mobile/.env.prod` must contain the production Clerk publishable key:

     ```bash
     EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=...
     ```

   - Production endpoints are selected by `scripts/mobile-env.sh`:
     - API: `https://backend.kompleteflow.work`
     - WebSocket: `wss://backend.kompleteflow.work`
     - Share app: `https://share.kompleteflow.work`

7. Prepare App Store metadata before review.
   - Privacy policy URL. Apple requires this for iOS apps.
   - Support URL.
   - App description, keywords, category, age rating, and pricing/availability.
   - iPhone screenshots. If the same UI works across iPhone sizes, upload the highest-resolution required screenshots and let App Store Connect scale down.
   - App Review contact information.
   - Demo account credentials for reviewers if login is required.
   - Notes for reviewers that explain how to test the core flow.
   - Export compliance answer for encryption. The app uses HTTPS/TLS, so answer Apple's encryption questions accurately for the current build.

8. Confirm local toolchain.
   - Apple requires current uploads to use the iOS/iPadOS 26 SDK or later as of April 28, 2026.
   - Check locally:

     ```bash
     xcodebuild -version
     xcodebuild -showsdks
     ```

   - Use Xcode 26 or newer for App Store uploads.

## 2. Prepare the Release Build

1. Install dependencies and run release checks.

   ```bash
   cd /Users/shibang/Code/MonkeyT3ch/KompleteFlow/mobile
   bun install
   bun run typecheck
   bun run lint
   bun run test
   ```

2. Regenerate native iOS files and install pods.

   The repo's local device script already runs Expo prebuild and `pod install`. For App Store archiving, run the sync part explicitly:

   ```bash
   cd /Users/shibang/Code/MonkeyT3ch/KompleteFlow/mobile
   bunx expo prebuild --platform ios --bun
   cd ios
   pod install
   ```

3. Make Xcode GUI archives use production Expo public values.

   Xcode reads `mobile/ios/.xcode.env` and the ignored `mobile/ios/.xcode.env.local` during the React Native bundle phase. The tracked `.xcode.env` only sets `NODE_BINARY`; put local production values in `.xcode.env.local` before archiving:

   ```bash
   export NODE_BINARY=/opt/homebrew/bin/node
   export EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=...
   export EXPO_PUBLIC_KOMPLETEFLOW_API_BASE_URL=https://backend.kompleteflow.work
   export EXPO_PUBLIC_KOMPLETEFLOW_WS_BASE_URL=wss://backend.kompleteflow.work
   export EXPO_PUBLIC_KOMPLETEFLOW_SHARE_BASE_URL=https://share.kompleteflow.work
   export KOMPLETEFLOW_MOBILE_ENV=prod
   ```

   Do not commit `.xcode.env.local`. It is ignored by `mobile/ios/.gitignore`.

4. Increment versions before each upload.
   Use the helper script from the repo root:

   ```bash
   scripts/set-ios-version.sh 1.0.1
   ```

   The script increments the current iOS build number automatically. Pass an explicit build number only when you need to pin it, for example `scripts/set-ios-version.sh 1.0.1 12`.

   - Increment `CURRENT_PROJECT_VERSION` / `CFBundleVersion` for every uploaded build. App Store Connect rejects duplicate build numbers for the same version.
   - Increment the user-facing version (`MARKETING_VERSION` / `CFBundleShortVersionString`, and `expo.version` in `mobile/app.json`) when preparing a new App Store version.
   - Keep Xcode project values and `mobile/app.json` aligned before archiving.

## 3. Archive and Upload with Xcode

1. Open the workspace, not the project:

   ```bash
   open /Users/shibang/Code/MonkeyT3ch/KompleteFlow/mobile/ios/KompleteFlow.xcworkspace
   ```

2. In Xcode:
   - Select scheme `KompleteFlow`.
   - Select a generic iOS device destination, such as `Any iOS Device`.
   - Open the `KompleteFlow` target > `Signing & Capabilities`.
   - Enable `Automatically manage signing`.
   - Select the Apple Developer team that owns `com.monkeyt3ch.kompleteflow`.

3. Build the archive:
   - Choose `Product` > `Archive`.
   - When Organizer opens, select the archive.
   - Click `Validate App` first. Fix any validation errors before uploading.

4. Upload the archive:
   - In Organizer, click `Distribute App`.
   - Select `TestFlight & App Store`.
   - Keep symbol upload enabled so Apple can symbolicate crash logs.
   - Keep automatic signing unless there is a specific certificate/profile reason not to.
   - Upload to App Store Connect.

5. Wait for processing.
   - App Store Connect creates or updates the beta build after upload.
   - Processing can take several minutes. Apple emails when processing is complete.
   - In App Store Connect, go to the app > `TestFlight` > `Builds` and confirm the build appears.

## 4. TestFlight Testing

1. Complete TestFlight test information.
   - Open the app in App Store Connect.
   - Go to `TestFlight` > `Test Information`.
   - Fill in beta app description, what to test, feedback email, and any reviewer notes needed for beta review.

2. Answer build compliance questions.
   - If the build shows `Missing Compliance`, open the build and answer export compliance questions.
   - Do this before adding the build to tester groups.

3. Add internal testers first.
   - Go to `TestFlight` > `Internal Testing`.
   - Create or select an internal group.
   - Add App Store Connect users as testers.
   - Add the processed build to the group.
   - Internal testing is available without Beta App Review.

4. Test the production flow.
   - Install the build from the TestFlight app.
   - Sign in with a real or reviewer-style account.
   - Verify workspace loading, project boards, item detail, attachments/photo permissions, sharing links, reports, and notification settings against production services.
   - Check crashes and tester feedback in App Store Connect.

5. Add external testers after internal testing is stable.
   - Go to `TestFlight` > `External Testing`.
   - Create a group.
   - Add emails or create a public link.
   - Add the build to the group.
   - The first external build may go through Beta App Review. Later builds may not require full review.
   - TestFlight builds expire after 90 days.

## 5. Submit to App Store Review

1. Complete the App Store version page.
   - Open the app in App Store Connect.
   - Go to the `App Store` tab.
   - Select the iOS version, for example `1.0.0`.
   - Fill required metadata, screenshots, app category, age rating, pricing, availability, app privacy, and review information.

2. Select the reviewed build.
   - In the version page, scroll to `Build`.
   - Click `+` and choose the uploaded build.
   - If the build has `Missing Compliance`, answer the compliance questions first.
   - Save the version page.

3. Set the release option.
   - For the first release, use manual release by default. This lets you control when the app goes live after approval.
   - Use automatic or scheduled release only when the launch timing is already decided.

4. Submit for review.
   - Click `Add for Review`.
   - Choose a new draft submission unless you are intentionally adding to an existing draft.
   - Open the draft submission.
   - Click `Submit for Review`.
   - The app status changes to `Waiting for Review`, then `In Review` when Apple starts review.

5. Watch App Review messages.
   - Monitor App Store Connect > `App Review`.
   - Reply with clarifications or upload a fixed build if Apple reports issues.
   - If rejected for a build problem, increment the build number, archive again, upload again, select the new build, and resubmit.

## 6. Update Release Flow

For each new TestFlight or App Store build:

1. Merge and test the release branch.
2. Update the build number.
3. Update the user-facing version only when shipping a new App Store version.
4. Run:

   ```bash
   cd /Users/shibang/Code/MonkeyT3ch/KompleteFlow/mobile
   bun run typecheck
   bun run lint
   bun run test
   ```

5. Archive and upload through Xcode.
6. Test internally in TestFlight.
7. Add external testers or submit the build to App Review.

## 7. EAS Credentials and Optional Submit Flow

This repo has `mobile/eas.json` so Expo can manage credentials and run cloud builds. The primary iOS release path remains Xcode/App Store Connect unless the release owner intentionally switches to EAS Build or EAS Submit.

1. Install and sign in to EAS CLI.

   ```bash
   npm install -g eas-cli
   eas login
   ```

2. Confirm the mobile project is linked to the existing Expo project.

   ```bash
   cd /Users/shibang/Code/MonkeyT3ch/KompleteFlow/mobile
   eas project:info
   ```

3. Configure the ignored Android Firebase config for EAS cloud builds.

   Do not commit `mobile/google-services.json`. Keep a local ignored copy for local native builds, and upload the same file as an EAS file environment variable named `GOOGLE_SERVICES_JSON` in each build environment that needs Android push notifications. The default profiles use the `development`, `preview`, and `production` EAS environments.

   ```bash
   eas env:create --environment development --environment preview --environment production --name GOOGLE_SERVICES_JSON --type file --visibility secret --value ./google-services.json --force
   ```

   The Firebase Android app in that file must use package `com.monkeyt3ch.kompleteflow`.

4. Configure iOS credentials.

   ```bash
   eas credentials -p ios
   ```

5. Build and submit.

   ```bash
   eas build --platform ios --profile production
   eas submit --platform ios
   ```

   Or build and submit in one step:

   ```bash
   eas build --platform ios --profile production --auto-submit
   ```

For iOS, EAS Submit uploads to App Store Connect and the build appears in TestFlight after processing. It does not automatically release to the App Store. You still complete metadata, choose the build, and submit for App Review in App Store Connect.

## Official References

- [Apple: Add a new app](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app)
- [Apple: Upload builds](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds)
- [Apple: TestFlight overview](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
- [Apple: Choose a build to submit](https://developer.apple.com/help/app-store-connect/manage-builds/choose-a-build-to-submit)
- [Apple: Submit an app](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app)
- [Apple: Manage app privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy)
- [Apple: Set a price](https://developer.apple.com/help/app-store-connect/manage-app-pricing/set-a-price/)
- [Apple: Enter banking information](https://developer.apple.com/help/app-store-connect/manage-banking-information/enter-banking-information)
- [Apple: Provide tax information](https://developer.apple.com/help/app-store-connect/manage-tax-information/provide-tax-information)
- [Apple: External Purchase](https://developer.apple.com/documentation/storekit/external-purchase)
- [Apple: Overview for configuring In-App Purchases](https://developer.apple.com/help/app-store-connect/configure-in-app-purchase-settings/overview-for-configuring-in-app-purchases)
- [Apple: Create consumable or non-consumable In-App Purchases](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/create-consumable-or-non-consumable-in-app-purchases/)
- [Apple: Set a price for an In-App Purchase](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/set-a-price-for-an-in-app-purchase/)
- [Apple: In-App Purchase types](https://developer.apple.com/help/app-store-connect/reference/in-app-purchases-and-subscriptions/in-app-purchase-types/)
- [Expo: Submit to the Apple App Store](https://docs.expo.dev/submit/ios/)
- [Expo: EAS Submit](https://docs.expo.dev/submit/introduction/)
- [Expo: EAS environment variables](https://docs.expo.dev/eas/environment-variables/manage/)
