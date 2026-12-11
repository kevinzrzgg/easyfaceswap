// Every word the site's own code writes for a visitor, by key. Pages pass uiStringsFor(language) to
// client tools; a client component never imports lib/site-config. Approved copy lives in content/*.json.
const en = {
  // chrome
  skipToContent: "Skip to content",
  siteMenu: "Site menu",
  menuOpen: "Open the menu",
  menuText: "Menu",
  footerMenu: "Footer",
  footerPitch: "Swap faces in photos, free and without an account. Photos are processed on your own device.",
  footerRights: `© ${new Date().getFullYear()} Easyfaceswap`,
  signIn: "Sign in", signInSoon: "Sign-in is not connected yet", signOut: "Sign out", managePlan: "Manage plan",
  upgrade: "Upgrade", account: "Account", planLine: "Plan: {plan}", freePlan: "Free",
  brand: "Easyfaceswap",
  // slots
  toolLabel: "Face swap",
  slotOriginalTitle: "Photo with the face to replace",
  slotOriginalPick: "Faces found in the photo",
  slotFaceTitle: "Photo of the new face",
  slotFacePick: "Faces found in the portrait",
  slotGroupTitle: "Group photo",
  slotGroupPick: "Faces found in the group photo",
  slotPortraitsTitle: "Portraits to put in",
  slotHint: "Drop a photo here, or choose one. JPG, PNG or WebP, up to 25 MB.",
  slotChoose: "Choose photo",
  slotChange: "Change photo",
  slotReading: "Reading the photo…",
  slotReadingName: "Reading {name}…",
  stageModel: "Loading face detection ({mb} MB)…",
  slotNoFace: "No face found.",
  errNoFaceOriginal: "Use a photo where a face is large enough to see the eyes and mouth.",
  errNoFaceFace: "Use a portrait where the face is large enough to see the eyes and mouth.",
  errNoFaceGroup: "Use a photo where at least one face is large enough to see the eyes and mouth.",
  errType: "This file is not a JPG, PNG or WebP picture.",
  errTooLarge: "This photo is over {limit}. Use a smaller copy.",
  errRead: "This picture could not be opened. Try another file.",
  errModel: "Face detection could not load. Check the connection and try again.",
  slotFaceCount: "{n} face | {n} faces",
  slotAddFace: "Add a portrait",
  faceInPhoto: "Face to use",
  remove: "Remove",
  pickedFace: "Face {n}",
  facesPerRun: "Faces to replace in one run",
  facesOne: "One face",
  facesMany: "Up to 5 faces (Pro)",
  pairLine: "{a} takes {b}",
  pickHint: "Face 1 is selected. Tap another numbered face to replace it instead, or add a second portrait for more faces.",
  manyFaces: "This photo holds {n} faces. The ring shows the one being replaced; tap another to change it.",
  proManyTitle: "Several faces in one run is a Pro option.",
  proMany: "On the free plan, swap one face per run.",
  proLine: "See plans",
  limitTitle: "{n} free swaps used this month.",
  limitLine: "The monthly allowance renews on the first of the next month.",
  progressLabel: "{stage}",
  stageDetect: "Finding faces",
  stageBlend: "Blending the new face",
  stageDone: "Saving the result",
  // primary
  btnAddOriginal: "Add the photo to change",
  btnAddFace: "Add the new face",
  btnAddGroup: "Add the group photo",
  btnPickFace: "Pick the face to replace",
  btnAddPortrait: "Add a portrait for it",
  btnLimit: "Monthly allowance reached",
  btnOneAtATime: "One face per run on Free",
  upgradeTitle: "Pro does more of this",
  upgradeSoon: "Coming soon",
  upgradeReasonUsage: "Free includes 30 swaps a month. Pro includes 300.",
  upgradeReasonFaces: "Free swaps 1 face per run. Pro swaps 5.",
  upgradeReasonBatch: "Free takes 1 photo per run. Pro takes 10.",
  upgradeReasonExport: "Free exports at 1024 px. Pro exports at 2048 px.",
  upgradeUsageTitle: "Free monthly limit reached",
  upgradeUsageLine: "Free includes {free} swaps a month. Pro includes {pro}.",
  upgradeFacesTitle: "Free swaps {free} face per run",
  upgradeFacesLine: "This run asks for more than {free} face. Pro swaps {pro}.",
  upgradeBatchTitle: "Free takes {free} photo per run",
  upgradeBatchLine: "This run has more than {free} photo. Pro takes {pro}.",
  upgradeExportTitle: "Free exports at {free} px",
  upgradeExportLine: "Pro exports at {pro} px. Paid plans are coming soon.",
  upgradeCta: "Get Pro — $1 first month, then $9/month",
  upgradeRefund: "Cancel before the next charge. A swap that looks wrong is refunded.",
  btnSwap: "Swap faces",
  btnCancel: "Cancel",
  errGone: "The result is no longer in memory.",
  errGeneric: "The swap could not be finished.",
  retry: "Try again",
  freeLine: "Free, up to 30 swaps a month, no sign-up. Nothing leaves your device.",
  weekResults: "{n} swaps finished on this site in the last 7 days.",
  loadSample: "Try it with sample photos",
  sampleNote: "Sample photos are on this site: a group photo and a portrait.",
  // result
  after: "Swapped photo", before: "Original photo", compare: "Compare",
  download: "Download result", btnAgain: "Swap another photo",
  resultLine: "PNG, {w} × {h} px, with a small Easyfaceswap mark in the corner.",
  stepsLabel: "Steps",
};

const pageEn = {
  pricingPlans: "Plans",
  pricingStartFree: "Start swapping free",
  pricingNotOnSale: "Paid plans are not on sale yet. The free plan is complete on its own; this page will carry the checkout when they open.",
  pricingEntry: "Get Pro — $1 first month, then $9/month. Coming soon.",
  pricingRefund: "Cancel in the billing portal before the next charge. A swap that looks wrong is refunded.",
  pricingWeek: "{n} swaps finished on this site in the last 7 days.",
  faqHeading: "Questions",
  pageContents: "On this page",
  privacyBackTool: "Swap a face now",
  privacyBackNote: "The tool is free and needs no sign-up.",
  contactBackNote: "For anything about a swap that went wrong, the free tool itself is the quickest place to try again.",
  contactFormTitle: "Send a message",
  contactFormNote: "Messages are kept in this site's own database and answered by email. Do not send photos.",
  contactName: "Name",
  contactEmail: "Email for the reply",
  contactMessage: "Message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactSent: "Your message was stored. We reply to the email you gave.",
  contactRateLimited: "Too many messages from this connection. Wait a few minutes and try again.",
  contactInvalid: "Check the email address and write at least ten characters in the message.",
  contactFailed: "The message could not be stored. Try again in a moment.",
  privacyFactPhotos: "Your photos",
  privacyFactPhotosA: "Processed on your device. No photo is uploaded, and none is kept.",
  privacyFactStored: "What is stored",
  privacyFactStoredA: "Contact messages, and for signed-in buyers an email address and subscription record.",
  privacyFactAccount: "Deleting it",
  privacyFactAccountA: "Ask through the contact page; account and message data are removed within 30 days.",
  cookiesFactOwn: "This site's own cookies",
  cookiesFactOwnA: "None for the tool. A swap runs without any cookie or local identifier.",
  cookiesFactSignin: "When you sign in",
  cookiesFactSigninA: "One session cookie keeps you signed in; it goes when you sign out or it expires.",
  cookiesFactControl: "Control",
  cookiesFactControlA: "Your browser can block or delete these cookies; the tool works the same without them.",
  refundFactFree: "Free plan",
  refundFactFreeA: "Nothing is charged, so there is nothing to refund.",
  refundFactPaid: "Paid plans",
  refundFactPaidA: "A subscription can be cancelled any time and runs to the end of the period paid for.",
  refundFactAsk: "First month for $1",
  refundFactAskA: "The first-month offer is a one-time price, not a refundable charge.",
  refundStep1T: "1. Cancel the plan",
  refundStep1: "From your account, which stops the next charge. The plan keeps working until the period you paid for ends.",
  refundStep2T: "2. Ask for a refund",
  refundStep2: "Send the account email and the charge date through the contact page. A charge from the last 14 days that was not used for paid features is refunded.",
  refundStep3T: "3. What happens next",
  refundStep3: "The refund goes back to the card you paid with within 5 to 10 days. The full rule is in the terms below.",
};

export type UiStrings = typeof en & typeof pageEn;


/** The strings for a page language (the site is English; a translation is added as another table). */
export function uiStringsFor(_language?: string): UiStrings {
  return { ...en, ...pageEn };
}

/** The plain string keys that start with a prefix (for a client component's props). */
export function pick(ui: UiStrings, prefix: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(ui)) if (k.startsWith(prefix) && typeof v === "string") out[k] = v;
  return out;
}

/** Pluralise a "{n} one | {n} many" string and fill {name} placeholders. */
export function fill(template: string, vars: Record<string, string | number>): string {
  const n = Number(vars.n);
  const t = template.includes("|") ? template.split("|")[Math.abs(n) === 1 ? 0 : 1] : template;
  return t.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ""));
}
