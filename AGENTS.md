# Project Rules

## Asset Preservation
- **NEVER** modify the asset synchronization logic in `App.tsx` or `AdminMenu.tsx`. 
- The application uses a "Split Asset" strategy in Firestore (`assets` collection) to store `imageUrl`, `videoUrl`, `links`, `appPortfolio`, etc., by `brandId_field`.
- Do **NOT** revert the logic to use simple `BRANDS` constants or older single-document formats.
- Ensure all new brand features include appropriate Firestore sync logic for persistence.

## Navigation & Landing
- **Main Menu Priority**: The application MUST default to the main ecosystem view on landing. 
- The Privacy Policy deep link (`#/pocketopia/privacy-policy`) is for Apple App Store compliance and should only open the modal if the hash is explicitly present on the first load or clicked manually.
- Always clear the URL hash when closing modals to prevent "sticky" deep links.

## Design
- All section thumbnails must be rendered in **Full Color** (no grayscale filters).
- The "Hektic Hub" logo acts as a global reset/home button.
