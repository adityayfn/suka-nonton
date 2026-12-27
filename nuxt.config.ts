export default defineNuxtConfig({
  css: [
    "vuetify/lib/styles/main.sass",
    "@mdi/font/css/materialdesignicons.min.css",
  ],

  build: {
    transpile: ["vuetify", "node-fetch-native"],
  },

  nitro: {
    prerender: {
      routes: ["/category", "/explore"],
    },
  },

  runtimeConfig: {
    checkUrl: process.env.CHECK_URL,

    public: {
      baseUrl: "http://localhost:3000",
    },
  },

  compatibilityDate: "2024-08-21",
})
