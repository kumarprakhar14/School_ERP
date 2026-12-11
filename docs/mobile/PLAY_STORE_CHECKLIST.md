# Play Store Listing & Release Readiness Checklist

> **Package ID:** `com.schoolchakra.app` (`mobile/app.json`)  
> **App Name:** SchoolChakra  
> **Version:** `1.0.0` (`android.versionCode: 1` for initial internal release)

---

## 1. Visual & Store Graphic Assets

| Asset | Google Play Requirement | Current Repo Status | Action Needed |
|---|---|---|---|
| **App Icon (Hi-res)** | `512 x 512` px, 32-bit PNG, max `1024 KB` | `mobile/assets/images/App_logo_light.png` is `500 x 500` px | Export crisp `512 x 512` PNG for Play Console **AND** `1024 x 1024` adaptive/launcher PNG for `app.json` (recommended to avoid launcher upscaling) |
| **Feature Graphic** | `1024 x 500` px, JPEG or 24-bit PNG (no alpha) | Not created yet | Design Play Store banner showcasing SchoolChakra brand + dashboard overview |
| **Phone Screenshots** | Min 2 (recommended 4–8), 16:9 or 9:16, min `320 px` max `3840 px` | Only Phase 1 Chrome Web mock captures exist | Capture real Android screenshots (`Login`, `AdminDashboard`, `Attendance`, `Fees` + `UpiPaymentModal`, `Reports`, `UserGuide`) against staging |
| **7-inch / 10-inch Tablet Screenshots** *(optional)* | Min 1 if targeting tablets | N/A | Capture if tablet support is advertised |

---

## 2. Store Listing Copy & Metadata

- **Short description** *(<= 80 chars)*:  
  `Multi-tenant School ERP for attendance, fees, timetables, and reports.`
- **Full description** *(<= 4,000 chars)*:  
  Highlight School Admin, Teacher, Accounts, and Student/Parent portals: daily attendance workflows, subject/period timetables, assignments, UPI fee payments with printable A4 invoices/receipts, reports, and built-in User Guide.
- **App Category:** Education
- **Contact Email / Website / Privacy Policy URL:** Required public HTTPS URLs hosted on schoolchakra.com (or tenant portal domain).

---

## 3. Permissions & Data Safety Verification

Confirmed in `mobile/app.json`:
- **Removed unused sensitive permission:** `android.permission.RECORD_AUDIO` is explicitly disabled via `expo-image-picker` (`microphonePermission: false`, `cameraPermission: false`) and `android.blockedPermissions`.
- **Android 11+ UPI Intent Visibility:** `mobile/plugins/withUpiQueries.js` injects `<queries>` for `upi://` so `Linking.canOpenURL('upi://...')` works cleanly on Android 11+ without `QUERY_ALL_PACKAGES`.
- **Data Safety declarations to complete in Play Console:**
  - Account credentials (`erpId`, JWT access/refresh tokens stored encrypted in Android Keystore via `expo-secure-store`)
  - User profile details (`name`, `contactDetails`, optional profile photo)
  - User-uploaded attachments (optional bug screenshots, assignment files, UPI payment screenshots)
  - Encryption in transit: **HTTPS only** in staging/production builds (`EXPO_PUBLIC_API_URL` configured via EAS Environment Variables; never cleartext HTTP in Play builds).

---

## 4. App Access (Play Review Demo Account)

Google Play reviewers require non-expiring demo credentials if login gates all app screens:
- Provide a dedicated **non-expiring demo school** + test credentials (Student / Teacher / Admin) in Play Console **App access** instructions.
- Confirm login instructions state ERP ID + Password and point reviewers to the public **User Guide** link on `/login`.

---

## 5. Signing Keystore & EAS Internal Testing Submission Checklist

1. **Authenticate EAS CLI (run outside sandbox by user):**
   ```bash
   cd mobile
   npx eas login
   npx eas init
   ```
2. **Set EAS Environment Variables (never commit `.env`):**
   ```bash
   npx eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://<staging-api>/api
   npx eas env:create --environment production --name EXPO_PUBLIC_API_URL --value https://<prod-api>/api
   ```
3. **Android Keystore & Play App Signing:**
   - Let EAS manage or upload a **private Upload Key** (`.jks`, NEVER committed — `.gitignore` blocks `*.jks`).
   - Enable **Google Play App Signing** in Play Console.
4. **Push Notifications (once BCR-001 ships on `main`):**
   - Register `com.schoolchakra.app` in Firebase Console and enable **FCM API (V1)**.
   - Upload FCM V1 Service Account JSON via `npx eas credentials` (Android -> Push Notifications).
5. **Build & Submit to Play Store Internal Track:**
   ```bash
   npm --workspace=@schoolchakra/mobile run eas:build:internal
   npm --workspace=@schoolchakra/mobile run eas:submit:internal
   ```
   *(Attach Google Play Service Account JSON via EAS Submit prompt / EAS secrets; keep untracked.)*
