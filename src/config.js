// ------------------------------------------------------------------
// App-wide configuration. Edit these values to match the business.
// ------------------------------------------------------------------

export const APP_CONFIG = {
  name: "Plugged In Charging",
  shortName: "PIC",
  tagline: "P.I.C. Point Locator",

  // Map centers here before/without geolocation.
  // Centered on the Clermont / Minneola, FL service area to fit all stations.
  defaultCenter: { latitude: 28.5665, longitude: -81.7375 },
  defaultZoom: 12,

  // Where P.I.C. Points are expected to be. The admin forms and the map
  // "Move" tool refuse coordinates with the wrong sign / swapped fields
  // (see src/lib/geo.js) and warn about anything outside this box.
  // Widen it if the business expands beyond Florida.
  serviceArea: {
    label: "Florida",
    minLat: 24.3,
    maxLat: 31.2,
    minLng: -87.8,
    maxLng: -79.8,
  },

  // ---- Map tiles ----------------------------------------------------
  // Currently on free OpenStreetMap tiles (no key). Fine for launch /
  // low traffic. For real consumer volume, swap to a keyed free-tier
  // provider — that's a ONE-LINE change here (+ paste a key):
  //
  //   MapTiler:  https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=YOUR_KEY
  //   Stadia:    https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}.png
  //
  map: {
    tileUrl: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    tileAttribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  },

  // Shown on the "How it works" screen, in the owner's confirmed wording
  // (Dec 24). Each step is { title, text }; faq entries are { q, a }.
  howItWorks: {
    steps: [
      {
        title: "Find a station",
        text: "Pick the closest P.I.C. Point on the map, or tap Near Me.",
      },
      {
        title: "Rent",
        text: "Tap your card, Apple Pay or Google Pay at the station, and take the charger that pops out.",
      },
      {
        title: "Price",
        text: "Each location sets its own price, shown on the station screen before you pay.",
      },
      {
        title: "Your card",
        text: "There's a temporary hold on your card. You get it back, minus what you used.",
      },
      {
        title: "Return",
        text: "Drop it at any Plugged In station.",
      },
      {
        title: "Didn't return it?",
        text: "You're charged $45 and the charger is yours to keep. Recharge it and use it as long as you like.",
      },
    ],
    faq: [],
  },

  // Shown in the Contact Us dialog.
  contact: {
    phone: "407-431-2715",
    email: "piccharging@gmail.com",
    facebook: "https://www.facebook.com/profile.php?id=61590770996509",
    instagram: "https://www.instagram.com/pluggedincharging",
    instagramHandle: "@pluggedincharging",
    website: "https://pluggedincharging.net",
    // Event rentals and venue partnerships on the main website.
    events: "https://pluggedincharging.net/events",
  },
};
