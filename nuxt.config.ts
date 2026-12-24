export default defineNuxtConfig({
  css: [
    "vuetify/lib/styles/main.sass",
    "@mdi/font/css/materialdesignicons.min.css",
  ],

  build: {
    transpile: ["vuetify", "node-fetch-native"],
  },

  vite: {
    css: {
      preprocessorOptions: {
        scss: {
          api: "modern-compiler",
          silenceDeprecations: ["import", "global-builtin"],
        },
        sass: {
          api: "modern-compiler",
          silenceDeprecations: ["import", "global-builtin"],
        },
      },
    },
  },

  nitro: {
    prerender: {
      routes: ["/category", "/explore"],
    },
  },

  runtimeConfig: {
    public: {
      baseUrl: "http://localhost:3000",
    },
  },

  compatibilityDate: "2024-08-21",
})
