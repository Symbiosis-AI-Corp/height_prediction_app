const publisher = process.env.ADSENSE_PUBLISHER_ID ?? "";
const slot = process.env.ADSENSE_DISPLAY_SLOT_ID ?? "";

export const adsensePublisher = /^ca-pub-\d{16}$/.test(publisher) ? publisher : undefined;
export const adsenseSlot = /^\d+$/.test(slot) ? slot : undefined;
